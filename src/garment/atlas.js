// Patron à plat du vêtement : dos et devant côte à côte, manches en dessous, à la même échelle.
import { ARM_DIR, bonePos } from '../body/skeleton.js';

export const ATLAS = 1.36; // largeur du patron en mètres
export const REGION = { front: 0, back: 1, sleeveL: 2, sleeveR: 3, collar: 4 };
// Le col de la chemise se déplie au-dessus du patron (v > 1) : ses couleurs ne viennent pas de l'image du tissu.
export const COLLAR_LENGTH = 0.505, COLLAR_FOLD = 1.2;
const TORSO_Y0 = 0.745, SLEEVE_T0 = -0.09, SLEEVE_H = 0.6, MEAN_R = 0.066;
const CX = [0.34, 1.02];
export const SPLIT = SLEEVE_H / ATLAS; // hauteur qui sépare le buste des manches sur le patron
const S = bonePos('armL');

// Centre (u) et convention de hauteur de chaque pièce, en mètres dans le patron.
export const torsoUV = (region, x, y) => [CX[region] + (region === REGION.front ? x : -x), SLEEVE_H + (y - TORSO_Y0)].map((v) => v / ATLAS);
export const sleeveUV = (region, t, across) => [CX[region - 2] + across, SLEEVE_H - 0.01 - (t - SLEEVE_T0) * 0.93].map((v) => v / ATLAS);

/** Point du col : `s` mètres le long du pli depuis le milieu du dos (négatif vers le cœur), `down` mètres sous le pli. */
export const collarUV = (s, down) => [0.5 + s / ATLAS, COLLAR_FOLD - down / ATLAS];

export function uvFor(region, p) {
  if (region <= REGION.back) return torsoUV(region, p[0], p[1]);
  const ax = Math.abs(p[0]);
  const t = (ax - S[0]) * ARM_DIR[0] + (p[1] - S[1]) * ARM_DIR[1];
  const out = (ax - S[0]) * -ARM_DIR[1] + (p[1] - S[1]) * ARM_DIR[0];
  const z = p[2] - S[2];
  const angle = Math.atan2(region === REGION.sleeveL ? -z : z, out);
  return sleeveUV(region, t, angle * MEAN_R);
}
