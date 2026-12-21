// Le studio : assemble la scène, suit l'état de l'application et joue chaque transition.
import { NeutralToneMapping, PCFShadowMap, Scene, Vector3, WebGLRenderer } from 'three';
import { parseClips } from './body/clips.js';
import { createMannequin } from './body/mannequin.js';
import { createDirector } from './body/motion.js';
import { EXAMPLES, SKINS } from './config.js';
import { loadGeometry } from './core/geometry.js';
import { clamp, lerp } from './core/sdf.js';
import { createTimeline, damp } from './core/tween.js';
import { SIZE } from './garment/fabric.js';
import { createGarment } from './garment/garment.js';
import { createLogoBaker } from './logo/threads.js';
import { createRig } from './scene/camera.js';
import { createHoop, HOOP } from './scene/hoop.js';
import { loadProps } from './scene/props.js';
import { createRack, RACK, snapshot } from './scene/rack.js';
import { createRunway } from './scene/runway.js';
import { createStage } from './scene/stage.js';
import { createWeaver } from './scene/weaver.js';
import { createPicker } from './studio/pick.js';
import { createShow } from './studio/show.js';
import { createPins } from './studio/pins.js';
import { createWardrobe } from './studio/wardrobe.js';
import geometryUrl from './assets/geometrie.bin?url';
import motionUrl from './assets/mouvements.bin?url';

const TYPES = [...new Set(EXAMPLES.map((e) => e.design.type))], PARTS = ['corps', 'second', 'manches', 'bas'];
const each = (make) => Object.fromEntries(TYPES.map((t) => [t, make(t)]));
const pause = () => new Promise((r) => setTimeout(r, 0));
const fetchBuffer = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`Un fichier du studio est introuvable (${r.status}).`); return r.arrayBuffer(); };

function createRenderer(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  return renderer;
}

async function build({ canvas, emit }) {
  const renderer = createRenderer(canvas), scene = new Scene(), timeline = createTimeline(), rig = createRig();
  const [geo, motion, props] = await Promise.all([loadGeometry(geometryUrl), fetchBuffer(motionUrl), loadProps()]);
  emit('progress', 0.45); await pause();
  const clips = parseClips(motion), mannequin = createMannequin(geo), garments = each((t) => createGarment(t, geo.garments[t], mannequin));
  // Les modèles absents du portant sont préparés à leur premier essayage.
  for (const type of Object.keys(geo.garments)) {
    if (garments[type]) continue;
    Object.defineProperty(garments, type, { configurable: true, get() {
      const garment = createGarment(type, geo.garments[type], mannequin);
      scene.add(garment.group);
      Object.defineProperty(garments, type, { value: garment, enumerable: true });
      return garment;
    } });
  }
  emit('progress', 0.65); await pause();
  const shots = each((t) => snapshot(garments[t], mannequin));
  emit('progress', 0.85); await pause();
  const sheet = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE });
  const stage = createStage(scene, renderer, props), runway = createRunway(props), hoop = createHoop(props), rack = createRack(props, renderer, shots, EXAMPLES, sheet);
  scene.add(mannequin.root, ...TYPES.map((t) => garments[t].group), runway.root, hoop.root, rack.root);
  TYPES.forEach((t) => garments[t].setVisible(false));
  return { renderer, scene, timeline, rig, geo, clips, props, mannequin, garments, stage, runway, hoop, rack, director: createDirector(clips), weaver: createWeaver(scene, timeline), baker: createLogoBaker(renderer) };
}

