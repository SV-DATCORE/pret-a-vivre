// Image HD de la tenue, posée sur le podium-bouton.
import { onSet, settle, toBlob } from './files.js';
import { ATTITUDES } from '../body/attitudes.js';
import { TENDANCES } from '../body/tendances.js';

export const IMAGE = { w: 2160, h: 2700 };
export const FRAME = { at: [0.02, 1.0, 0], h: 2.2, w: 1.5, az: 0.3, el: 0.05 };

/** La photo garde la pose choisie. Une tendance se photographie dans sa pose phare, le défilé en pose, la rotation à l'arrêt. */
export function poseFor({ animation }) {
  const pose = animation === 'tourner' ? 'vitrine' : TENDANCES[animation]?.still ?? animation;
  return Object.hasOwn(ATTITUDES, pose) ? pose : 'poser';
}

export async function exportImage({ studio, look, onProgress }) {
  studio.show.direct(poseFor(look));
  return onSet(studio, { ...IMAGE, shot: () => FRAME }, async ({ canvas, shoot }) => {
    onProgress(0.2, canvas);
    await settle(studio, 2.6);
    shoot(); onProgress(0.8, canvas);
    return { blob: await toBlob(canvas), ext: 'png' };
  });
}

export async function exportLogo({ studio, onProgress }) {
  onProgress(0.5);
  return { blob: await toBlob(studio.baker.toCanvas('color')), ext: 'png' };
}
