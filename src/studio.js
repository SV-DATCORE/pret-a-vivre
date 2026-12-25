// Le studio : assemble la scène, suit l'état de l'application et joue chaque transition.
import { Vector3 } from 'three';
import { PARADE, PASSAGES } from './collection.js';
import { hexOf } from './config.js';
import { loadGeometry } from './core/geometry.js';
import { once } from './core/once.js';
import { createRenderer } from './core/renderer.js';
import { clamp, lerp } from './core/sdf.js';
import { damp } from './core/tween.js';
import { weaveTexture } from './garment/fabric.js';
import { prepareLogo } from './logo/pipeline.js';
import { HOOP } from './scene/hoop.js';
import { createDark } from './scene/noir.js';
import { createPetals } from './scene/petales.js';
import { mapsUnder } from './scene/props.js';
import { RACK } from './scene/rack.js';
import { createDecor } from './studio/decor.js';
import { createTailor } from './studio/epingles.js';
import { build } from './studio/montage.js';
import { createParade } from './studio/parade.js';
import { createLeft, createPatience, isFetching } from './studio/rayons.js';
import { culprit } from './studio/reserve.js';
import { createRevers } from './studio/revers.js';
import { createPicker } from './studio/pick.js';
import { createShow } from './studio/show.js';
import { createCasting, createRecast } from './studio/silhouettes.js';
import { createStock } from './studio/stock.js';
import { createFabrics, lined } from './studio/tissus.js';
import { createPins } from './studio/pins.js';
import { createWardrobe } from './studio/wardrobe.js';
import trimsUrl from './assets/passementerie/pieces.bin?plie';

const named = (files) => Object.fromEntries(Object.entries(files).map(([path, url]) => [path.match(/([^/]+)\.bin$/)[1], url]));
const TILES = named(import.meta.glob('./assets/tissus/*.bin', { query: '?plie', import: 'default', eager: true })), DROPS = named(import.meta.glob('./assets/tombes/*.bin', { query: '?plie', import: 'default', eager: true }));
const PARTS = ['corps', 'second', 'manches', 'bas', 'surtout'];
const CUT = 9; // secondes que la caméra croit avoir passées : assez pour être déjà en place
const tick = () => new Promise((r) => setTimeout(r, 0));

