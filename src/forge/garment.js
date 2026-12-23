// Prépare un vêtement cousu dans Blender (tools/couture) : place sur la feuille de patron, liberté du tissu, ourlets et poids.
import { FIGURE } from '../body/figure.js';
import { onPattern } from '../body/proportions.js';
import { garmentWeights } from '../body/weights.js';
import { smoothstep } from '../core/sdf.js';
import { REGION, sleeveUV, torsoUV } from '../garment/atlas.js';
import { collarPart, mounted } from './col.js';
import { boundaryLoops, normalsOf, points, skin } from './mesh.js';

const HEM = -0.0045; // la bande repliée de l'ourlet passe à l'intérieur : elle donne son épaisseur au tissu
const PULL = 0.075; // autour de l'emmanchure, le buste et la manche se partagent le mouvement du bras sur cette distance
// Place d'un point de chaque pièce sur la feuille, dans l'ordre de tools/couture/haut.py : devant, dos, manche gauche, manche droite.
const SHEET = [
  (u, y) => torsoUV(REGION.front, u, y), (u, y) => torsoUV(REGION.back, u, y),
  (u, t) => sleeveUV(REGION.sleeveL, t, u), (u, t) => sleeveUV(REGION.sleeveR, t, -u),
];
const isSleeve = (piece) => piece === 2 || piece === 3; // une jupe peut suivre
const laid = ({ pattern, piece }) => Float32Array.from(Array.from(piece, (p, i) => SHEET[p](pattern[2 * i], pattern[2 * i + 1])).flat());

/** Bandes repliées le long des bords libres, sauf à l'encolure si un col la couvre (`collared`). Rend les points à ajouter (copie d'un point du patron, plus loin vers l'intérieur) et leurs triangles. */
export function hemBands(simTris, simIndex, index, position, collared = true) {
  const twin = new Map(), near = new Map(), copies = [], tris = [], at = (i) => position.subarray(3 * i, 3 * i + 3);
  const link = (a, b) => { if (!near.has(a)) near.set(a, new Set()); near.get(a).add(b); };
  // Chaque arête libre garde la pièce du patron à laquelle elle appartient.
  for (let t = 0; t < simTris.length; t += 3) for (let k = 0; k < 3; k++) {
    const [a, b] = [simTris[t + k], simTris[t + ((k + 1) % 3)]];
    twin.set(`${a}_${b}`, [index[t + k], index[t + ((k + 1) % 3)], index[t + ((k + 2) % 3)]]);
    link(a, b); link(b, a);
  }
  const loops = boundaryLoops(simTris), height = (loop) => loop.reduce((s, i) => s + at(i)[1], 0) / loop.length;
  const neck = loops.reduce((high, loop) => (height(loop) > height(high) ? loop : high));
  for (const loop of loops) {
    if (collared && loop === neck) continue;
    const edge = new Set(loop), far = (i, j) => Math.hypot(...[0, 1, 2].map((k) => at(i)[k] - at(j)[k]));
    const inward = new Map(loop.map((i) => [i, [...near.get(i)].filter((j) => !edge.has(j)).sort((a, b) => far(i, a) - far(i, b))[0] ?? i]));
    loop.forEach((a, n) => {
      const b = loop[(n + 1) % loop.length], [A, B, third] = twin.get(`${a}_${b}`);
      // Un point intérieur peut être de l'autre côté d'une couture : on prend alors celui du triangle.
      const inner = [a, b].map((s) => copies.push({ sim: inward.get(s), like: third }) - 1 + simIndex.length);
      tris.push(B, A, inner[0], B, inner[0], inner[1]);
    });
  }
  return { copies, tris };
}

// Distance de chaque point à l'emmanchure, et part de manche : 1 sur la manche, 0 sur le buste.
function armholes({ simIndex, simTris, piece, position, membre: limb = Array.from(piece, (p) => Number(isSleeve(p))) }) {
  const count = position.length / 3, seen = new Uint8Array(count);
  simIndex.forEach((s, i) => { seen[s] |= limb[i] ? 2 : 1; });
  // Une manche raglan monte sur l'épaule : la limite du bras y passe entre deux points, sans couture.
  const across = new Set();
  for (let t = 0; t < simTris.length; t += 3) {
    const face = simTris.subarray(t, t + 3), kinds = face.reduce((all, i) => all | (1 << seen[i]), 0);
    if (kinds & 2 && kinds & 4) face.forEach((i) => { if (seen[i] !== 3) across.add(i); });
  }
  const seam = points(position).filter((_, i) => seen[i] === 3 || across.has(i));
  return points(position).map((p, i) => ({ sleeve: seen[i] === 2, away: seen[i] === 3 ? 0 : Math.min(...seam.filter((q) => q[0] * p[0] > 0).map((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]))) }));
}

