// Répartition analytique de chaque point entre les os voisins.
import { smoothstep } from '../core/sdf.js';
import { ARM_DIR, BONE_INDEX, bonePos } from './skeleton.js';

const S = bonePos('armL'), E = bonePos('foreL'), W = bonePos('handL');
const arm = (p, o) => (Math.abs(p[0]) - o[0]) * ARM_DIR[0] + (p[1] - o[1]) * ARM_DIR[1];

const trunk = (y) => {
  const toSpine = smoothstep(0.96, 1.1, y), toChest = smoothstep(1.08, 1.26, y), toNeck = smoothstep(1.455, 1.54, y), toHead = smoothstep(1.545, 1.615, y);
  return {
    hips: 1 - toSpine, spine: toSpine * (1 - toChest), chest: toChest * (1 - toNeck), neck: toNeck * (1 - toHead), head: toHead,
  };
};
const armChain = (p, side, amount) => {
  const e = smoothstep(-0.04, 0.04, arm(p, E)), h = smoothstep(-0.012, 0.012, arm(p, W));
  return { [`arm${side}`]: amount * (1 - e), [`fore${side}`]: amount * e * (1 - h), [`hand${side}`]: amount * e * h };
};
const legChain = (p, side, amount, rigidFoot) => {
  const k = smoothstep(0.565, 0.445, p[1]), f = rigidFoot ? 1 : smoothstep(0.12, 0.07, p[1]), t = rigidFoot ? smoothstep(0.075, 0.125, p[2]) : 0;
  return { [`thigh${side}`]: amount * (1 - k), [`shin${side}`]: amount * k * (1 - f), [`foot${side}`]: amount * k * f * (1 - t), [`toe${side}`]: amount * k * f * t };
};
const scale = (o, s) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v * s]));
const sideOf = (p) => (p[0] >= 0 ? 'L' : 'R');

export const bodyWeights = {
  trunk: (p) => trunk(p[1]),
  // Le menton avance au-dessus du cou : il doit suivre la tête, pas la gorge.
  head: (p) => {
    const w = trunk(p[1]), chin = smoothstep(0.012, 0.045, p[2]) * smoothstep(1.555, 1.58, p[1]);
    return { ...scale(w, 1 - chin), head: w.head + (1 - w.head) * chin };
  },
  arm: (p) => {
    const a = smoothstep(-0.06, 0.05, arm(p, S));
    return { [`clav${sideOf(p)}`]: 1 - a, ...armChain(p, sideOf(p), a) };
  },
  leg: (p) => legChain(p, sideOf(p), 1, false),
  foot: (p) => legChain(p, sideOf(p), 1, true),
  bottoms: (p) => {
    const amount = smoothstep(0.965, 0.8, p[1]), left = smoothstep(-0.035, 0.035, p[0]);
    const low = p[1] < 0.2 ? { y: 0.2 } : null;
    const q = low ? [p[0], low.y, p[2]] : p;
    return { ...scale(trunk(p[1]), 1 - amount), ...legChain(q, 'L', amount * left, false), ...legChain(q, 'R', amount * (1 - left), false) };
  },
};

// Vêtement : le torse et la manche se partagent l'épaule selon la couture d'emmanchure.
export const garmentWeights = ({ trunk: fTrunk, arms }) => (p) => {
  const side = sideOf(p);
  const a = smoothstep(-0.07, 0.055, fTrunk(p) - arms(p)) * smoothstep(1.02, 1.1, p[1] + Math.max(0, Math.abs(p[0]) - 0.24) * 4);
  const clav = smoothstep(0.05, 0.15, Math.abs(p[0])) * smoothstep(1.27, 1.4, p[1]) * 0.8;
  const thigh = smoothstep(0.92, 0.74, p[1]) * 0.35, left = smoothstep(-0.08, 0.08, p[0]);
  const base = scale(trunk(p[1]), (1 - a) * (1 - clav) * (1 - thigh));
  return { ...base, [`clav${side}`]: (1 - a) * clav, thighL: (1 - a) * thigh * left, thighR: (1 - a) * thigh * (1 - left), ...armChain(p, side, a) };
};

// Quatre influences maximum, normalisées sur 255.
export const packWeights = (w) => {
  const top = Object.entries(w).filter(([, v]) => v > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const sum = top.reduce((s, [, v]) => s + v, 0);
  const idx = [0, 0, 0, 0], wt = [0, 0, 0, 0];
  top.forEach(([name, v], i) => { idx[i] = BONE_INDEX[name]; wt[i] = Math.round((v / sum) * 255); });
  wt[0] += 255 - wt.reduce((s, v) => s + v, 0);
  return { idx, wt };
};