/** @param {{ renderer?: object, stock?: object, cuts?: object, pause?: () => Promise<void> }} options `stock` : fichiers de l'atelier, peut-être déjà en route (studio/stock.js) ; `cuts` : tenues dessinées gardées sur l'appareil (vestiaire/coupes.js) ; `pause` : attente entre deux étapes du montage */
export async function createStudio({ canvas, store, emit, calm = false, renderer: shared, stock = createStock(), cuts, pause = tick }) {
  const parts = await build({ renderer: shared ?? createRenderer(canvas), stock, design: store.get().design, emit, pause, cuts });
  const { renderer, scene, timeline, rig, mannequin, stage, hoop, rack, runway, arrivals } = parts;
  // `override` : tenue prêtée à un export, sans toucher à la création en cours.
  // `wings` : étape encore à l'écran quand la salle s'éteint pour le grand défilé.
  let override = null, wings = null, boost = false, size = { w: 1, h: 1 }, focus = null;
  let parade = null, lumineuse = null, fresh = null, played = Promise.resolve(true); // la table lumineuse, chargée avec le premier dessin ; la tenue qu'on vient de coudre, à y montrer ; la scène en cours
  const asked = () => override ?? parade?.look ?? store.get(), patient = createPatience(arrivals.lacks, parts.first, (design) => design === store.get().design), left = createLeft(store), revers = createRevers({ refresh: () => wardrobe.refreshDesign() }), fabrics = createFabrics({ tiles: TILES, drops: DROPS, trims: trimsUrl, load: loadGeometry, refresh: () => wardrobe.refreshDesign(), onMissing(e, ...refused) { emit('error', e); if (refused.length) store.dispatch('refuse', ...refused); } }), look = () => { const right = fabrics.of(patient(asked())), shown = revers.of(right); return shown === right ? right : lined(shown); };
  const wardrobe = createWardrobe({
    ...parts, emit, calm, look,
    onMissing(e, part, kind) { emit('error', e); store.dispatch('refuse', part, kind, part === 'bottom' ? wardrobe.bottom : wardrobe.over, wardrobe.port, left.all); },
  }), show = createShow({ ...parts, emit, calm, revers });
  parts.imported.guard(() => wardrobe.garment);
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
    // Les pièces du passage d'abord ; celles des suivants arrivent pendant qu'il défile.
    async prepare({ design }) {
      await Promise.all([arrivals.open(design).catch(report), ...PASSAGES.map((p) => prepareLogo(p.logo).catch(() => null))]);
      PASSAGES.reduce((before, p) => before.then(() => arrivals.open(p.design)), Promise.resolve()).catch(() => { /* redemandé au tour de ce passage */ });
    },
    // Si le visiteur avait tourné la vue, elle repart droite : sinon le premier cadrage serait ignoré.
    refit() { rig.to(rig.shot); show.update(0); root.updateMatrixWorld(true); wardrobe.reset(); light.set(...subject(store.get().step)); rig.cut(rig.shot); rig.update(CUT, root.position); },
  });

  /** Taille la tenue portée sur la table lumineuse, puis la coud sur le mannequin. Si la scène se dérobe, elle se tisse comme les autres. */
  const cutOut = () => {
    rig.to(rig.shot); wardrobe.settle(); // la vue repart droite, face à la table
    return lumineuse.play({ garment: wardrobe.garment, over: wardrobe.jacket, cloth: hexOf(look().design.corps), ...parts.imported.kept(look().design.type).coupe }).catch((e) => { console.error(e); lumineuse.stop(); return wardrobe.weave(1.7); });
  };
  let parting = null; // départ du défilé en cours : l'étape suivante attend que la scène soit rendue
  async function enter(step, from) {
    lumineuse?.stop(); rig.track(null);
    if (step === PARADE) { wings = from; parade.start(from === 'accueil'); return; }
    if (from === PARADE) { const left = parade.leave().finally(() => { if (parting === left) parting = null; }); parting = left; }
    if (parting) { await parting; catchUp(); if (store.get().step !== step) return; }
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
  // Une pièce se charge à son premier choix ; en attendant, la tenue portée reste sur le mannequin.
  let awaited = null;
  function fetchLook(design) {
    if (awaited === design) return;
    awaited = design;
    const { worn } = patient, mine = () => store.get().design === design && !override && !parade.look; // plateau prêté : `catchUp` reprend au retour
    arrivals.open(design).finally(() => { if (awaited === design) awaited = null; }).then(() => { if (mine()) { redesign(store.get(), { ...store.get(), design: worn }); emit('arrived'); } }).catch((e) => {
      const part = mine() && culprit(design, worn, e.part);
      if (part) { report(e); store.dispatch('refuse', part, design[part], worn[part], wardrobe.port, left.all); }
    });
  }
  /** Le plateau est rendu : si la création du visiteur attend encore une pièce, on la redemande. */
  const catchUp = () => { const { design } = store.get(); if (arrivals.lacks(design)) fetchLook(design); };
  function redesign(state, before) {
    lumineuse?.stop();
    if (arrivals.lacks(state.design)) { fetchLook(state.design); return; }
    // Une tenue importée ancienne renvoie à une plus récente : c'est la pièce portée qui compte, pas son nom.
    const { design, step } = state, changedType = parts.garments[design.type] !== wardrobe.garment, part = PARTS.find((k) => design[k] !== before.design[k]);
    if (changedType && wardrobe.dressed) wardrobe.swap();
    if (changedType || Object.keys({ ...before.design, ...design }).some((k) => k !== 'zones' && design[k] !== before.design[k])) wardrobe.refreshDesign();
    wardrobe.refreshPlacements();
    if (!wardrobe.dressed || step !== before.step || (step !== 'tenue' && step !== 'defile')) return;
    if (changedType) {
      // D'elle-même, la scène ne se joue qu'une fois : annuler puis rétablir tisse la tenue comme les autres.
      const first = fresh === design.type && lumineuse && !calm && step === 'tenue';
      fresh = null;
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

  /** Prépare les matières de `seen` sans figer l'écran : la carte graphique les traduit de son côté. @param {object} seen */
  const compile = (seen) => {
    const { visible } = seen; seen.visible = true;
    const ready = renderer.compileAsync({ traverse: (visit) => seen.traverseVisible(visit), traverseVisible() { /* les lampes sont celles de la scène */ } }, rig.camera, scene);
    seen.visible = visible;
    return ready;
  };
  /** Ce que montre la première image de l'atelier : ni le tambour ni le portant. */
  async function prime() {
    const { garment } = wardrobe, away = [hoop.root, rack.root];
    away.forEach((o) => { o.visible = false; }); garment.setVisible(true);
    const ready = compile(scene);
    away.forEach((o) => { o.visible = true; }); garment.setVisible(wardrobe.dressed);
    await ready;
  }
  /** Prépare un groupe, puis envoie ses images à la carte graphique une par une : toutes ensemble, elles feraient sauter l'écran. */
  async function warm(seen) {
    await compile(seen);
    for (const map of mapsUnder(seen)) { renderer.initTexture(map); await tick(); }
  }
  // Les grands outils se posent quand rien ne se brode, ne se tisse, ne défile ni ne s'exporte : leur préparation ferait sauter des images.
  const decor = createDecor({
    stock, props: parts.props, stage, hoop, compile: warm,
    quiet: () => !timeline.busy && !hoop.working && !override && !parade.look && document.body.dataset.vue !== 'rendu', shown: () => !calm && store.get().step !== 'accueil',
  });
  const weaveHoop = once(async () => { await stock.reserve.fetch(['weaves/popeline']); hoop.setWeave(weaveTexture('popeline')); await compile(hoop.root); });
  /** Ce dont on pouvait se passer pour ouvrir : les grands outils, la trame du tambour, puis les reliefs. Un visiteur qui économise ses données garde des outils lisses. */
  const finish = once(async () => {
    await Promise.all([decor.place(), weaveHoop()]);
    if (!navigator.connection?.saveData) await parts.props.engrave(stock.reliefs);
  });

  store.subscribe(react);
  mannequin.setFinish(store.get().mannequin);
  // Création reprise ou reçue avant le montage : sa salle et son corps ne sont plus un changement, on les pose ici.
  stage.setMood(store.get().set); recast.to(store.get().silhouette);
  catchUp();
  wardrobe.refreshDesign();
  show.update(0.016); wardrobe.reset();
  rig.cut('accueil');
  await decor.open();
  await prime();
  emit('progress', 1);
  decor.place().catch(() => { /* `finish` le redemande */ });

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
    get fetching() { const { design } = asked(); return arrivals.lacks(design) || isFetching(parts, design) || fabrics.waits(design); },
    /** Va chercher ce qui n'était pas nécessaire pour ouvrir. À appeler une fois l'atelier à l'écran. @returns {Promise<void>} */
    finish,
    /** Salle affichée : celle du passage pendant le grand défilé, celle du visiteur sinon. */
    get decor() { return parade.look?.set ?? store.get().set; },
    /**
     * Habille le mannequin d'une tenue cousue d'après un dessin.
     * @param {{ type?: string, geo: object, model: object, bas: object|null, coupe: { plat: object, view: HTMLCanvasElement, mask: Uint8Array, wide: number }, recette: object }} piece voir studio/importees.js @param {{ play?: boolean }} [how] `play` : montrer d'abord sa coupe sur la table lumineuse
     * @returns {Promise<boolean>} tenue quand la tenue est entière sur le mannequin
     */
    async wearDrawing(piece, { play = false } = {}) {
      const design = parts.imported.add(piece), next = { ...store.get().design, ...design };
      if (arrivals.lacks(next)) await arrivals.open(next).catch(() => { /* `redesign` redemande la pièce, et dit si elle manque */ });
      parts.imported.keep(design.type, arrivals.lacks(next) ? wardrobe.garment : null);
      fresh = play ? design.type : null; played = Promise.resolve(true);
      store.dispatch('setDesign', design);
      return played;
    },
    /** La table lumineuse (lumineuse/scene.js), si elle est chargée. */
    get lumineuse() { return lumineuse; },
    /** @param {(studio: object) => Promise<object>} create */
    async light(create) { await decor.awaited(); lumineuse ??= await create({ ...parts, emit }); return lumineuse; }, // la table prend ses ciseaux au décor
    /** La tenue portée peut-elle repasser sur la table ? */
    get recuts() { return Boolean(lumineuse && !calm && parts.imported.kept(store.get().design.type)); },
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
      stage.rush(); revers.reset(); override = { ...store.get(), ...next };
      dark.mesh.visible = false; // la salle peut finir de se rallumer après le défilé
      try { await arrivals.open(asked().design); await fabrics.open(asked().design); await wardrobe.wear(); return await work(); } finally {
        override = null;
        // Le plateau est toujours remis en place, même si le logo ne se recharge pas.
        await wardrobe.wear().catch(report);
        show.direct('poser'); root.position.set(before.x, 0, before.z);
        const { step, animation } = store.get();
        show.perform(step === 'defile' ? animation : 'poser', step === 'defile');
        repose();
        if (!before.dressed) wardrobe.hide();
        catchUp();
      }
    },
  };
}
