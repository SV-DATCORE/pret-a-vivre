// Prépare la robe cousue dans Blender (tools/couture/robe.py) : un corsage qui suit le buste comme une peau, une jupe tenue à la taille.
import { FIGURE } from '../body/figure.js';
import { onPattern } from '../body/proportions.js';
import { garmentWeights } from '../body/weights.js';
import { smoothstep } from '../core/sdf.js';
import { DRESS } from '../garment/atlas.js';
import { finished } from './garment.js';
import { points } from './mesh.js';

const SKIRT = 7; // rang de la jupe dans tools/couture/robe.py, après les sept panneaux du corsage
const SNUG = 0.0015, SWING = 0.17; // liberté du tissu, en mètres : corsage baleiné, puis ourlet de la jupe
const LINING = -0.0025; // la doublure du bustier passe entre le tissu et la peau
const ARMS = ['armL', 'foreL', 'handL', 'armR', 'foreR', 'handR'];

/** Distance sous la taille, en part de la longueur de jupe : 0 sur le corsage, 1 à l'ourlet. */
const downSkirt = (position) => points(position).map((p) => Math.min(1, Math.max(0, (DRESS.waist - p[1]) / DRESS.length)));

/** Poids d'une robe sans manches : ceux du corps, le bras en moins. */
function weightsOf(position) {
  const upper = garmentWeights(FIGURE);
  return points(position).map((p) => {
    const w = upper(onPattern(p)), arm = ARMS.reduce((s, bone) => s + (w[bone] ?? 0), 0), rest = Math.max(1 - arm, 1e-6);
    return Object.fromEntries(Object.entries(w).map(([bone, v]) => [bone, ARMS.includes(bone) ? 0 : v / rest]));
  });
}

/** Le bustier : baleiné du bord aux hanches, il suit le buste et le bassin comme une peau. @param {{ hauts: { bustier: object } }} sewn */
export function forgeBustier(sewn) {
  const part = sewn.hauts?.bustier;
  if (!part) throw new Error('Vêtement inconnu : bustier');
  return finished(part, { uv: part.pattern.map((v) => v / DRESS.size), slack: new Float32Array(part.position.length / 3).fill(SNUG), weights: weightsOf(part.position), fold: () => LINING });
}

/** @param {{ hauts: { robe: object } }} sewn contenu de tools/couture/couture.bin, lu par `parseGeometry` */
export function forgeDress(sewn) {
  const part = sewn.hauts?.robe;
  if (!part) throw new Error('Vêtement inconnu : robe');
  return finished(part, {
    uv: part.pattern.map((v) => v / DRESS.size),
    slack: Float32Array.from(downSkirt(part.position), (t) => SNUG + SWING * smoothstep(0, 1.1, t)),
    weights: weightsOf(part.position),
    fold: (i) => (part.piece[i] === SKIRT ? undefined : LINING),
  });
}