/** Poids d'un haut : ceux du corps, mais la manche suit le bras et le buste ne le suit qu'au bord de l'emmanchure. */
export function wornWeights(sewn) {
  const upper = garmentWeights(FIGURE), holes = armholes(sewn);
  return points(sewn.position).map((p, i) => {
    const w = upper(onPattern(p)), { sleeve, away } = holes[i], side = p[0] >= 0 ? 'L' : 'R', chain = [`arm${side}`, `fore${side}`, `hand${side}`];
    const arm = chain.reduce((s, bone) => s + w[bone], 0), near = 1 - smoothstep(0, PULL, away);
    const goal = sleeve ? 1 - (1 - arm) * near : arm * near;
    // La manche au-delà de l'emmanchure ne garde rien du buste ; le buste ne garde rien du bras.
    const alone = arm < 1e-6 ? { [chain[0]]: goal } : Object.fromEntries(chain.map((bone) => [bone, (w[bone] / arm) * goal]));
    const rest = 1 - arm;
    return Object.fromEntries(Object.entries(w).map(([bone, v]) => [bone, chain.includes(bone) ? alone[bone] ?? 0 : rest > 1e-6 ? (v / rest) * (1 - goal) : 0]));
  });
}

// Liberté d'une manche à son ourlet, en mètres, et part qui en reste près d'un poignet serré.
const SLEEVES = { maillot: { free: .042 }, blouse: { free: .085 }, chemisier: { free: .036, cuff: .3 }, chemise: { free: .025, cuff: .25 } }, SLEEVE = { free: .025 };
// Liberté du tissu : nulle aux épaules, maximale à l'ourlet, courte aux poignets serrés.
function slackOf({ simIndex, piece, pattern, position }, kind) {
  const { free: most, cuff = 1 } = SLEEVES[kind] ?? SLEEVE;
  const end = piece.reduce((far, p, i) => (isSleeve(p) ? Math.max(far, pattern[2 * i + 1]) : far), 0);
  const slack = new Float32Array(position.length / 3).fill(1);
  simIndex.forEach((s, i) => {
    const h = pattern[2 * i + 1];
    const free = isSleeve(piece[i]) ? smoothstep(0, end, h) * most * (h > end - 0.09 ? cuff : 1) : smoothstep(1.42, 0.84, h) * 0.081;
    slack[s] = Math.min(slack[s], 0.0015 + free);
  });
  return slack;
}

/**
 * Pièce livrée à l'application, avec ses ourlets repliés.
 * @param {object} part vêtement de tools/couture/couture.bin
 * @param {{ uv: Float32Array, slack: Float32Array, weights: Record<string, number>[], fold?: (i: number) => number|undefined, collar?: object, collarLine?: Float32Array }} dressing
 *   `uv` : place de chaque point sur la feuille ; `fold` : profondeur de l'ourlet au point `i` du patron, HEM sinon
 */
export function finished(part, { uv, slack, weights, fold = () => undefined, collar, collarLine }) {
  const { position, simTris, simIndex, index, buttons } = part, { copies, tris } = hemBands(simTris, simIndex, index, position, Boolean(collar));
  // Le point intérieur d'un ourlet reprend la place sur le patron du point du tissu qu'il double, dans la même pièce.
  const own = new Map(Array.from(simIndex, (s, i) => [`${s}_${part.piece[i]}`, i]));
  const like = copies.map(({ sim, like: i }) => own.get(`${sim}_${part.piece[i]}`) ?? i);
  return {
    position, normal: normalsOf(position, simTris), simTris, slack, ...skin(weights),
    simIndex: Uint32Array.from([...simIndex, ...like.map((i) => simIndex[i])]),
    offset: Float32Array.from([...simIndex.map(() => 0), ...like.map((i) => fold(i) ?? HEM)]),
    uv: Float32Array.from([...uv, ...like.flatMap((i) => [uv[2 * i], uv[2 * i + 1]])]),
    index: Uint32Array.from([...index, ...tris]), drapes: part.drapes,
    ...(collar && { collar, collarLine }), ...(buttons && { buttons }),
  };
}

/**
 * @param {string} kind modèle du registre
 * @param {{ hauts: Record<string, object> }} sewn contenu de tools/couture/couture.bin, lu par `parseGeometry`
 */
export function forgeGarment(kind, sewn) {
  const cut = sewn.hauts?.[kind];
  if (!cut) throw new Error(`Vêtement inconnu : ${kind}`);
  const part = mounted(cut), weights = wornWeights(part);
  return finished(part, { uv: laid(part), slack: slackOf(part, kind), weights, collar: collarPart(part, weights), collarLine: laid(part.border) });
}
