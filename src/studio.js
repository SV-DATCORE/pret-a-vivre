// Le studio : assemble la scène, suit l'état de l'application et joue chaque transition.
import { Scene, Vector3 } from 'three';
import { parseClips } from './body/clips.js';
import { createMannequin } from './body/mannequin.js';
import { createDirector } from './body/motion.js';
import { PARADE, PASSAGES } from './collection.js';
import { hexOf } from './config.js';
import { loadGeometry } from './core/geometry.js';
import { createRenderer } from './core/renderer.js';
import { clamp, lerp } from './core/sdf.js';
import { createTimeline, damp } from './core/tween.js';
import { setWeaves, SIZE } from './garment/fabric.js';
import { createGarment } from './garment/garment.js';
import { prepareLogo } from './logo/pipeline.js';
import { createLogoBaker } from './logo/threads.js';
import { createRig } from './scene/camera.js';
import { createHoop, HOOP } from './scene/hoop.js';
import { loadLight } from './scene/lumiere.js';
import { createDark } from './scene/noir.js';
import { createPetals } from './scene/petales.js';
import { loadProps } from './scene/props.js';
import { createRack, cutOf, RACK, snapshot } from './scene/rack.js';
import { createRunway } from './scene/runway.js';
import { createStage } from './scene/stage.js';
import { createWeaver } from './scene/weaver.js';
import { createImported } from './studio/importees.js';
import { createTailor } from './studio/epingles.js';
import { createDressing, createLeft, createPatience, isFetching } from './studio/rayons.js';
import { createParade } from './studio/parade.js';
import { createRevers } from './studio/revers.js';
import { createPicker } from './studio/pick.js';
import { createShow } from './studio/show.js';
import { createCasting, createRecast } from './studio/silhouettes.js';
import { createFabrics, lined } from './studio/tissus.js';
import { createPins } from './studio/pins.js';
import { createWardrobe } from './studio/wardrobe.js';
import geometryUrl from './assets/geometrie.bin?url';
import motionUrl from './assets/mouvements.bin?url';
import trimsUrl from './assets/passementerie/pieces.bin?url';

const named = (files) => Object.fromEntries(Object.entries(files).map(([path, url]) => [path.match(/([^/]+)\.bin$/)[1], url]));
const DRESSING = named(import.meta.glob('./assets/vestiaire/*.bin', { query: '?url', import: 'default', eager: true }));
const TILES = named(import.meta.glob('./assets/tissus/*.bin', { query: '?url', import: 'default', eager: true })), DROPS = named(import.meta.glob('./assets/tombes/*.bin', { query: '?url', import: 'default', eager: true }));
const TYPES = [...new Set(PASSAGES.map((e) => e.design.type))], PARTS = ['corps', 'second', 'manches', 'bas', 'surtout'];
const CUT = 9; // secondes que la caméra croit avoir passées : assez pour être déjà en place
const tick = () => new Promise((r) => setTimeout(r, 0));
// Une pièce à la fois, avec une respiration entre deux : l'écran continue de vivre pendant le montage.
const each = async (make, pause) => { const made = []; for (const t of TYPES) { made.push([t, await make(t)]); await pause(); } return Object.fromEntries(made); };
// Pour les longs calculs : ne s'arrête que si la tranche a déjà pris une bonne part d'image.
const SLICE = 7, slices = (pause) => { let since = performance.now(); return async () => { if (performance.now() - since < SLICE) return; await pause(); since = performance.now(); }; };
const fetchBuffer = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`Un fichier du studio est introuvable (${r.status}).`); return r.arrayBuffer(); };

