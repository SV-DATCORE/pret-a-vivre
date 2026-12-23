// Prépare le mannequin sculpté dans Blender et y ajuste les bas et les chaussures cousus.
import { FIGURE } from '../body/figure.js';
import { onPattern } from '../body/proportions.js';
import { placesOf } from '../body/cuir.js';
import { SHOE_SCALE } from '../body/souliers.js';
import { bodyWeights, figureWeights } from '../body/weights.js';
import { hemBands } from './garment.js';
import { boundaryLoops, normalsOf, points, skin } from './mesh.js';

// Une pièce déjà à taille réelle : ses poids se lisent sur le patron.
const worn = ({ position, normal, index }, weights) => ({ position, normal, index, ...skin(points(position).map((p) => weights(onPattern(p)))) });

/**
 * @param {{ figure: object, hands: object }} sculpted corps et mains de tools/mannequin/mannequin.bin, lus par `parseGeometry`
 */
export function forgeBody(sculpted) {
  return { figure: worn(sculpted.figure, figureWeights(FIGURE)), hands: worn(sculpted.hands, bodyWeights.arm) };
}

/** Chaussure gauche montée dans Blender, avec le pied (`foot`) quand elle le laisse voir. @param {'derby'|'tennis'|'escarpin'} name @param {{ souliers: Record<string, object> }} sewn */
export function forgeShoes(name, sewn) {
  const source = sewn.souliers?.[name];
  if (!source) throw new Error(`Chaussures inconnues : ${name}`);
  const ready = (part, weights = bodyWeights.foot) => ({ ...part, ...skin(points(placesOf(part, SHOE_SCALE)).map((p) => weights(onPattern(p)))) });
  return { upper: ready(source.dessus), trim: ready(source.garniture), sole: ready(source.semelle), ...(source.pied && { foot: ready(source.pied, bodyWeights.bareFoot) }) };
}

/** Ceinture montée dans Blender : elle ne se déforme pas. @param {{ ceinture: Record<string, object> }} sewn */
export function forgeBelt(sewn) {
  if (!sewn.ceinture?.ville) throw new Error('Ceinture absente de couture.bin');
  return sewn.ceinture.ville;
}

const HEM = 0.003; // épaisseur de l'ourlet et de la ceinture
const FAR = 0.06; // au-delà, plus aucun détail de couture ne dépend de la distance

/** Pour chaque point du patron : distance à la couture la plus proche, distance à l'ourlet, face (0 devant, 1 dos). */
function traced({ position, simTris, simIndex, pattern, piece }) {
  const uses = new Uint8Array(position.length / 3), loops = boundaryLoops(simTris), height = (loop) => loop.reduce((s, i) => s + position[3 * i + 1], 0) / loop.length;
  simIndex.forEach((s) => { uses[s] += 1; });
  const waist = loops.reduce((high, loop) => (height(loop) > height(high) ? loop : high)), hem = new Set(loops.filter((loop) => loop !== waist).flat());
  const edges = [0, 1, 2, 3].map(() => ({ sewn: [], low: [] }));
  simIndex.forEach((s, i) => { if (uses[s] > 1) edges[piece[i]].sewn.push(i); if (hem.has(s)) edges[piece[i]].low.push(i); });
  const away = (i, list) => list.reduce((near, j) => Math.min(near, Math.hypot(pattern[2 * i] - pattern[2 * j], pattern[2 * i + 1] - pattern[2 * j + 1])), FAR);
  return Float32Array.from(Array.from(simIndex, (_, i) => [away(i, edges[piece[i]].sewn), away(i, edges[piece[i]].low), piece[i] < 2 ? 0 : 1]).flat());
}

/**
 * Bas cousu dans Blender. `uv` : la place de chaque point sur son patron, en mètres, pour y poser l'armure du tissu.
 * @param {'shorts'|'trousers'} name
 * @param {{ bas: Record<string, object> }} sewn contenu de tools/couture/couture.bin, lu par `parseGeometry`
 */
export function forgeBottoms(name, sewn) {
  const source = sewn.bas?.[name];
  if (!source) throw new Error(`Bas inconnu : ${name}`);
  const { simTris, simIndex, index, pattern } = source, soft = normalsOf(source.position, simTris);
  const { copies, tris } = hemBands(simTris, simIndex, index, source.position), from = [...simIndex, ...copies.map(({ sim }) => sim)];
  const position = Float32Array.from(from.flatMap((s, i) => [0, 1, 2].map((k) => source.position[3 * s + k] - (i < simIndex.length ? 0 : HEM) * soft[3 * s + k])));
  const normal = Float32Array.from(from.flatMap((s, i) => [0, 1, 2].map((k) => (i < simIndex.length ? 1 : -1) * soft[3 * s + k])));
  const flat = traced(source), trace = Float32Array.from([...flat, ...copies.flatMap(({ like }) => [...flat.subarray(3 * like, 3 * like + 3)])]);
  const uv = Float32Array.from([...pattern, ...copies.flatMap(({ like }) => [pattern[2 * like], pattern[2 * like + 1]])]);
  return { position, normal, index: Uint32Array.from([...index, ...tris]), uv, trace, ...skin(points(position).map((p) => bodyWeights.bottoms(onPattern(p)))) };
}
