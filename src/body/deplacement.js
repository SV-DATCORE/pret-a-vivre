// Le déplacement du corps, prolongé à ce qu'il porte : chaque point d'un vêtement suit la peau la plus proche qui regarde du même côté.
import { clamp, smoothstep } from '../core/sdf.js';

const CELL = 0.02, REACH = 0.045; // côté d'une case, et distance au-delà de laquelle on lit le corps par paquets, en mètres
const PACK = 0.035, BLUR = 0.012, SPREAD = 0.35; // côté d'un paquet ; flou au contact de la peau, puis part de la distance
const TURNED = 0.03; // ce que compte une peau qui regarde ailleurs : l'autre cuisse, ou le buste vu depuis une manche

/** Normales lissées d'une surface. @param {ArrayLike<number>} position @param {ArrayLike<number>} index */
export function meshNormals(position, index) {
  const out = new Float32Array(position.length), P = position;
  for (let t = 0; t < index.length; t += 3) {
    const a = 3 * index[t], b = 3 * index[t + 1], c = 3 * index[t + 2];
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const i of [a, b, c]) { out[i] += x; out[i + 1] += y; out[i + 2] += z; }
  }
  for (let i = 0; i < out.length; i += 3) { const l = Math.hypot(out[i], out[i + 1], out[i + 2]) || 1; out[i] /= l; out[i + 1] /= l; out[i + 2] /= l; }
  return out;
}

/** Cases de `CELL` : rend les points d'une surface proches d'un endroit. */
export function gridOf(position) {
  const cells = new Map(), at = (v) => Math.floor(v / CELL), key = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + z + 512;
  for (let i = 0; i < position.length; i += 3) { const k = key(at(position[i]), at(position[i + 1]), at(position[i + 2])), list = cells.get(k); if (list) list.push(i / 3); else cells.set(k, [i / 3]); }
  return {
    /** Appelle `visit(i, distance²)` pour chaque point à moins de `radius`. */
    near(x, y, z, radius, visit) {
      const [x0, x1, y0, y1, z0, z1] = [x - radius, x + radius, y - radius, y + radius, z - radius, z + radius].map(at), most = radius * radius;
      for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) for (let k = z0; k <= z1; k++) for (const n of cells.get(key(i, j, k)) ?? []) {
        const d = (position[3 * n] - x) ** 2 + (position[3 * n + 1] - y) ** 2 + (position[3 * n + 2] - z) ** 2;
        if (d <= most) visit(n, d);
      }
    },
  };
}

/** Le corps résumé en paquets, une face à la fois : assez pour un tissu qui flotte loin de lui. */
function packed({ position, normal }, shift) {
  const packs = new Map();
  for (let i = 0; i < position.length; i += 3) {
    const k = [0, 1, 2].map((c) => Math.floor(position[i + c] / PACK)).join() + (normal[i] > 0) + (normal[i + 2] > 0);
    if (!packs.has(k)) packs.set(k, new Float64Array(10));
    const sum = packs.get(k);
    for (let c = 0; c < 3; c++) { sum[c] += position[i + c]; sum[3 + c] += normal[i + c]; sum[6 + c] += shift[i + c]; }
    sum[9] += 1;
  }
  const list = [...packs.values()], pick = (from, unit) => Float32Array.from(list.flatMap((s) => { const l = unit ? Math.hypot(s[3], s[4], s[5]) || 1 : s[9]; return [s[from] / l, s[from + 1] / l, s[from + 2] / l]; }));
  return { position: pick(0), normal: pick(3, true), shift: pick(6) };
}

/**
 * @param {{ position: Float32Array, normal: Float32Array }} skin corps de base
 * @param {Float32Array} shift déplacement de chacun de ses points
 * @returns {(position: ArrayLike<number>, normal: ArrayLike<number>, wanted?: (i: number) => boolean) => Float32Array} déplacement de points quelconques du corps de base
 */
export function createField(skin, shift) {
  const grid = gridOf(skin.position), far = packed(skin, shift), sum = new Float64Array(4);
  const add = (from, moves, i, d, d0, soft, nx, ny, nz) => {
    const facing = Math.max(TURNED, from[3 * i] * nx + from[3 * i + 1] * ny + from[3 * i + 2] * nz), w = Math.exp((d0 - d) / soft) * facing * facing;
    for (let k = 0; k < 3; k++) sum[k] += moves[3 * i + k] * w;
    sum[3] += w;
  };
  return (position, normal, wanted = () => true) => {
    const out = new Float32Array(position.length);
    for (let p = 0; p < position.length; p += 3) {
      if (!wanted(p / 3)) continue;
      const x = position[p], y = position[p + 1], z = position[p + 2], n = [normal[p], normal[p + 1], normal[p + 2]];
      let d0 = Infinity;
      grid.near(x, y, z, REACH, (_, d) => { d0 = Math.min(d0, d); });
      const close = d0 < Infinity;
      if (!close) for (let i = 0; i < far.position.length; i += 3) d0 = Math.min(d0, (far.position[i] - x) ** 2 + (far.position[i + 1] - y) ** 2 + (far.position[i + 2] - z) ** 2);
      const blur = BLUR + SPREAD * Math.sqrt(d0), soft = 2 * blur * blur, most = d0 + 4.5 * soft;
      sum.fill(0);
      if (close) grid.near(x, y, z, Math.sqrt(most), (i, d) => add(skin.normal, shift, i, d, d0, soft, ...n));
      else for (let i = 0; i < far.position.length / 3; i++) { const d = (far.position[3 * i] - x) ** 2 + (far.position[3 * i + 1] - y) ** 2 + (far.position[3 * i + 2] - z) ** 2; if (d < most) add(far.normal, far.shift, i, d, d0, soft, ...n); }
      for (let k = 0; k < 3; k++) out[p + k] = sum[k] / sum[3];
    }
    return out;
  };
}