async function build({ renderer, emit, pause }) {
  const scene = new Scene(), timeline = createTimeline(), rig = createRig();
  const [geo, motion, props, sky] = await Promise.all([loadGeometry(geometryUrl), fetchBuffer(motionUrl), loadProps(), loadLight()]);
  emit('progress', 0.45); await pause();
  setWeaves(geo.weaves);
  const clips = parseClips(motion), mannequin = createMannequin(geo);
  await pause();
  const garments = await each((t) => createGarment(t, geo.garments[t], mannequin), pause);
  // Les modèles absents du portant sont préparés à leur premier essayage.
  const open = (type) => Object.defineProperty(garments, type, { configurable: true, enumerable: false, get() {
    const garment = createGarment(type, geo.garments[type], mannequin);
    scene.add(garment.group);
    Object.defineProperty(garments, type, { configurable: true, value: garment, enumerable: true });
    return garment;
  } });
  Object.keys(geo.garments).filter((type) => !garments[type]).forEach(open);
  const { tops, drapes, vestes } = createDressing({ files: DRESSING, load: loadGeometry, geo, garments, open, dress(type, part) {
    const piece = createGarment(type, part, mannequin);
    piece.setVisible(false); scene.add(piece.group);
    return piece;
  } });
  emit('progress', 0.65); await pause();
  const shots = {};
  for (const { design } of PASSAGES) { if (shots[cutOf(design)]) continue; shots[cutOf(design)] = await snapshot(garments[design.type], mannequin, design, slices(pause)); await pause(); }
  emit('progress', 0.85); await pause();
  const sheet = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE });
  const stage = createStage(scene, renderer, props, sky); await pause();
  const runway = createRunway(props), hoop = createHoop(props); await pause();
  const rack = createRack(props, renderer, shots, PASSAGES, sheet); await pause();
  scene.add(mannequin.root, ...TYPES.map((t) => garments[t].group), runway.root, hoop.root, rack.root);
  TYPES.forEach((t) => garments[t].setVisible(false));
  return { renderer, scene, timeline, rig, geo, clips, props, mannequin, garments, tops, drapes, vestes, imported: createImported({ geo, garments, open }), stage, runway, hoop, rack, director: createDirector(clips), weaver: createWeaver(scene, timeline), baker: createLogoBaker(renderer) };
}

