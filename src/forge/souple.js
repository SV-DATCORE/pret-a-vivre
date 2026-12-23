// Prépare un bas souple cousu dans Blender, jupe ou pantalon : ses pièces rangées sur une feuille à sa mesure, sa liberté et ses poids.
import { onPattern } from '../body/proportions.js';
import { bodyWeights } from '../body/weights.js';
import { smoothstep } from '../core/sdf.js';
import { SOUPLES, WAIST_TOP } from '../garment/souples.js';
import { finished } from './garment.js';
import { points } from './mesh.js';

const GAP = 0.02; // entre deux pièces sur la feuille, en mètres
const BELT = 0.034; // hauteur de la ceinture, cousue au corps
const LEGS = ['thigh', 'shin', 'foot', 'toe'].flatMap((bone) => [`${bone}L`, `${bone}R`]);

/** Mesures à plat de chaque pièce : { rank, x, y, w, h }. */
function sizes({ pattern, piece }) {
  const boxes = new Map();
  piece.forEach((rank, i) => {
    const [x, y] = [pattern[2 * i], pattern[2 * i + 1]], b = boxes.get(rank) ?? { rank, x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    boxes.set(rank, { rank, x0: Math.min(b.x0, x), y0: Math.min(b.y0, y), x1: Math.max(b.x1, x), y1: Math.max(b.y1, y) });
  });
  return [...boxes.values()].map(({ rank, x0, y0, x1, y1 }) => ({ rank, x: x0, y: y0, w: x1 - x0 + GAP, h: y1 - y0 + GAP }));
}

/** Range les pièces par rangées, sur la plus petite feuille carrée possible. @returns {{ size: number, at: Map<number, number[]> }} coin de chaque pièce sur la feuille */
export function arranged(part) {
  const boxes = sizes(part).sort((a, b) => b.h - a.h);
  const inRows = (width) => {
    let x = GAP, y = GAP, row = 0;
    const at = new Map(boxes.map(({ rank, x: x0, y: y0, w, h }) => {
      if (x + w > width && x > GAP) { x = GAP; y += row; row = 0; }
      const spot = [x - x0, y - y0];
      x += w; row = Math.max(row, h);
      return [rank, spot];
    }));
    return { at, high: y + row };
  };
  const widest = Math.max(...boxes.map((b) => b.w)) + GAP, total = boxes.reduce((s, b) => s + b.w, GAP);
  let best = null;
  for (let width = widest; width <= total + 0.01; width += 0.02) {
    const { at, high } = inRows(width), size = Math.max(width, high);
    if (!best || size < best.size) best = { size, at };
  }
  return best;
}

/**
 * Poids d'un point qui pend du bassin et ne suit les jambes que pour une part. Entre elles, le tissu est tendu de l'une à l'autre : il passe de la gauche à la droite sur toute la largeur.
 * @param {Record<string, number>} w poids du corps à cet endroit @param {number} x écart au milieu @param {number} y hauteur @param {number} follow part des jambes, de 0 à 1
 */
export function hanging(w, x, y, follow) {
  const legs = LEGS.reduce((s, bone) => s + (w[bone] ?? 0), 0) * follow, left = smoothstep(-0.13, 0.13, x), shin = smoothstep(0.56, 0.44, y);
  const trunk = Object.fromEntries(Object.entries(w).filter(([bone]) => !LEGS.includes(bone))), rest = Object.values(trunk).reduce((s, v) => s + v, 0);
  const held = rest > 1e-6 ? Object.fromEntries(Object.entries(trunk).map(([bone, v]) => [bone, (v / rest) * (1 - legs)])) : { hips: 1 - legs };
  return { ...held, thighL: legs * left * (1 - shin), thighR: legs * (1 - left) * (1 - shin), shinL: legs * left * shin, shinR: legs * (1 - left) * shin };
}

/** Une jupe étroite suit les cuisses ; une jupe ample pend du bassin ; un pantalon plie avec chaque jambe. `follow` : part des jambes, de 0 à 1. */
function weightsOf(position, { follow, legs: split }) {
  if (split) return points(position).map((p) => bodyWeights.bottoms(onPattern(p)));
  return points(position).map((p) => {
    const [x, y, z] = onPattern(p), low = Math.max(y, 0.2);
    return hanging(bodyWeights.bottoms([x, low, z]), x, low, follow);
  });
}

/**
 * @param {string} kind bas du registre (src/garment/souples.js)
 * @param {{ jupes: Record<string, object>, pantalons: Record<string, object> }} sewn contenu de tools/couture/couture.bin, lu par `parseGeometry`
 */
export function forgeDraped(kind, sewn) {
  const part = sewn.jupes?.[kind] ?? sewn.pantalons?.[kind], sheet = SOUPLES[kind];
  if (!part || !sheet) throw new Error(`Bas inconnu : ${kind}`);
  const { size, at } = arranged(part), low = Math.min(...points(part.position).map((p) => p[1])), long = WAIST_TOP - BELT - low;
  return {
    ...finished(part, {
      uv: part.pattern.map((v, k) => (v + at.get(part.piece[k >> 1])[k % 2]) / size),
      // La ceinture est tenue ; plus bas, la liberté grandit avec la longueur qui pend.
      slack: Float32Array.from(points(part.position), ([, y]) => { const down = WAIST_TOP - BELT - y; return down <= 0 ? 0 : 0.002 + sheet.swing * smoothstep(0, 1.05, down / long); }),
      weights: weightsOf(part.position, sheet),
    }),
    sheet: Float32Array.of(size),
  };
}