const SEAM = 0.002; // deux points plus proches que cela sont cousus ensemble, en mètres
/** Pour chaque point, celui qui le représente : une couture a deux rangées de points, qui doivent bouger ensemble. */
export function welded(position) {
  const grid = gridOf(position), own = new Uint32Array(position.length / 3).map((_, i) => i);
  const root = (i) => { let at = i; while (own[at] !== at) at = own[at]; return at; };
  for (let i = 0; i < own.length; i++) grid.near(position[3 * i], position[3 * i + 1], position[3 * i + 2], SEAM, (j) => { const a = root(i), b = root(j); if (a !== b) own[Math.max(a, b)] = Math.min(a, b); });
  return own.map((_, i) => root(i));
}

/** Arêtes d'un maillage, une fois par triangle qui les touche. */
const linksOf = (index) => { const out = new Uint32Array(index.length * 2); for (let t = 0; t < index.length; t += 3) out.set([index[t], index[t + 1], index[t + 1], index[t + 2], index[t + 2], index[t]], 2 * t); return out; };

/** Lisse un déplacement sur le maillage : le tissu garde ses plis, seul le corps dessous change. */
export function relaxed(shift, index, times) {
  const links = linksOf(index), count = new Float32Array(shift.length / 3);
  for (const i of links) count[i] += 1;
  let now = shift;
  for (let t = 0; t < times; t++) {
    const around = new Float32Array(now.length);
    for (let e = 0; e < links.length; e += 2) { const a = 3 * links[e], b = 3 * links[e + 1]; for (let k = 0; k < 3; k++) { around[a + k] += now[b + k]; around[b + k] += now[a + k]; } }
    const before = now;
    now = around.map((v, i) => { const n = count[Math.floor(i / 3)]; return n ? before[i] * 0.5 + (v / n) * 0.5 : before[i]; });
  }
  return now;
}

/**
 * Répartit l'étirement le long du tissu : le vêtement suit le volume du corps, mais ne s'étire pas muscle par muscle.
 * @param {(i: number) => number} share part de chaque point, de 0 (rien ne change) à 1
 */
export function eased(shift, normal, index, times, share) {
  const smooth = relaxed(shift, index, times), out = shift.slice();
  for (let i = 0; i < shift.length; i += 3) {
    const w = share(i / 3), d = [0, 1, 2].map((k) => smooth[i + k] - shift[i + k]), through = d[0] * normal[i] + d[1] * normal[i + 1] + d[2] * normal[i + 2];
    for (let k = 0; k < 3; k++) out[i + k] += w * (d[k] - through * normal[i + k]);
  }
  return out;
}

const TOUCH = 0.008, JOIN = 0.008; // distance où un col touche le tissu, et longueur du raccord
const apart2 = (a, i, b, j) => (a[i] - b[j]) ** 2 + (a[i + 1] - b[j + 1]) ** 2 + (a[i + 2] - b[j + 2]) ** 2;
/**
 * Fait suivre une pièce cousue sur une autre : là où un col touche le tissu, il bouge avec lui ; le reste du col suit, et garde sa forme.
 * @param {ArrayLike<number>} position points de la pièce cousue
 * @param {ArrayLike<number>} shift son propre déplacement
 * @param {{ position: ArrayLike<number>, shift: ArrayLike<number> }} host pièce qui la porte
 */
export function attached(position, shift, host) {
  const seam = [];
  for (let i = 0; i < position.length; i += 3) {
    let at = -1, near = TOUCH * TOUCH;
    for (let j = 0; j < host.position.length; j += 3) { const d = apart2(position, i, host.position, j); if (d < near) { near = d; at = j; } }
    if (at >= 0) seam.push({ i, pull: [0, 1, 2].map((k) => host.shift[at + k] - shift[i + k]) });
  }
  return Float32Array.from(shift, (v, n) => {
    const k = n % 3; let total = 0, sum = 0;
    for (const { i, pull } of seam) { const w = 1 / (apart2(position, n - k, position, i) + JOIN * JOIN) ** 2; total += w; sum += w * pull[k]; }
    return total ? v + sum / total : v;
  });
}

