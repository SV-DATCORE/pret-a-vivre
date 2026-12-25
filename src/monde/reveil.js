// Le réveil du seuil : la robe se trace d'abord à l'encre, puis la couleur la gagne. Logique pure, sans écran ni 3D.
import { smooth } from './voyage.js';

// En secondes : le trait se pose, on le regarde un instant, puis la couleur gagne la feuille.
const TRACE = 1.2, LOOK = 0.35, BLOOM = 2;
export const LENGTH = TRACE + LOOK + BLOOM;
// Le visiteur qui part déjà n'attend pas : la couleur le rattrape.
const HURRY = 3.5;

/** @param {{ calm?: boolean }} options `calm` : pas de réveil, la robe est déjà en soie. */
export function createWaking({ calm = false } = {}) {
  let clock = calm ? LENGTH : 0, awake = false;
  return {
    /** Le rideau se lève : le trait commence. */
    start() { awake = true; },
    /** Part du croquis déjà tracée. */
    get traced() { return Math.min(1, clock / TRACE); },
    /** Part de l'image que la couleur a gagnée. */
    get life() { return clock >= LENGTH ? 1 : smooth((clock - TRACE - LOOK) / BLOOM); },
    get done() { return clock >= LENGTH; },
    /** @param {number} dt @param {boolean} [leaving] le visiteur quitte déjà le seuil */
    update(dt, leaving = false) { if (awake && clock < LENGTH) clock = Math.min(LENGTH, clock + dt * (leaving ? HURRY : 1)); },
  };
}
