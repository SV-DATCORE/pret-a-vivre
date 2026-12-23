// Le col et l'encolure : le bord du tissu rejoint la ligne où le col est monté, puis les deux bougent ensemble.
import { clamp, smoothstep } from '../core/sdf.js';
import { COLLAR_LENGTH, collarUV } from '../garment/atlas.js';
import { neckline, points, skin } from './mesh.js';

// Montage d'un col fermé, repris de tools/couture/cols.py : passes de lissage de l'encolure, tranches du col, et les quatre points de chaque tranche qui encadrent la couture.
const ROUNDS = 12, RINGS = 96, AROUND = [0, 1, 6, 7];
const REACH = 0.03; // la retouche du bord se fond dans le tissu sur cette distance
const SEAM = 0.01; // un point reprend ce que font les points cousus voisins, adouci sur cette distance

/** Part de chaque point cousu `rim` dans ce qui arrive au point `p`. La somme vaut 1. */
function shares(p, rim) {
  const near = rim.map((q) => 1 / ((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2 + SEAM * SEAM) ** 2), total = near.reduce((a, b) => a + b, 0);
  return near.map((v) => v / total);
}

/** Boucle de points adoucie. */
function smoothed(loop) {
  let line = loop;
  for (let k = 0; k < ROUNDS; k++) line = line.map((p, i) => p.map((v, n) => v / 2 + (line.at(i - 1)[n] + line[(i + 1) % line.length][n]) / 4));
  return line;
}

/** Point de la boucle `line` le plus proche de `p`. */
function nearestOn(line, p) {
  const spots = line.map((a, i) => {
    const b = line[(i + 1) % line.length], along = b.map((v, n) => v - a[n]), t = clamp(along.reduce((s, v, n) => s + v * (p[n] - a[n]), 0) / along.reduce((s, v) => s + v * v, 1e-12));
    return a.map((v, n) => v + along[n] * t);
  });
  const far = spots.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
  return spots[far.indexOf(Math.min(...far))];
}

/** Ligne de couture d'un col fermé : le milieu de son épaisseur, au pied. Elle est tenue hors de la peau, comme le col. */
function seamOf(collar) {
  const all = points(collar.position), size = all.length / RINGS;
  return Array.from({ length: RINGS }, (_, r) => [0, 1, 2].map((n) => AROUND.reduce((s, k) => s + all[r * size + k][n], 0) / AROUND.length));
}

/**
 * Amène le bord de l'encolure sur la ligne où un col fermé est monté : il passe entre ses deux faces, sans laisser de jour.
 * Un col rabattu couvre l'encolure : son vêtement ne change pas.
 * @param {{ position: Float32Array, simTris: Uint32Array, border: { piece: ArrayLike<number> }, collar: { position: Float32Array } }} part vêtement de tools/couture/couture.bin
 */
export function mounted(part) {
  if (part.border.piece.length) return part;
  const sewn = points(part.position), edge = neckline(part.simTris, part.position), rank = new Map(edge.map((i, k) => [i, k])), rim = edge.map((i) => sewn[i]);
  const seam = seamOf(part.collar), moves = smoothed(rim).map((p, k) => nearestOn(seam, p).map((v, n) => v - rim[k][n]));
  const position = Float32Array.from(sewn.flatMap((p, i) => {
    if (rank.has(i)) return p.map((v, n) => v + moves[rank.get(i)][n]);
    const fade = 1 - smoothstep(0, REACH, Math.min(...rim.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]))));
    if (!fade) return p;
    const share = shares(p, rim);
    return p.map((v, n) => v + fade * moves.reduce((s, m, k) => s + share[k] * m[n], 0));
  }));
  return { ...part, position };
}

/**
 * Col livré à l'application. Il bouge exactement comme le bord de l'encolure auquel il est cousu : sinon il s'en écarte dès qu'une épaule monte.
 * @param {{ position: Float32Array, simTris: Uint32Array, collar: { position: Float32Array, index: Uint32Array, lay: Float32Array } }} part
 * @param {Record<string, number>[]} weights partage entre les os de chaque point du vêtement
 */
export function collarPart({ position, simTris, collar }, weights) {
  const uv = Float32Array.from(Array.from({ length: collar.lay.length / 2 }, (_, i) => collarUV(collar.lay[2 * i] * COLLAR_LENGTH, collar.lay[2 * i + 1])).flat());
  const sewn = points(position), edge = neckline(simTris, position), rim = edge.map((i) => sewn[i]), held = edge.map((i) => weights[i]), bones = [...new Set(held.flatMap(Object.keys))];
  const follow = points(collar.position).map((p) => { const share = shares(p, rim); return Object.fromEntries(bones.map((bone) => [bone, held.reduce((s, w, k) => s + share[k] * (w[bone] ?? 0), 0)])); });
  return { position: collar.position, index: collar.index, uv, ...skin(follow) };
}
