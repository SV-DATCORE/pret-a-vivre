// Les jambes sous un tissu qu'on fige ou qu'on filme. À l'écran, la jambe s'affiche un peu en retrait et un genou qui frôle la jupe ne se voit pas ;
// un fichier 3D ou un rendu réaliste ne connaît pas ce retrait : le tissu est donc repoussé juste devant la peau.
import { Matrix3, Vector3 } from 'three';
import { armReach } from '../body/surface.js';
import { smoothstep } from '../core/sdf.js';
import { normalsOf } from './couches.js';

const LEG = [0.22, 0.98], CELL = 0.03, DEEP = 0.05; // hauteurs du corps au repos retenues, côté d'une case, et profondeur dont on ressort un point, en mètres
/** Jour laissé entre la peau et le tissu, puis entre deux tissus l'un sur l'autre, en mètres. */
export const SKIN_GAP = 0.005, OVER_GAP = 0.004;

/**
 * Amène une pièce du repos à la pose du mannequin.
 * @param {{ position: Float32Array, normal?: Float32Array, skinIndex: Uint8Array, skinWeight: Uint8Array }} part
 * @param {Matrix4[]} moves déplacement de chaque os depuis le repos
 */
export function inPose(part, moves) {
  const normal = part.normal ?? normalsOf(part.position, part.index);
  const position = new Float32Array(part.position.length), turned = new Float32Array(normal.length);
  const p = new Vector3(), n = new Vector3(), v = new Vector3(), w = new Vector3(), turns = moves.map((m) => new Matrix3().setFromMatrix4(m));
  for (let i = 0; i < position.length / 3; i++) {
    p.set(0, 0, 0); n.set(0, 0, 0);
    for (let k = 0; k < 4; k++) {
      const share = part.skinWeight[4 * i + k] / 255, bone = part.skinIndex[4 * i + k];
      if (!share) continue;
      p.addScaledVector(v.fromArray(part.position, 3 * i).applyMatrix4(moves[bone]), share);
      n.addScaledVector(w.fromArray(normal, 3 * i).applyMatrix3(turns[bone]), share);
    }
    p.toArray(position, 3 * i); n.normalize().toArray(turned, 3 * i);
  }
  return { ...part, position, normal: turned };
}

const kept = new WeakMap(); // points des jambes d'un maillage : ils ne changent jamais, seule leur place change
function legPoints(mesh) {
  if (!kept.has(mesh)) {
    const { rest, position } = mesh.geometry.attributes, P = (rest ?? position).array;
    kept.set(mesh, Array.from({ length: P.length / 3 }, (_, i) => i).filter((i) => P[3 * i + 1] > LEG[0] && P[3 * i + 1] < LEG[1] && armReach([P[3 * i], P[3 * i + 1]]) < 0));
  }
  return kept.get(mesh);
}

/** Jambes du mannequin dans sa pose, sur sa silhouette. @param {{ meshes: { figure: object } }} mannequin @param {import('three').Matrix4[]} moves déplacement de chaque os depuis le repos @returns {{ position: Float32Array, normal: Float32Array }} */
export function legsIn({ meshes: { figure } }, moves) {
  const { position, normal, skinIndex, skinWeight } = figure.geometry.attributes, picks = legPoints(figure), pick = (list, size, Kind) => Kind.from({ length: picks.length * size }, (_, k) => list[size * picks[Math.floor(k / size)] + (k % size)]);
  const part = inPose({ position: pick(position.array, 3, Float32Array), normal: pick(normal.array, 3, Float32Array), skinIndex: pick(skinIndex.array, 4, Uint8Array), skinWeight: pick(skinWeight.array, 4, Uint8Array) }, moves);
  return { position: part.position, normal: part.normal };
}

const cell = (x, y, z) => (Math.floor(x / CELL) + 512) * 1048576 + (Math.floor(y / CELL) + 512) * 1024 + Math.floor(z / CELL) + 512;
const grids = new WeakMap(); // une même pose sert à plusieurs tissus
function gridOf(legs) {
  if (!grids.has(legs)) {
    const grid = new Map();
    for (let i = 0; i < legs.position.length; i += 3) { const key = cell(legs.position[i], legs.position[i + 1], legs.position[i + 2]), list = grid.get(key); if (list) list.push(i); else grid.set(key, [i]); }
    grids.set(legs, grid);
  }
  return grids.get(legs);
}

/**
 * Ressort des jambes les points d'un tissu qui y sont entrés.
 * @param {Float32Array} points tissu dans la pose @param {{ position: Float32Array, normal: Float32Array }} legs voir `legsIn` @param {number} [gap] jour laissé devant la peau
 * @returns {Float32Array} nouvelle liste ; un point loin des jambes garde sa place
 */
export function clearOf(points, legs, gap = SKIN_GAP) {
  const { position: P, normal: N } = legs, grid = gridOf(legs), out = points.slice();
  for (let i = 0; i < points.length; i += 3) {
    const [x, y, z] = [points[i], points[i + 1], points[i + 2]]; let best = -1, least = (CELL + DEEP) ** 2;
    for (let a = -2; a <= 2; a++) for (let b = -1; b <= 1; b++) for (let c = -2; c <= 2; c++) {
      const list = grid.get(cell(x + a * CELL, y + b * CELL, z + c * CELL)); if (!list) continue;
      for (const j of list) { const d = (P[j] - x) ** 2 + (P[j + 1] - y) ** 2 + (P[j + 2] - z) ** 2; if (d < least) { least = d; best = j; } }
    }
    if (best < 0) continue;
    const out1 = (x - P[best]) * N[best] + (y - P[best + 1]) * N[best + 1] + (z - P[best + 2]) * N[best + 2], push = gap - out1;
    if (push > 0 && push < gap + DEEP) for (let k = 0; k < 3; k++) out[i + k] += N[best + k] * push;
  }
  return out;
}