const LEAST = 0.012, NEAR = 0.03; // jour rendu au tissu sur le nouveau corps, et distance où l'on s'en occupe
/** Jour entre un point et la peau la plus proche qui regarde du même côté, avec la normale de cette peau. */
function clearance({ position, normal, grid }, x, y, z, nx, ny, nz) {
  let best = Infinity, at = -1;
  grid.near(x, y, z, NEAR, (i, d) => { if (d < best && normal[3 * i] * nx + normal[3 * i + 1] * ny + normal[3 * i + 2] * nz > 0.2) { best = d; at = i; } });
  if (at < 0) return null;
  const n = [normal[3 * at], normal[3 * at + 1], normal[3 * at + 2]];
  return { n, gap: (x - position[3 * at]) * n[0] + (y - position[3 * at + 1]) * n[1] + (z - position[3 * at + 2]) * n[2] };
}

/** Repousse hors du nouveau corps un tissu qui s'en est trop approché. Il n'a jamais plus de jour qu'il n'en avait. */
export function cleared(position, normal, shift, before, after) {
  const out = shift.slice();
  for (let p = 0; p < position.length; p += 3) {
    const n = [normal[p], normal[p + 1], normal[p + 2]], was = clearance(before, position[p], position[p + 1], position[p + 2], ...n);
    if (!was) continue;
    const now = clearance(after, position[p] + shift[p], position[p + 1] + shift[p + 1], position[p + 2] + shift[p + 2], ...n), lack = now ? Math.min(was.gap, LEAST) - now.gap : 0;
    if (lack > 0) for (let k = 0; k < 3; k++) out[p + k] += now.n[k] * Math.min(lack, NEAR);
  }
  return out;
}

const HARMONICS = 4, AROUND = 64, ROUNDS = 12; // finesse du tour de taille : assez pour un bassin large ou plat, trop peu pour froisser le cuir
const TURN = 2 * Math.PI, slotOf = (a) => (Math.round((a / TURN) * AROUND) + AROUND) % AROUND;
/** Courbe fermée qui passe au plus près d'une valeur par direction, sans plis. @param {number[]} values @returns {(a: number) => number} */
function smoothTurn(values) {
  const part = (f) => values.reduce((s, v, i) => s + v * f((i / AROUND) * TURN), 0) / AROUND, mean = part(() => 1);
  const waves = Array.from({ length: HARMONICS }, (_, h) => [2 * part((a) => Math.cos((h + 1) * a)), 2 * part((a) => Math.sin((h + 1) * a))]);
  return (a) => waves.reduce((s, [c, d], h) => s + c * Math.cos((h + 1) * a) + d * Math.sin((h + 1) * a), mean);
}
/**
 * Comment bouge ce qui fait le tour de la taille, comme une ceinture et ses passants : d'un seul anneau, plat, sans plis, posé sur le bas.
 * @param {{ position: ArrayLike<number>, shift: ArrayLike<number> }} under le bas et son déplacement
 * @param {number} height hauteur de la taille
 * @param {number} reach demi-hauteur de l'anneau
 * @returns {(position: ArrayLike<number>) => Float32Array} déplacement de points de l'anneau
 */
export function girdle({ position, shift }, height, reach) {
  const seen = [], sum = Array.from({ length: AROUND }, () => [0, 0, 0, 0]);
  for (let i = 0; i < position.length; i += 3) {
    if (Math.abs(position[i + 1] - height) > reach) continue;
    const a = Math.atan2(position[i], position[i + 2]), move = [shift[i], shift[i + 1], shift[i + 2]];
    seen.push({ a, out: move[0] * Math.sin(a) + move[2] * Math.cos(a) });
    [...move, 1].forEach((v, k) => { sum[slotOf(a)][k] += v; });
  }
  if (!seen.length || sum.some((s) => !s[3])) throw new Error('Le bas ne fait pas le tour de la taille.');
  const lift = sum.reduce((s, m) => s + m[1] / m[3], 0) / AROUND;
  let x = sum.map((m) => m[0] / m[3]), z = sum.map((m) => m[2] / m[3]), turn, sunk;
  // L'anneau lissé passe parfois sous le bas : on l'écarte là où il s'enfonce, puis on lisse à nouveau.
  for (let round = 0; round <= ROUNDS; round++) {
    turn = [smoothTurn(x), smoothTurn(z)]; sunk = new Array(AROUND).fill(0);
    for (const { a, out } of seen) { const s = slotOf(a); sunk[s] = Math.max(sunk[s], out - turn[0](a) * Math.sin(a) - turn[1](a) * Math.cos(a)); }
    x = x.map((v, s) => v + sunk[s] * Math.sin((s / AROUND) * TURN)); z = z.map((v, s) => v + sunk[s] * Math.cos((s / AROUND) * TURN));
  }
  const spare = Math.max(...sunk);
  return (points) => {
    const out = new Float32Array(points.length);
    for (let i = 0; i < points.length; i += 3) { const a = Math.atan2(points[i], points[i + 2]); out.set([turn[0](a) + spare * Math.sin(a), lift, turn[1](a) + spare * Math.cos(a)], i); }
    return out;
  };
}

/** Part de peau et part de semelle à une hauteur : au ras du sol, le pied change de taille d'un bloc. */
export const soleShare = (y) => 1 - smoothstep(0.1, 0.17, clamp(y, 0, 1));
