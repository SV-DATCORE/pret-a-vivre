// Monte l'atelier : la scène, le mannequin et la seule tenue qu'il porte. Le reste arrive quand on le demande.
import { Scene } from 'three';
import { parseClips } from '../body/clips.js';
import { createMannequin } from '../body/mannequin.js';
import { createDirector } from '../body/motion.js';
import { PASSAGES } from '../collection.js';
import { loadGeometry } from '../core/geometry.js';
import { createTimeline } from '../core/tween.js';
import { createGarment } from '../garment/garment.js';
import { createLogoBaker } from '../logo/threads.js';
import { createRig } from '../scene/camera.js';
import { createHoop } from '../scene/hoop.js';
import { loadLight } from '../scene/lumiere.js';
import { loadProps } from '../scene/props.js';
import { createRack, cutOf, snapshot } from '../scene/rack.js';
import { createRunway } from '../scene/runway.js';
import { createStage } from '../scene/stage.js';
import { createWeaver } from '../scene/weaver.js';
import { INITIAL } from '../state.js';
import { createImported } from './importees.js';
import { createArrivals, createDressing } from './rayons.js';

const DRESSING = Object.fromEntries(Object.entries(import.meta.glob('../assets/vestiaire/*.bin', { query: '?plie', import: 'default', eager: true })).map(([path, url]) => [path.match(/([^/]+)\.bin$/)[1], url]));
/** Part du rideau que prend le téléchargement ; le montage fait le reste. */
export const DELIVERED = 0.8;
const BUILT = { mannequin: 0.84, tenue: 0.88, decor: 0.94 };
// Pour les longs calculs : ne s'arrête que si la tranche a déjà pris une bonne part d'image.
const SLICE = 7, slices = (pause) => { let since = performance.now(); return async () => { if (performance.now() - since < SLICE) return; await pause(); since = performance.now(); }; };

/** Les coupes du portant. Chacune tombe sur un mannequin à part, au repos et sur le corps de base : celui de la scène continue de bouger. */
function createCuts({ geo, reserve, pause }) {
  const cuts = new Map();
  let stand = null, garments = {};
  const make = async (design) => {
    const { type } = design;
    await reserve.open(design, ['type', 'tissu']);
    stand ??= createMannequin({ body: geo.body, bottoms: {}, shoes: {} }); await pause();
    garments[type] ??= createGarment(type, geo.garments[type], stand); await pause();
    return snapshot(garments[type], stand, design, slices(pause));
  };
  const cut = (design) => {
    const key = cutOf(design);
    if (!cuts.has(key)) cuts.set(key, make(design).catch((e) => { cuts.delete(key); throw e; }));
    return cuts.get(key);
  };
  /** Tout est accroché : ce second mannequin et ses vêtements ne servent plus, leur mémoire est rendue. */
  return Object.assign(cut, { release() { stand = null; garments = {}; cuts.clear(); } });
}

/** La tenue de départ, si toutes ses pièces arrivent ; sinon celle de la maison, le temps que l'atelier redemande l'autre. */
async function firstLook(arrivals, design) {
  try { await arrivals.open(design); return design; } catch (e) { console.error(e); await arrivals.open(INITIAL.design); return INITIAL.design; }
}

/**
 * @param {{ renderer: object, stock: object, design: object, emit: Function, pause: () => Promise<void>, cuts?: object }} options
 *   `stock` : fichiers de l'atelier (stock.js) ; `cuts` : tenues dessinées gardées sur l'appareil (vestiaire/coupes.js) ; `design` : tenue à porter en ouvrant ; `pause` : attente entre deux étapes, l'écran continue de vivre
 */
export async function build({ renderer, stock, design, emit, pause, cuts }) {
  const { geo, reserve } = stock, scene = new Scene(), timeline = createTimeline(), rig = createRig(), garments = {};
  let mannequin = null;
  const sew = (type, part) => { const piece = createGarment(type, part, mannequin); piece.setVisible(false); scene.add(piece.group); return piece; };
  // Chaque modèle est préparé à son premier essayage.
  const open = (type) => Object.defineProperty(garments, type, { configurable: true, enumerable: false, get() {
    const garment = sew(type, geo.garments[type]);
    Object.defineProperty(garments, type, { configurable: true, value: garment, enumerable: true });
    return garment;
  } });
  const imported = createImported({ geo, garments, open, cuts }), dressing = createDressing({ files: DRESSING, load: loadGeometry, geo, garments, open, dress: sew }), arrivals = createArrivals({ ...dressing, reserve, geo, imported });
  Object.keys(geo.garments).forEach(open); // un montage repris après une coupure retrouve ses pièces
  reserve.listen((address) => { const [shelf, name] = address.split('/'); if (shelf === 'garments') open(name); else if (name) mannequin?.grow(); });
  stock.order(design);
  const [motion, props, sky] = await Promise.all([stock.motion(), stock.tools().then(loadProps), stock.sky().then(loadLight), reserve.fetch(['body', 'weaves/serge'])]); await pause();
  const clips = parseClips(motion);
  mannequin = createMannequin(geo);
  emit('progress', BUILT.mannequin); await pause();
  const first = await firstLook(arrivals, design);
  stock.orderDecor(); // tout ce qu'il faut pour ouvrir est arrivé : le décor ne prend la place de rien
  garments[first.type]; // la tenue portée se prépare ici, entre deux images
  emit('progress', BUILT.tenue); await pause();
  const stage = createStage(scene, renderer, props, sky); await pause();
  const runway = createRunway(props), hoop = createHoop(props), rack = createRack(props, renderer, createCuts({ geo, reserve, pause }), PASSAGES);
  scene.add(mannequin.root, runway.root, hoop.root, rack.root);
  emit('progress', BUILT.decor); await pause();
  return { renderer, scene, timeline, rig, geo, reserve, clips, props, mannequin, garments, ...dressing, arrivals, first, imported, stage, runway, hoop, rack, director: createDirector(clips), weaver: createWeaver(scene, timeline), baker: createLogoBaker(renderer) };
}