/** @param {{ renderer?: object, pause?: () => Promise<void> }} options `pause` : attente entre deux étapes du montage */
export async function createStudio({ canvas, store, emit, calm = false, renderer: shared, pause = tick }) {
  const parts = await build({ renderer: shared ?? createRenderer(canvas), emit, pause });
  const { renderer, scene, timeline, rig, mannequin, stage, hoop, rack, runway } = parts;
  // `override` : tenue prêtée à un export, sans toucher à la création en cours.
  // `wings` : étape encore à l'écran quand la salle s'éteint pour le grand défilé.
  let override = null, wings = null, boost = false, size = { w: 1, h: 1 }, focus = null;
  let parade = null, lumineuse = null, cut = null, played = Promise.resolve(true); // la table lumineuse, chargée avec le premier dessin ; de quoi y tailler la dernière tenue dessinée ; la scène en cours
  const { tops } = parts, asked = () => override ?? parade?.look ?? store.get(), patient = createPatience(parts, PASSAGES[0].design), left = createLeft(store), revers = createRevers({ refresh: () => wardrobe.refreshDesign() }), fabrics = createFabrics({ tiles: TILES, drops: DROPS, trims: trimsUrl, load: loadGeometry, refresh: () => wardrobe.refreshDesign(), onMissing(e, ...refused) { emit('error', e); if (refused.length) store.dispatch('refuse', ...refused); } }), look = () => { const right = fabrics.of(patient(asked())), shown = revers.of(right); return shown === right ? right : lined(shown); };
  const wardrobe = createWardrobe({
    ...parts, emit, calm, look,
    onMissing(e, part, kind) { emit('error', e); store.dispatch('refuse', part, kind, part === 'bottom' ? wardrobe.bottom : wardrobe.over, wardrobe.port, left.all); },
  }), show = createShow({ ...parts, emit, calm, revers });
  const tailor = createTailor({ scene, rig, mannequin, store, size: () => size, pieces: wardrobe.pieces, refresh: wardrobe.refreshDesign }), atBench = () => { const { step, tab, outil } = look(); return step === 'tenue' && tab === 'etabli' && outil === 'mesures' && wardrobe.dressed && !wardrobe.flying && !timeline.busy && !override; };
  const pins = createPins(scene), dark = createDark(calm ? { iris: 0 } : {}), petals = createPetals();
  scene.add(dark.mesh, petals.mesh);
  let framed = null;
  const light = new Vector3(HOOP.x, 1, HOOP.z), root = mannequin.root;
  const report = (e) => emit('error', e);
  const recast = createRecast({
    store, report, casting: createCasting(parts.geo), worn: () => mannequin.silhouette,
    // Le corps change d'un coup, puis le vêtement est remis dessus.
    wear(silhouette) {
      mannequin.setSilhouette(silhouette);
      show.update(0); root.updateMatrixWorld(true);
      wardrobe.refreshDesign(); wardrobe.refreshPlacements(); wardrobe.reset();
    },
  });

  const subject = (step) => ({ logo: [HOOP.x, 1.2, HOOP.z], accueil: [HOOP.x, 1.2, HOOP.z], exemples: [RACK.x, 1, RACK.z] }[step] ?? [root.position.x, 0.95, root.position.z]);
  parade = createParade({
    show, wardrobe, stage, mannequin, dark, emit, calm, base: store.get, petals: calm ? { start() {}, stop() {}, update() {} } : petals,
    prepare: () => Promise.all(PASSAGES.map((p) => prepareLogo(p.logo).catch(() => null))),
    // Si le visiteur avait tourné la vue, elle repart droite : sinon le premier cadrage serait ignoré.
    refit() { rig.to(rig.shot); show.update(0); root.updateMatrixWorld(true); wardrobe.reset(); light.set(...subject(store.get().step)); rig.cut(rig.shot); rig.update(CUT, root.position); },
  });

  /** Taille la tenue portée sur la table lumineuse, puis la coud sur le mannequin. Si la scène se dérobe, elle se tisse comme les autres. */
  const cutOut = () => {
    rig.to(rig.shot); wardrobe.settle(); // la vue repart droite, face à la table
    return lumineuse.play({ garment: wardrobe.garment, over: wardrobe.jacket, cloth: hexOf(look().design.corps), ...cut }).catch((e) => { console.error(e); lumineuse.stop(); return wardrobe.weave(1.7); });
  };
  let parting = null; // départ du défilé en cours : l'étape suivante attend que la scène soit rendue
  async function enter(step, from) {
    lumineuse?.stop(); rig.track(null);
    if (step === PARADE) { wings = from; parade.start(from === 'accueil'); return; }
    if (from === PARADE) { const left = parade.leave().finally(() => { if (parting === left) parting = null; }); parting = left; }
    if (parting) { await parting; if (store.get().step !== step) return; }
    const shot = { logo: 'logo', exemples: 'exemples', tenue: 'tenue', defile: 'tenue', accueil: 'accueil' }[step];
    if (from === PARADE) { rig.cut(shot); rig.update(CUT, root.position); } else rig.to(shot, { speed: 2 });
    // Replacer la bobine avant que le fil commence à rejoindre la tenue.
    stage.animate(0, step, runway.open, rig.camera, rig.camera.aspect);
    if (step === 'exemples') rack.prepare().catch(report);
    if (step === 'defile' || from === 'defile') show.perform(step === 'defile' ? store.get().animation : 'poser', step === 'defile');
    if (from === 'accueil') await wardrobe.showLogo({ play: step === 'logo' });
    if (store.get().step !== step || (step !== 'tenue' && step !== 'defile')) return;
    if (!wardrobe.dressed) { await wardrobe.dress(); emit('dressed'); }
    else if (from === 'logo') await wardrobe.fly();
    else if (from === 'exemples') { wardrobe.swap(); await wardrobe.weave(1.9); }
  }
  // Un haut du vestiaire se charge à son premier choix ; en attendant, la tenue portée reste sur le mannequin.
  function fetchTop(type) {
    tops.open(type).then(() => { if (asked().design.type === type) redesign(store.get(), store.get()); }).catch((e) => { report(e); store.dispatch('refuse', 'type', type, wardrobe.garment.type, wardrobe.port, left.all); });
  }
  function redesign(state, before) {
    lumineuse?.stop();
    if (tops.has(state.design.type) && !tops.get(state.design.type)) { fetchTop(state.design.type); return; }
    // Une tenue importée ancienne renvoie à une plus récente : c'est la pièce portée qui compte, pas son nom.
    const { design, step } = state, changedType = parts.garments[design.type] !== wardrobe.garment, part = PARTS.find((k) => design[k] !== before.design[k]);
    if (changedType && wardrobe.dressed) wardrobe.swap();
    if (changedType || Object.keys({ ...before.design, ...design }).some((k) => k !== 'zones' && design[k] !== before.design[k])) wardrobe.refreshDesign();
    wardrobe.refreshPlacements();
    if (!wardrobe.dressed || step !== before.step || (step !== 'tenue' && step !== 'defile')) return;
    if (changedType) {
      // D'elle-même, la scène ne se joue qu'une fois : annuler puis rétablir tisse la tenue comme les autres.
      const first = cut?.play && cut.type === design.type && lumineuse && !calm && step === 'tenue';
      cut = cut && { ...cut, play: false };
      if (first) played = cutOut(); else wardrobe.weave(1.7);
    } else if (part) wardrobe.wrap(part);
  }
  function react(state, before) {
    if (state.logo !== before.logo || state.design.finition !== before.design.finition) wardrobe.showLogo({ play: state.step === 'logo' && before.step === 'logo' }).catch(report);
    if (state.design !== before.design) redesign(state, before);
    if (['placements', 'logoId', 'tab', 'step'].some((k) => state[k] !== before[k])) wardrobe.refreshPlacements();
    if (state.set !== before.set) stage.setMood(state.set, timeline);
    if (state.mannequin !== before.mannequin) mannequin.setFinish(state.mannequin);
    if (state.silhouette !== before.silhouette) recast.to(state.silhouette);
    if (state.step !== before.step) enter(state.step, before.step).catch(report);
    else if (state.animation !== before.animation) { show.perform(state.animation, state.step === 'defile'); if (state.step === 'defile' && state.animation !== 'defiler') rig.to('tenue'); }
  }

  // Gros plan sur l'aiguille au début, puis recul progressif.
  const frameHoop = () => {
    if (store.get().step === 'accueil' || !hoop.working || !hoop.threads || calm) return null;
    const close = clamp(1 - hoop.progress * 9), { tip } = hoop, c = Math.cos(HOOP.turn), s = Math.sin(HOOP.turn);
    return { at: [lerp(HOOP.x, HOOP.x + tip.x * c + tip.z * s, close), lerp(HOOP.y, HOOP.y + tip.y, close), HOOP.z], h: lerp(2.3, 0.62, close), w: lerp(2.15, 0.6, close), az: HOOP.turn - 0.1 + close * 0.55, el: 0.03 + close * 0.12, speed: 3 };
  };
  const frameRack = () => {
    const i = PASSAGES.findIndex((e) => e.id === focus);
    return i < 0 || size.w > size.h ? null : { at: [RACK.x + (i - (PASSAGES.length - 1) / 2) * RACK.gap, 1.24, RACK.z], w: 1.2, h: 1.34, az: 0, el: 0.02, speed: 3 };
  };

  // Avance tout le studio de `dt` secondes : même code pour l'écran et pour les vidéos exportées.
  function advance(dt) {
    const step = override ? 'tenue' : parade.opening ? wings : store.get().step, atHoop = step === 'logo' || step === 'accueil';
    timeline.update(dt);
    const made = hoop.update(dt, boost);
    if (made) emit('points', made);
    rig.track(atHoop ? frameHoop() : step === 'exemples' ? frameRack() : lumineuse?.shot ?? null);
    show.update(dt, !override && step === 'tenue');
    if (!override) parade.update(dt);
    // Les stations voisines ne doivent pas entrer dans le champ en vue de profil.
    hoop.root.visible = atHoop || wardrobe.flying;
    rack.root.visible = step === 'exemples';
    if (step !== 'exemples') wardrobe.step(Math.min(dt, 1 / 30) * show.pace, stage.floor);
    wardrobe.update();
    const chosen = wardrobe.picked();
    if ((chosen?.id ?? null) !== framed) { framed = chosen?.id ?? null; wardrobe.refreshPlacements(); }
    pins.update(wardrobe.garment, chosen && wardrobe.garment.stretched(chosen));
    tailor.update(atBench(), document.body.dataset.vue === 'rendu'); // le rendu réaliste photographie la tenue, pas ses épingles
    if (step === 'exemples') rack.update(dt);
    light.set(...(lumineuse?.focus ?? subject(step)).map((v, i) => damp(light.getComponent(i), v, 3.4, dt)));
    stage.light(light.x, light.y, light.z);
    rig.update(dt, root.position);
    stage.animate(calm ? 0 : dt, step, runway.open, rig.camera, rig.camera.aspect);
  }

  store.subscribe(react);
  mannequin.setFinish(store.get().mannequin);
  // Création reprise ou reçue avant le montage : sa salle et son corps ne sont plus un changement, on les pose ici.
  stage.setMood(store.get().set); recast.to(store.get().silhouette);
  if (tops.has(store.get().design.type)) fetchTop(store.get().design.type);
  wardrobe.refreshDesign();
  show.update(0.016); wardrobe.reset();
  rig.cut('accueil');
  emit('progress', 1);

  // Une attitude prise d'un coup : le tissu repart de sa place sur elle. En la rattrapant depuis l'ancienne, il traverserait les jambes.
  const repose = () => { show.update(0); root.updateMatrixWorld(true); wardrobe.reset(); };

  return {
    ...parts, wardrobe, show, revers, pins, advance, repose,
    tailor, size: () => size,
    pick: createPicker({ rig, wardrobe, rack, store, pins, size: () => size }),
    get garment() { return wardrobe.garment; },
    /** Le corps choisi se charge encore : celui de l'écran est le précédent. */
    get recasting() { return recast.busy; },
    /** Une pièce choisie se charge encore : la tenue de l'écran est la précédente. */
    get fetching() { const { design } = asked(); return isFetching(parts, design) || fabrics.waits(design); },
    /** Salle affichée : celle du passage pendant le grand défilé, celle du visiteur sinon. */
    get decor() { return parade.look?.set ?? store.get().set; },
    /**
     * Habille le mannequin d'une tenue cousue d'après un dessin.
     * @param {{ geo: object, model: object, bas: object|null }} piece @param {{ plat: object, view: HTMLCanvasElement, mask: Uint8Array, wide: number, play: boolean }} [dessin] de quoi la tailler sur la table lumineuse ; `play` : la montrer tout de suite
     * @returns {Promise<boolean>} tenue quand la tenue est entière sur le mannequin
     */
    wearDrawing(piece, dessin = null) {
      const design = parts.imported.add(piece);
      cut = dessin && { ...dessin, type: design.type }; played = Promise.resolve(true);
      store.dispatch('setDesign', design);
      return played;
    },
    /** La table lumineuse (lumineuse/scene.js), si elle est chargée. */
    get lumineuse() { return lumineuse; },
    /** @param {(studio: object) => Promise<object>} create */
    async light(create) { lumineuse ??= await create({ ...parts, emit }); return lumineuse; },
    /** La tenue portée peut-elle repasser sur la table ? */
    get recuts() { return Boolean(lumineuse && !calm && cut && cut.type === store.get().design.type); },
    /** Rejoue la coupe de la tenue portée. */
    recut() { if (this.recuts && store.get().step === 'tenue' && wardrobe.dressed) played = cutOut(); return played; },
    goToPassage: parade.goTo,
    replay: () => wardrobe.showLogo({ play: true }).catch(report),
    focusExample(id) { focus = id; rack.hover(id); },
    setBoost(v) { boost = v; },
    resize(w, h, ratio) { size = { w, h }; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); rig.resize(w, h); },
    /** Range les outils autour de la caméra, sans faire avancer le temps. */
    arrange() { stage.animate(0, store.get().step, runway.open, rig.camera, rig.camera.aspect); },
    render(camera = rig.camera) { renderer.render(scene, camera); },
    // Prête le plateau à un export, puis rend la création en cours.
    async borrow(next, work) {
      lumineuse?.stop(); await recast.settled();
      const before = { x: root.position.x, z: root.position.z, dressed: wardrobe.dressed };
      revers.reset(); override = { ...store.get(), ...next };
      dark.mesh.visible = false; // la salle peut finir de se rallumer après le défilé
      try { await tops.open(asked().design.type); await fabrics.open(asked().design); await wardrobe.wear(); return await work(); } finally {
        override = null;
        // Le plateau est toujours remis en place, même si le logo ne se recharge pas.
        await wardrobe.wear().catch(report);
        show.direct('poser'); root.position.set(before.x, 0, before.z);
        const { step, animation } = store.get();
        show.perform(step === 'defile' ? animation : 'poser', step === 'defile');
        repose();
        if (!before.dressed) wardrobe.hide();
      }
    },
  };
}
