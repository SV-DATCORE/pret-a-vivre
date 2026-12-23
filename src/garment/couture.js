// Coudre sur un tissu : suivre ses bords et marcher dessus, triangle après triangle, pour savoir où tombe chaque point d'une garniture.
// Une place sur le tissu : un triangle et trois parts, `{ t, share: [a, b, c] }`. Au-delà du bord, les parts sortent de [0, 1] : le tissu est prolongé tout droit.
import { loopsOf } from './couches.js';

const ARM = 0.24; // au-delà, un bord est celui d'une manche, en mètres depuis le milieu
const LEVEL = 0.03; // deux jambes ont leur ourlet à la même hauteur, à cela près
const TINY = 1e-9, MOST = 400; // triangles traversés au plus par une marche

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix = (a, b, f) => [0, 1, 2].map((k) => a[k] * (1 - f) + b[k] * f);

const topologies = new WeakMap();
/** Voisins et bords d'un tissu : ils ne changent jamais, quelle que soit sa taille. @param {Uint32Array} tris */
function topologyOf(tris) {
  if (topologies.has(tris)) return topologies.get(tris);
  const edges = new Map(), next = new Int32Array(tris.length).fill(-1), key = (a, b) => a * 1e6 + b;
  for (let t = 0; t < tris.length; t += 3) for (let k = 0; k < 3; k++) edges.set(key(tris[t + k], tris[t + ((k + 1) % 3)]), t + k);
  for (let t = 0; t < tris.length; t += 3) for (let k = 0; k < 3; k++) next[t + k] = edges.get(key(tris[t + ((k + 1) % 3)], tris[t + k])) ?? -1;
  const topology = { next, loops: loopsOf(tris), edge: (a, b) => edges.get(key(a, b)) ?? -1 };
  topologies.set(tris, topology);
  return topology;
}

/** @param {Float32Array} position le tissu à sa place @param {Uint32Array} tris @returns {object} de quoi marcher dessus */
export const clothOf = (position, tris) => ({ position, tris, ...topologyOf(tris) });
const at = ({ position }, i) => [position[3 * i], position[3 * i + 1], position[3 * i + 2]];
const cornersOf = (cloth, t) => [0, 1, 2].map((k) => at(cloth, cloth.tris[t + k]));
/** Normale d'un triangle. */
export const facing = (cloth, t) => { const [a, b, c] = cornersOf(cloth, t); return unit(cross(sub(b, a), sub(c, a))); };
/** Point du tissu à cette place. */
export const pointAt = (cloth, { t, share }) => { const p = cornersOf(cloth, t); return [0, 1, 2].map((k) => p[0][k] * share[0] + p[1][k] * share[1] + p[2][k] * share[2]); };
/** Une direction du plan d'un triangle, comptée sur ses deux premiers côtés : elle tourne et s'étire avec lui. @returns {[number, number]} */
export function leanOf(cloth, t, g) {
  const [a, b, c] = cornersOf(cloth, t), u = sub(b, a), v = sub(c, a), uu = dot(u, u), uv = dot(u, v), vv = dot(v, v), det = uu * vv - uv * uv || TINY, gu = dot(g, u), gv = dot(g, v);
  return [(gu * vv - gv * uv) / det, (gv * uu - gu * uv) / det];
}

/**
 * Marche tout droit sur le tissu : au passage d'une arête, la direction se plie avec lui.
 * @param {object} cloth @param {{ t: number, share: number[] }} from @param {number[]} way direction, de longueur 1
 * @param {number} length en mètres @param {(t: number) => number[]} [steer] direction à tenir dans chaque triangle ; sans elle, on va tout droit
 * @returns {{ t: number, share: number[], way: number[], left: number }} place d'arrivée, direction prise, et ce qu'il restait à parcourir au bord du tissu
 */
export function walk(cloth, from, way, length, steer) {
  let { t, share } = from, dir = way, left = length, came = -1;
  for (let n = 0; n < MOST; n++) {
    const [bu, bv] = leanOf(cloth, t, dir), rate = [-bu - bv, bu, bv];
    // L'arête k joint les sommets k et k + 1 : on la touche quand la part du troisième tombe à zéro.
    let out = -1, far = Infinity;
    for (let k = 0; k < 3; k++) {
      const o = (k + 2) % 3;
      if (t + k === came || rate[o] >= -TINY) continue;
      const d = Math.max(0, share[o]) / -rate[o];
      if (d < far) { far = d; out = k; }
    }
    if (out < 0 || far >= left) return { t, share: share.map((s, i) => s + rate[i] * left), way: dir, left: 0 };
    const over = cloth.next[t + out];
    if (over < 0) return { t, share: share.map((s, i) => s + rate[i] * left), way: dir, left: left - far };
    const reached = share.map((s, i) => s + rate[i] * far), a = cloth.tris[t + out], b = cloth.tris[t + ((out + 1) % 3)], side = unit(sub(at(cloth, b), at(cloth, a)));
    const n1 = facing(cloth, t), to = 3 * Math.floor(over / 3), k = over - to, n2 = facing(cloth, to), along = dot(dir, side), beside = dot(dir, cross(n1, side));
    // De l'autre côté, l'arête se lit dans l'autre sens.
    const next = [0, 0, 0]; next[k] = reached[(out + 1) % 3]; next[(k + 1) % 3] = reached[out];
    left -= far; t = to; share = next; came = over;
    const c2 = cross(n2, side);
    dir = steer ? steer(to) : unit([0, 1, 2].map((i) => side[i] * along + c2[i] * beside));
  }
  return { t, share, way: dir, left };
}