const ROW = 0.02, DIRECTIONS = 72, TURN = 2 * Math.PI, HIPS = [0.92, 0.98]; // hauteur d'une rangée, directions autour du bassin, et hauteurs entre lesquelles la jupe redevient celle du bassin
const COS = Float64Array.from({ length: DIRECTIONS }, (_, k) => Math.cos((TURN * k) / DIRECTIONS)), SIN = Float64Array.from({ length: DIRECTIONS }, (_, k) => Math.sin((TURN * k) / DIRECTIONS));
const tents = new WeakMap();
/** Contour tendu autour des deux jambes, rangée par rangée : la place qu'une jupe tendue d'un genou à l'autre prendrait. */
function tentOf(legs) {
  if (tents.has(legs)) return tents.get(legs);
  const { position: P } = legs; let low = Infinity, high = -Infinity;
  for (let i = 1; i < P.length; i += 3) { low = Math.min(low, P[i]); high = Math.max(high, P[i]); }
  const rows = Math.ceil((high - low) / ROW) + 1, reach = new Float64Array(rows * DIRECTIONS).fill(-1), middle = [0, 0, 0];
  for (let i = 0; i < P.length; i += 3) if (P[i + 1] > high - 0.05) { middle[0] += P[i]; middle[1] += P[i + 2]; middle[2]++; }
  const x = middle[0] / middle[2], z = middle[1] / middle[2];
  for (let i = 0; i < P.length; i += 3) {
    const at = Math.round((P[i + 1] - low) / ROW), a = P[i] - x, c = P[i + 2] - z;
    for (let row = Math.max(0, at - 1); row <= Math.min(rows - 1, at + 1); row++) for (let k = 0; k < DIRECTIONS; k++) { const far = a * COS[k] + c * SIN[k], o = row * DIRECTIONS + k; if (far > reach[o]) reach[o] = far; }
  }
  const around = reach.map((v, o) => { const row = o - (o % DIRECTIONS), k = o % DIRECTIONS; let least = v; for (let d = 1; d < DIRECTIONS / 4; d++) least = Math.min(least, reach[row + ((k + d) % DIRECTIONS)] / COS[d], reach[row + ((k - d + DIRECTIONS) % DIRECTIONS)] / COS[d]); return least; });
  const tent = { x, z, low, high, rows, around }; tents.set(legs, tent);
  return tent;
}

/**
 * Passe devant les jambes une jupe qu'elles ont devancée : un genou levé plus vite que le tissu laisse l'ourlet derrière lui.
 * @param {Float32Array} points jupe ou robe dans la pose @param {object} legs voir `legsIn` @param {number} [gap] @returns {Float32Array}
 */
export function drapedOver(points, legs, gap = SKIN_GAP) {
  const { x, z, low, high, rows, around } = tentOf(legs), out = points.slice(), top = high - (LEG[1] - HIPS[0]);
  for (let i = 0; i < points.length; i += 3) {
    const at = (points[i + 1] - low) / ROW; if (at < 0 || at >= rows - 1) continue;
    const a = points[i] - x, c = points[i + 2] - z, far = Math.hypot(a, c) || 1e-6, turn = ((Math.atan2(c, a) / TURN) * DIRECTIONS + DIRECTIONS) % DIRECTIONS, k = Math.floor(turn) % DIRECTIONS, u = turn % 1, v = at % 1, row = Math.floor(at) * DIRECTIONS;
    const on = (r) => around[r + k] * (1 - u) + around[r + ((k + 1) % DIRECTIONS)] * u, short = (on(row) * (1 - v) + on(row + DIRECTIONS) * v + gap - far) * (1 - smoothstep(top, top + HIPS[1] - HIPS[0], points[i + 1]));
    if (short > 0) { out[i] += (a / far) * short; out[i + 2] += (c / far) * short; }
  }
  return out;
}
/** Sort des jambes les points d'une pièce ou de sa garniture. @param {boolean} swings la pièce entoure les deux jambes */
export const outOfLegs = (points, legs, gap, swings) => clearOf(swings ? drapedOver(points, legs, gap) : points, legs, gap);

/** De combien un tissu entre au plus dans les jambes, en mètres. @param {Float32Array} points @param {object} legs voir `legsIn` */
export function depthIn(points, legs) {
  const out = clearOf(points, legs, 0); let most = 0;
  for (let i = 0; i < points.length; i += 3) most = Math.max(most, Math.hypot(out[i] - points[i], out[i + 1] - points[i + 1], out[i + 2] - points[i + 2]));
  return most;
}

/**
 * Une pièce de tissu telle que la simulation la tient, sortie des jambes. L'endroit et l'envers bougent ensemble : le tissu garde son épaisseur.
 * @param {{ mesh: object, cloth: { pos: Float32Array }, geo: { simIndex: ArrayLike<number> }, swings?: boolean }} garment @param {object} legs voir `legsIn` @param {number} [gap]
 * @returns {{ surface: Float32Array, points: Float32Array }}
 */
export function clearedCloth({ mesh, cloth: { pos }, geo: { simIndex }, swings = false }, legs, gap) {
  const points = outOfLegs(pos, legs, gap, swings), surface = mesh.geometry.attributes.position.array.slice();
  for (let i = 0; i < simIndex.length; i++) for (let k = 0; k < 3; k++) surface[3 * i + k] += points[3 * simIndex[i] + k] - pos[3 * simIndex[i] + k];
  return { surface, points };
}
