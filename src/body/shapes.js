// Formes du mannequin et des vêtements, décrites en champs de distance.
import { ARM_DIR, UPPER_ARM, FOREARM, bonePos } from './skeleton.js';
import { neck } from './face.js';
import { cone, column, ellipsoid, profile, roundBox, smin, smax, smoothstep } from '../core/sdf.js';

const S = bonePos('armL'), E = bonePos('foreL'), W = bonePos('handL');
const ARM_OUT = [-ARM_DIR[1], ARM_DIR[0], 0]; // normale extérieure du bras, dans le plan XY
export const armParam = (p) => (p[0] - S[0]) * ARM_DIR[0] + (p[1] - S[1]) * ARM_DIR[1];
const mirror = (f) => (p) => f([Math.abs(p[0]), p[1], p[2]]);
const frame = (t, n, z) => [W[0] + ARM_DIR[0] * t + ARM_OUT[0] * n, W[1] + ARM_DIR[1] * t + ARM_OUT[1] * n, W[2] + z];

// --- Mannequin ---------------------------------------------------------------
const torsoCol = column(profile([
  [0.78, 0.12, 0.085, -0.004], [0.86, 0.160, 0.108, -0.012], [0.93, 0.170, 0.113, -0.013], [1.0, 0.158, 0.103, -0.006],
  [1.08, 0.136, 0.090, 0.0], [1.18, 0.146, 0.099, 0.002], [1.28, 0.166, 0.112, 0.004], [1.36, 0.166, 0.104, -0.004],
  [1.42, 0.118, 0.082, -0.014], [1.47, 0.062, 0.062, -0.02], [1.52, 0.054, 0.056, -0.018],
]), 2.25);
export const torso = (p) => {
  const shoulders = mirror((q) => cone(q, [0.03, 1.425, -0.016], [0.165, 1.402, -0.012], 0.045, 0.046))(p);
  return smin(smin(Math.max(torsoCol(p), p[1] - 1.5), shoulders, 0.07), neck(p), 0.04);
};
export const armBare = (p) => {
  const upper = cone(p, S, E, 0.047, 0.037);
  const delt = ellipsoid(p, [S[0] + 0.012, S[1] - 0.016, S[2]], [0.054, 0.066, 0.055]);
  const fore = cone(p, E, W, 0.037, 0.0235);
  const b = [E[0] + ARM_DIR[0] * 0.07, E[1] + ARM_DIR[1] * 0.07, E[2] - 0.003];
  const bulge = cone(p, E, b, 0.036, 0.039);
  return smin(smin(smin(upper, delt, 0.03), fore, 0.03), bulge, 0.03);
};
export const hand = (p) => {
  const d = [p[0] - W[0], p[1] - W[1], p[2] - W[2]];
  const q = [d[0] * ARM_DIR[0] + d[1] * ARM_DIR[1], d[0] * ARM_OUT[0] + d[1] * ARM_OUT[1], d[2]];
  const palm = roundBox(q, [0.052, 0, 0.0], [0.045, 0.014, 0.037], 0.013);
  const heel = cone(q, [0.0, 0, -0.002], [0.035, 0, -0.002], 0.0215, 0.022);
  const thumb = Math.min(
    cone(q, [0.026, -0.004, 0.026], [0.062, -0.012, 0.055], 0.0135, 0.0105),
    cone(q, [0.062, -0.012, 0.055], [0.092, -0.016, 0.062], 0.0105, 0.0085));
  // Doigts détendus : trois phalanges qui se replient un peu plus à chaque articulation.
  const fingers = [[0.0275, 0.073, 0.0088, 0.16], [0.0095, 0.084, 0.0092, 0.24], [-0.0085, 0.077, 0.0088, 0.3], [-0.0255, 0.058, 0.0078, 0.36]].map(([z, len, r, curl]) => {
    let at = [0.086, 0, z], angle = curl * 0.6, best = 1;
    for (const [k, share] of [0.46, 0.31, 0.23].entries()) {
      const to = [at[0] + Math.cos(angle) * len * share * 1.06, at[1] - Math.sin(angle) * len * share * 1.06, z * (1 + 0.02 * k)];
      best = Math.min(best, cone(q, at, to, r - 0.0006 * k, r - 0.0006 * (k + 1)));
      at = to; angle += curl * 1.5;
    }
    return best;
  });
  return smin(smin(smin(palm, heel, 0.02), thumb, 0.014), Math.min(...fingers), 0.008);
};
export const leg = (p) => {
  const hip = bonePos('thighL'), knee = bonePos('shinL'), ankle = bonePos('footL');
  const thigh = cone(p, hip, knee, 0.084, 0.05);
  const shin = cone(p, knee, ankle, 0.048, 0.033);
  const calf = ellipsoid(p, [0.097, 0.375, -0.016], [0.046, 0.12, 0.05]);
  const cap = ellipsoid(p, [0.094, 0.515, 0.026], [0.036, 0.046, 0.036]);
  return smin(smin(smin(thigh, shin, 0.04), calf, 0.04), cap, 0.03);
};

