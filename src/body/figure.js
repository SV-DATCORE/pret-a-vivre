// Volumes du corps en champs de distance. La peau vient de Blender (tools/mannequin) ; ces formes simples disent où finit
// le buste et où commence le bras, pour les poids d'animation.
import { cone, column, ellipsoid, profile, smax, smin } from '../core/sdf.js';
import { ARM_DIR, bonePos } from './skeleton.js';

const S = bonePos('armL');
/** Distance le long du bras gauche depuis l'épaule. @param {number[]} p @returns {number} */
export const armParam = (p) => (p[0] - S[0]) * ARM_DIR[0] + (p[1] - S[1]) * ARM_DIR[1];
const mirror = (f) => (p) => f([Math.abs(p[0]), p[1], p[2]]);

// --- Buste et bras -----------------------------------------------------------
const neck = (p) => cone(p, [0, 1.43, -0.026], [0, 1.618, -0.016], 0.047, 0.038);
// Bassin arrondi en bas, buste qui s'efface dans le cou en haut : aucune coupe franche.
const torsoCol = column(profile([
  [0.72, 0.07, 0.056, -0.006], [0.77, 0.109, 0.08, -0.007], [0.83, 0.147, 0.102, -0.01], [0.89, 0.166, 0.112, -0.013], [0.945, 0.167, 0.111, -0.012], [1.01, 0.153, 0.101, -0.005],
  [1.09, 0.1365, 0.091, 0.0], [1.17, 0.1435, 0.0965, 0.002], [1.28, 0.163, 0.11, 0.003], [1.35, 0.164, 0.105, -0.003],
  [1.41, 0.126, 0.086, -0.012], [1.46, 0.074, 0.066, -0.018], [1.52, 0.04, 0.042, -0.02],
]), 2.2);
// La pente du trapèze part du cou et descend jusqu'à l'épaule.
const shoulders = mirror((q) => cone(q, [0.025, 1.447, -0.02], [0.168, 1.398, -0.012], 0.04, 0.044));
const breast = (p, x) => ellipsoid(p, [x, 1.282, 0.04], [0.078, 0.082, 0.053]);
const chest = (p) => smin(breast(p, 0.06), breast(p, -0.06), 0.06);
export const torso = (p) => smin(smin(smin(smax(torsoCol(p), p[1] - 1.475, 0.07), chest(p), 0.07), shoulders(p), 0.06), neck(p), 0.045);

// Rayon du bras de l'épaule au poignet : une seule courbe, sans bosse au coude.
const armRadius = profile([
  [-0.06, 0.036], [-0.02, 0.0425], [0.03, 0.0455], [0.075, 0.0455], [0.13, 0.0425], [0.21, 0.0385], [0.285, 0.0358], [0.335, 0.0372], [0.39, 0.0352], [0.45, 0.0298], [0.5, 0.0252], [0.54, 0.0235], [0.6, 0.0235],
]);
export const arm = (p) => {
  const t = armParam(p), c = Math.max(t, 0);
  return Math.hypot(p[0] - S[0] - ARM_DIR[0] * c, p[1] - S[1] - ARM_DIR[1] * c, (p[2] - S[2]) * 1.03) - armRadius(t)[0];
};
/** Volumes séparés dont les poids d'animation ont besoin. */
export const FIGURE = { trunk: torso, arms: mirror(arm) };