export async function createStudio({ canvas, store, emit, calm = false }) {
  const parts = await build({ canvas, emit });
  const { renderer, scene, timeline, rig, mannequin, stage, hoop, rack, runway } = parts;
  // `override` : tenue prêtée à un export, sans toucher à la création en cours.
  let override = null, boost = false, size = { w: 1, h: 1 }, focus = null;
  const look = () => override ?? store.get();
  const wardrobe = createWardrobe({ ...parts, emit, calm, look }), show = createShow({ ...parts, emit, calm });
  const pins = createPins(scene);
  let framed = null;
  const light = new Vector3(HOOP.x, 1, HOOP.z), root = mannequin.root;
  const report = (e) => emit('error', e);

  async function enter(step, from) {
    rig.track(null);
    const shot = { logo: 'logo', exemples: 'exemples', tenue: 'tenue', defile: 'tenue', accueil: 'accueil' }[step];
    rig.to(shot, { speed: 2 });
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
  function redesign(state, before) {
    const { design, step } = state, changedType = design.type !== before.design.type, part = PARTS.find((k) => design[k] !== before.design[k]);
    if (changedType && wardrobe.dressed) wardrobe.swap();
    if (Object.keys(design).some((k) => k !== 'zones' && design[k] !== before.design[k])) wardrobe.refreshDesign();
    wardrobe.refreshPlacements();
    if (!wardrobe.dressed || step !== before.step || (step !== 'tenue' && step !== 'defile')) return;
    if (changedType) wardrobe.weave(1.7); else if (part) wardrobe.wrap(part);
  }
  function react(state, before) {
    if (state.logo !== before.logo || state.design.finition !== before.design.finition) wardrobe.showLogo({ play: state.step === 'logo' && before.step === 'logo' }).catch(report);
    if (state.design !== before.design) redesign(state, before);
    if (['placements', 'logoId', 'tab', 'step'].some((k) => state[k] !== before[k])) wardrobe.refreshPlacements();
    if (state.set !== before.set) stage.setMood(state.set, timeline);
    if (state.skin !== before.skin) mannequin.setSkin(SKINS[state.skin].hex);
    if (state.bijoux !== before.bijoux) mannequin.face.setJewelry(state.bijoux);
    if (state.hair !== before.hair) mannequin.face.setHair(state.hair);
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
    const i = EXAMPLES.findIndex((e) => e.id === focus);
    return i < 0 || size.w > size.h ? null : { at: [RACK.x + (i - (EXAMPLES.length - 1) / 2) * RACK.gap, 1.3, RACK.z], w: 1.15, h: 1.2, az: 0, el: 0.02, speed: 3 };
  };
  const subject = (step) => ({ logo: [HOOP.x, 1.2, HOOP.z], accueil: [HOOP.x, 1.2, HOOP.z], exemples: [RACK.x, 1, RACK.z] }[step] ?? [root.position.x, 0.95, root.position.z]);

  // Avance tout le studio de `dt` secondes : même code pour l'écran et pour les vidéos exportées.
  function advance(dt) {
    const step = override ? 'tenue' : store.get().step, atHoop = step === 'logo' || step === 'accueil';
    timeline.update(dt);
    const made = hoop.update(dt, boost);
    if (made) emit('points', made);
    rig.track(atHoop ? frameHoop() : step === 'exemples' ? frameRack() : null);
    show.update(dt, !override && step === 'tenue');
    // Les stations voisines ne doivent pas entrer dans le champ en vue de profil.
    hoop.root.visible = atHoop || wardrobe.flying;
    rack.root.visible = step === 'exemples';
    if (wardrobe.dressed && step !== 'exemples') wardrobe.garment.step(Math.min(dt, 1 / 30));
    wardrobe.update();
    const chosen = wardrobe.picked();
    if ((chosen?.id ?? null) !== framed) { framed = chosen?.id ?? null; wardrobe.refreshPlacements(); }
    pins.update(wardrobe.garment, chosen);
    if (step === 'exemples') rack.update(dt);
    light.set(...subject(step).map((v, i) => damp(light.getComponent(i), v, 3.4, dt)));
    stage.light(light.x, light.y, light.z);
    rig.update(dt, root.position);
    stage.animate(calm ? 0 : dt, step, runway.open, rig.camera, rig.camera.aspect);
    show.gaze();
  }

  store.subscribe(react);
  mannequin.face.setJewelry(store.get().bijoux);
  mannequin.setSkin(SKINS[store.get().skin].hex); mannequin.face.setHair(store.get().hair);
  wardrobe.refreshDesign();
  show.update(0.016); wardrobe.garment.reset();
  rig.cut('accueil');
  emit('progress', 1);

  return {
    ...parts, wardrobe, show, pins, advance, size: () => size,
    pick: createPicker({ rig, wardrobe, rack, store, pins, size: () => size }),
    get garment() { return wardrobe.garment; },
    replay: () => wardrobe.showLogo({ play: true }).catch(report),
    focusExample(id) { focus = id; rack.hover(id); },
    setBoost(v) { boost = v; },
    resize(w, h, ratio) { size = { w, h }; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); rig.resize(w, h); },
    render(camera = rig.camera) { renderer.render(scene, camera); },
    // Prête le plateau à un export, puis rend la création en cours.
    async borrow(next, work) {
      const before = { x: root.position.x, z: root.position.z, dressed: wardrobe.dressed };
      override = { ...store.get(), ...next };
      try { await wardrobe.wear(); return await work(); } finally {
        override = null;
        // Le plateau est toujours remis en place, même si le logo ne se recharge pas.
        await wardrobe.wear().catch(report);
        show.direct('poser'); root.position.set(before.x, 0, before.z);
        const { step, animation } = store.get();
        show.perform(step === 'defile' ? animation : 'poser', step === 'defile');
        wardrobe.garment.reset();
        if (!before.dressed) wardrobe.hide();
      }
    },
  };
}