// --- Chaussures --------------------------------------------------------------
const soleOutline = (p, grow) => {
  const q = [p[0], 0, p[2]];
  return smin(cone(q, [0.097, 0, -0.052], [0.1, 0, 0.03], 0.034 + grow, 0.034 + grow),
    cone(q, [0.103, 0, 0.085], [0.1, 0, 0.14], 0.045 + grow, 0.036 + grow), 0.04);
};
export const sole = (p) => smax(soleOutline(p, 0.006), Math.abs(p[1] - 0.017 - smoothstep(0.1, 0.2, p[2]) * 0.008) - 0.017, 0.008);
export const shoe = (p) => {
  const heel = ellipsoid(p, [0.097, 0.06, -0.048], [0.039, 0.066, 0.045]);
  const toe = ellipsoid(p, [0.102, 0.04, 0.105], [0.046, 0.041, 0.08]);
  const instep = cone(p, [0.097, 0.088, -0.012], [0.101, 0.048, 0.105], 0.04, 0.034);
  const collar = cone(p, [0.096, 0.07, -0.022], [0.096, 0.14, -0.024], 0.041, 0.043);
  return Math.max(smin(smin(smin(heel, toe, 0.04), instep, 0.04), collar, 0.03), 0.022 - p[1]);
};

// --- Bas ---------------------------------------------------------------------
const waist = column(profile([
  [0.74, 0.14, 0.104, -0.004], [0.8, 0.162, 0.114, -0.006], [0.86, 0.177, 0.12, -0.01], [0.93, 0.176, 0.117, -0.011], [1.0, 0.162, 0.106, -0.007], [1.06, 0.145, 0.095, 0],
]), 2.3);
const bottoms = (crotch, legs) => (p) => smin(smax(waist(p), crotch - p[1], 0.03), mirror(legs)(p), 0.045);
// Garder un espace supérieur à une cellule du maillage entre les jambes à l'ourlet.
export const shorts = bottoms(0.725, (p) => cone(p, [0.093, 0.9, -0.002], [0.119, 0.5, 0.004], 0.1, 0.094));
export const trousers = bottoms(0.779, (p) => Math.min(
  cone(p, [0.099, 0.9, -0.004], [0.099, 0.5, 0.006], 0.097, 0.070),
  cone(p, [0.099, 0.5, 0.006], [0.1, 0.06, -0.006], 0.070, 0.052)));

// --- Hauts -------------------------------------------------------------------
const sleeve = (radius) => (p) => {
  const t = armParam(p);
  const c = Math.max(t, 0);
  const d = Math.hypot(p[0] - S[0] - ARM_DIR[0] * c, p[1] - S[1] - ARM_DIR[1] * c, (p[2] - S[2]) * 0.96);
  return d - radius(t)[0];
};
const upper = ({ body, yoke, arm, blend }) => {
  const col = column(profile(body), 2.35);
  const trunk = (p) => smin(Math.max(col(p), p[1] - 1.49), mirror((q) => cone(q, [0.045, 1.426, -0.015], [0.168, 1.397, -0.012], yoke[0], yoke[1]))(p), 0.06);
  const arms = mirror(sleeve(profile(arm)));
  return { trunk, arms, sdf: (p) => smin(trunk(p), arms(p), blend) };
};
// Encolure : cylindre incliné vers l'avant autour du cou, resserré de `nape` mètres sur la nuque pour ne pas déborder du dos.
export const NECKLINES = {
  maillot: { r: .079, tilt: .4, nape: .012, scoop: .009 }, chemise: { r: .07, tilt: .28, nape: 0 },
  tee: { r: .077, tilt: .48, nape: .009, scoop: .011 }, polo: { r: .07, tilt: .28, nape: 0 },
  tunique: { r: .063, tilt: .21, nape: .003 },
};
const neckRadius = ({ r, nape, scoop = 0 }, facing) =>
  r - nape * smoothstep(.2, -.8, facing) + scoop * smoothstep(.05, .83, facing) * (1 + .42 * smoothstep(1, .8, facing));
