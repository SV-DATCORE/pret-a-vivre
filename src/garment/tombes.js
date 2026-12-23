// La main d'une étoffe : comment elle tombe. Les jupes, les pantalons larges et la robe ont été resimulés dans Blender pour une main fluide et une main raide.
// Les pièces ajustées n'ont pas de place pour tomber autrement : leurs plis se creusent ou s'arrondissent.
import { smoothstep } from '../core/sdf.js';
import { normalsOf } from './couches.js';
import { ETOFFES, isEtoffe } from './etoffes.js';
import { isDrapedType, isMoulded, WAIST } from './models.js';
import { isVesteType } from './vestes.js';

const drops = new Map();
/** Inscrit les tombés d'une pièce, lus dans src/assets/tombes. @param {string} name @param {Record<string, Record<string, Int16Array>>} hands écarts avec la pièce de base, par main puis par « coupe-port » */
export const enrollDrops = (name, hands) => { drops.set(name, hands); };
/** Nom d'une pièce parmi les fichiers de tombés. @param {string} type */
export const dropName = (type) => (isDrapedType(type) ? type.slice(4) : type);
/** @param {{ tissu?: string }} design @returns {'fluide'|'raide'|null} */
export const handOf = ({ tissu }) => (isEtoffe(tissu) ? ETOFFES[tissu].hand : null);
/** Tombés simulés de cette pièce dans la main de son étoffe, `null` s'il n'y en a pas. */
export const dropsOf = (design) => { const hand = handOf(design); return (hand && drops.get(dropName(design.type))?.[hand]) ?? null; };

const PASSES = 14; // le lissage efface les plis d'une dizaine de centimètres et garde la ligne de la pièce
// Part du pli gardée ou creusée, et jusqu'où le tissu peut aller vers le dehors et vers le corps, en mètres.
const FOLDS = { raide: { share: -.55, out: .014, into: .0012 }, fluide: { share: .32, out: .006, into: .0008 } };
const NECK = [1.36, 1.41], BELT = [.012, .07]; // un col et une ceinture sont cousus là : le tissu y garde sa place

const rings = new WeakMap();
function ringOf(tris, n) {
  if (!rings.has(tris)) {
    const near = Array.from({ length: n }, () => new Set());
    for (let t = 0; t < tris.length; t += 3) for (let k = 0; k < 3; k++) { const a = tris[t + k], b = tris[t + ((k + 1) % 3)]; near[a].add(b); near[b].add(a); }
    rings.set(tris, near.map((set) => Uint32Array.from(set)));
  }
  return rings.get(tris);
}
function smoothed(position, near) {
  let from = Float32Array.from(position);
  for (let pass = 0; pass < PASSES; pass++) {
    const to = new Float32Array(from.length);
    for (let i = 0; i < near.length; i++) {
      const list = near[i], w = 1 / (list.length || 1);
      for (let k = 0; k < 3; k++) { let s = 0; for (let j = 0; j < list.length; j++) s += from[3 * list[j] + k]; to[3 * i + k] = list.length ? s * w : from[3 * i + k]; }
    }
    from = to;
  }
  return from;
}

/** Part de liberté d'un point, de 0 (cousu, tenu) à 1. */
function freedom(type, { port }) {
  if (isDrapedType(type)) return (y) => smoothstep(BELT[0], BELT[1], WAIST - y);
  if (isMoulded(type)) return () => 0;
  const high = isVesteType(type) ? () => 1 : (y) => 1 - smoothstep(...NECK, y);
  return port === 'rentre' ? (y) => high(y) * smoothstep(...BELT, y - WAIST) : high;
}

/**
 * Plis d'une pièce ajustée dans la main de son étoffe. Le tissu ne va que vers le dehors, ou presque : le corps ne peut pas percer.
 * @param {Float32Array} position @param {Uint32Array} tris @param {{ type: string, tissu?: string, port?: string }} design @returns {Float32Array}
 */
export function handled(position, tris, design) {
  const fold = FOLDS[handOf(design)];
  if (!fold) return position;
  const n = position.length / 3, flat = smoothed(position, ringOf(tris, n)), normal = normalsOf(position, tris), free = freedom(design.type, design), out = Float32Array.from(position);
  for (let i = 0; i < n; i++) {
    let rise = 0;
    for (let k = 0; k < 3; k++) rise += (position[3 * i + k] - flat[3 * i + k]) * normal[3 * i + k];
    const move = Math.min(fold.out, Math.max(-fold.into, rise * fold.share)) * free(position[3 * i + 1]);
    for (let k = 0; k < 3; k++) out[3 * i + k] += normal[3 * i + k] * move;
  }
  return out;
}
