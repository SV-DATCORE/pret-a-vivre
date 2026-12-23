// Photo réaliste : la tenue, éclairée par lancer de rayons, en haute définition.
import { stillOutfit } from '../garment/fige.js';
import { lighting, slabs } from '../rendu/decor.js';
import { DEFAULTS, enough, grainAt, lensOf, levelFor } from '../rendu/niveaux.js';
import { freeze } from '../rendu/scene.js';
import { FRAME, poseFor } from './image.js';
import { onSet, settle, toBlob } from './files.js';

export const photoSize = () => levelFor().photo;
// Secondes de pose, part de la barre une fois la scène prête, millisecondes entre deux regards sur la carte graphique et entre deux aperçus.
const SETTLE = 2.2, READY = 0.12, GLANCE = 4, FRESH = 900;
const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });

async function shine({ tracer, level, canvas, shoot, onProgress, signal }) {
  const { passes } = level.photo, start = performance.now(), develop = () => shoot(() => tracer.show({ grain: grainAt(tracer.samples) }));
  let last = start, share = 0;
  while (share < 1) {
    await pause(GLANCE); signal?.throwIfAborted();
    tracer.work(passes);
    const now = performance.now();
    share = enough(tracer.samples, passes, (now - start) / 1000);
    if (share >= 1 || now - last < FRESH || tracer.samples < 1) continue;
    last = now; develop(); onProgress(READY + (1 - READY) * share, canvas);
  }
  develop(); onProgress(1, canvas);
}

/** @param {{ options?: { angles?: object, light?: number, blur?: number } }} request `options` : angle et réglages choisis à l'écran */
export async function exportRender({ studio, look, onProgress, signal, options = {} }) {
  const { light, blur, angles } = { ...DEFAULTS, ...options }, { stage, renderer, rig, mannequin } = studio, level = levelFor(), { createTracer } = await import('../rendu/traceur.js');
  const tracer = createTracer({ renderer, level }), floor = slabs(), ready = tracer.ready();
  let outfit = null;
  ready.catch(() => {});
  studio.show.direct(poseFor(look));
  try {
    return await onSet(studio, { ...level.photo, shot: () => ({ ...FRAME, ...angles }) }, async ({ canvas, shoot }) => {
      onProgress(0.02);
      await settle(studio, SETTLE); signal?.throwIfAborted();
      outfit = stillOutfit(studio, look); onProgress(0.06); await pause(0);
      await tracer.load(freeze({ studio, outfit }), { panorama: stage.panorama, wall: stage.gallery.bay(renderer), floor });
      await ready; signal?.throwIfAborted();
      tracer.resize(level.photo.w, level.photo.h); tracer.lights(lighting(stage, light)); tracer.aim(rig.camera, lensOf(rig.camera.position, mannequin.root.position, blur));
      await shine({ tracer, level, canvas, shoot, onProgress, signal });
      return { blob: await toBlob(canvas), ext: 'png' };
    });
  } finally { outfit?.dispose(); floor.dispose(); tracer.dispose(); }
}