const NECK_AT = { y: 1.475, z: -0.016 };
// Courbe lisse où l'encolure coupe le tissu : le bord-côte y est cousu.
export const necklineCurve = (kind, angles) => {
  const { sdf } = GARMENTS[kind], { tilt } = NECKLINES[kind], { y, z } = NECK_AT, l = Math.hypot(1, tilt), axis = [0, 1 / l, tilt / l], front = [0, -tilt / l, 1 / l];
  return angles.map((a) => {
    const r = neckRadius(NECKLINES[kind], Math.cos(a));
    const out = [Math.sin(a), front[1] * Math.cos(a), front[2] * Math.cos(a)];
    const at = (h) => [out[0] * r, y + out[1] * r + axis[1] * h, z + out[2] * r + axis[2] * h];
    let hi = 0.08, lo = -0.06;
    for (let k = 0; k < 28; k++) { const m = (hi + lo) / 2; if (sdf(at(m)) > 0) hi = m; else lo = m; }
    return { p: at((hi + lo) / 2), out, axis };
  });
};
const neckHole = (line) => (p) => {
  if (p[1] < 1.36) return -0.05;
  const l = Math.hypot(1, line.tilt), ay = 1 / l, az = line.tilt / l;
  const dy = p[1] - NECK_AT.y, dz = p[2] - NECK_AT.z, t = dy * ay + dz * az;
  if (t < -0.06) return -0.05;
  const away = Math.hypot(p[0], dy - ay * t, dz - az * t);
  return neckRadius(line, (dz * ay - dy * az) / Math.max(away, 1e-6)) - away;
};

const jerseyBlock = {
  body: [[0.7, 0.228, 0.156, -0.004], [0.82, 0.222, 0.152, -0.004], [0.95, 0.212, 0.146, -0.003], [1.1, 0.202, 0.137, 0], [1.24, 0.202, 0.139, 0.003],
    [1.33, 0.197, 0.132, 0], [1.4, 0.164, 0.108, -0.009], [1.46, 0.092, 0.084, -0.016], [1.5, 0.07, 0.075, -0.018]],
  yoke: [0.062, 0.061], arm: [[-0.05, 0.07], [0.06, 0.077], [0.16, 0.084], [0.28, 0.09]], blend: 0.04,
};
const jersey = upper(jerseyBlock);
const tee = upper({
  ...jerseyBlock,
  body: jerseyBlock.body.map(([y, x, z, center]) => [y, x * .966, z * .974, center]),
  arm: [[-.05,.067],[.06,.073],[.16,.073],[.24,.071]],
});
const shirt = upper({
  body: [[0.66, 0.222, 0.154, -0.006], [0.82, 0.209, 0.146, -0.006], [0.95, 0.193, 0.132, -0.004], [1.1, 0.180, 0.119, 0], [1.24, 0.188, 0.133, 0.006],
    [1.33, 0.183, 0.122, 0], [1.4, 0.159, 0.101, -0.009], [1.46, 0.092, 0.084, -0.016], [1.5, 0.07, 0.075, -0.018]],
  yoke: [0.06, 0.058], blend: 0.034,
  arm: [[-0.05, 0.061], [0.06, 0.064], [0.2, 0.058], [0.34, 0.053], [0.45, 0.050], [0.474, 0.049], [0.486, 0.0395], [0.56, 0.0385]],
});

const polo = upper({
  body: [[.75,.204,.142,-.006],[.9,.202,.137,-.005],[1.09,.183,.12,0],[1.24,.188,.132,.005],
    [1.33,.183,.122,0],[1.4,.159,.101,-.009],[1.46,.092,.084,-.016],[1.5,.07,.075,-.018]],
  yoke: [.06,.058], blend: .034,
  arm: [[-.05,.061],[.06,.068],[.16,.063],[.19,.059],[.25,.059]],
});
const opening = (type, bottom, angle) => {
  const hole = neckHole(NECKLINES[type]);
  return (p) => Math.max(hole(p), p[2] > 0 ? Math.min((p[1] - bottom) * angle - Math.abs(p[0]), .03) : -.05);
};

export const GARMENTS = {
  tee: {
    ...tee, bottoms: 'trousers', sleeveEnd: .215, neck: neckHole(NECKLINES.tee),
    hem: (p) => .842 - p[1],
  },
  polo: {
    ...polo, bottoms: 'trousers', sleeveEnd: .211, neck: opening('polo', 1.385, .37),
    hem: (p) => .827 - .014 * smoothstep(.015,-.07,p[2]) - p[1],
  },
  tunique: {
    ...shirt, bottoms: 'trousers', sleeveEnd: .39, neck: neckHole(NECKLINES.tunique),
    hem: (p) => .805 + .016 * smoothstep(.17,.21,Math.abs(p[0])) - p[1],
  },
  maillot: {
    ...jersey, bottoms: 'shorts', sleeveEnd: 0.215,
    neck: neckHole(NECKLINES.maillot),
    hem: (p) => 0.826 - p[1],
  },
  chemise: {
    ...shirt, bottoms: 'trousers', sleeveEnd: UPPER_ARM + FOREARM - 0.004,
    neck: opening('chemise', 1.378, .36),
    hem: (p) => .838 + .043 * Math.min(1, (p[0] / .20) ** 2) - .022 * smoothstep(.02,-.1,p[2]) - p[1],
  },
};