/**
 * Les bords d'une pièce, reconnus à leur place.
 * @param {{ position: Float32Array, simTris: Uint32Array }} part au repos @param {number[][]} [loops]
 * @returns {{ hems: number[][], neck: number[]|null, arms: { loop: number[], side: number }[] }} une veste n'a qu'un bord, ourlet et devants compris
 */
export function rimsOf({ position, simTris }, loops = topologyOf(simTris).loops) {
  const mean = (loop, k) => loop.reduce((s, i) => s + position[3 * i + k], 0) / loop.length;
  const rims = loops.map((loop) => ({ loop, x: mean(loop, 0), y: mean(loop, 1) })), body = rims.filter((r) => Math.abs(r.x) < ARM).sort((a, b) => a.y - b.y);
  return {
    hems: body.filter((r) => r.y < body[0].y + LEVEL).sort((a, b) => b.x - a.x).map((r) => r.loop), neck: body.length > 1 && body.at(-1).y > body[0].y + LEVEL ? body.at(-1).loop : null,
    arms: rims.filter((r) => Math.abs(r.x) >= ARM).map(({ loop, x }) => ({ loop, side: Math.sign(x) })),
  };
}

/** Un bord prêt à garnir : sa longueur, et sa place à toute distance du départ. @param {object} cloth @param {number[]} loop */
export function edgeOf(cloth, loop) {
  const n = loop.length, spots = loop.map((i) => at(cloth, i)), runs = [0];
  for (let i = 0; i < n; i++) runs.push(runs[i] + Math.hypot(...sub(spots[(i + 1) % n], spots[i])));
  // Le sens du bord est adouci : ses crans, laissés par le maillage, feraient zigzaguer une garniture.
  let along = spots.map((_, i) => unit(sub(spots[(i + 1) % n], spots[(i + n - 1) % n])));
  for (let k = 0; k < 2; k++) along = along.map((d, i) => unit([0, 1, 2].map((c) => along[(i + n - 1) % n][c] + 2 * d[c] + along[(i + 1) % n][c])));
  const long = runs[n];
  return {
    long,
    /** Place du bord à `s` mètres du départ, et direction qui rentre dans le tissu. */
    at(s) {
      const u = ((s % long) + long) % long;
      let low = 0, high = n - 1;
      while (low < high) { const m = (low + high + 1) >> 1; if (runs[m] <= u) low = m; else high = m - 1; }
      const e = cloth.edge(loop[low], loop[(low + 1) % n]), t = 3 * Math.floor(e / 3), f = Math.min(1, (u - runs[low]) / (runs[low + 1] - runs[low] || 1)), share = [0, 0, 0];
      share[e - t] = 1 - f; share[(e - t + 1) % 3] = f;
      return { t, share, way: unit(cross(facing(cloth, t), mix(along[low], along[(low + 1) % n], f))) };
    },
  };
}

const X = [1, 0, 0];
/** Direction, dans un triangle, d'une ligne qui descend sans quitter le plan `x` constant : le milieu d'une pièce, quelles que soient ses pinces. */
export const plumb = (cloth) => (t) => { const d = unit(cross(X, facing(cloth, t))); return d[1] > 0 ? d.map((v) => -v) : d; };

/** Là où un bord croise le plan vertical `x`, devant ou derrière. @param {number} side 1 devant, -1 derrière @returns {{ t: number, share: number[] }|null} */
export function crossing(cloth, loop, x, side) {
  let best = null, most = -Infinity;
  loop.forEach((i, k) => {
    const j = loop[(k + 1) % loop.length], a = at(cloth, i), b = at(cloth, j);
    if ((a[0] - x) * (b[0] - x) > 0 || a[0] === b[0]) return;
    const f = (x - a[0]) / (b[0] - a[0]), z = side * (a[2] + (b[2] - a[2]) * f), e = cloth.edge(i, j);
    if (z <= most || e < 0) return;
    const t = 3 * Math.floor(e / 3), share = [0, 0, 0]; share[e - t] = 1 - f; share[(e - t + 1) % 3] = f;
    most = z; best = { t, share };
  });
  return best;
}

/** Places à intervalles réguliers, du col vers l'ourlet, le long du milieu d'une pièce. @returns {{ t: number, share: number[], way: number[] }[]} s'arrête au bord ou à `length` */
export function trail(cloth, start, every, length) {
  const steer = plumb(cloth), out = [{ ...start, way: steer(start.t) }];
  for (let left = Math.floor(length / every + 1e-6); left > 0; left--) {
    const last = out.at(-1), next = walk(cloth, last, steer(last.t), every, steer);
    if (next.left > 0) break;
    out.push(next);
  }
  return out;
}
