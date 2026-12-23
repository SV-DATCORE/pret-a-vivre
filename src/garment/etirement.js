// Étirement du tissu sur une silhouette : un logo garde sa taille et sa forme, même quand la pièce qui le porte s'élargit.
import { regionAt } from './design.js';

const FLAT = 1e-12;
/** Longueurs, sur le vêtement, d'un pas du patron dans sa largeur et dans sa hauteur, pour un triangle. */
function steps({ uv, simIndex }, position, [a, b, c]) {
  const bu = uv[2 * b] - uv[2 * a], bv = uv[2 * b + 1] - uv[2 * a + 1], cu = uv[2 * c] - uv[2 * a], cv = uv[2 * c + 1] - uv[2 * a + 1], det = bu * cv - cu * bv;
  if (Math.abs(det) < FLAT) return null;
  const at = (i, k) => position[3 * (simIndex ? simIndex[i] : i) + k], across = [], along = [];
  for (let k = 0; k < 3; k++) { const e = at(b, k) - at(a, k), f = at(c, k) - at(a, k); across.push((e * cv - f * bv) / det); along.push((f * bu - e * cu) / det); }
  return { area: Math.abs(det), across: Math.hypot(...across), along: Math.hypot(...along) };
}

/**
 * De combien le tissu s'est étiré sous un logo, dans la largeur et dans la hauteur du patron. 1 : pas du tout.
 * @param {{ uv: Float32Array, index: Uint32Array, simIndex?: Uint32Array, simTris?: Uint32Array }} part pièce cousue
 * @param {ArrayLike<number>|null} sewn places sur le corps de base ; `null` : le patron à plat lui-même, pour une pièce retaillée après coup
 * @param {ArrayLike<number>} worn places sur la silhouette portée
 * @param {{ at: number[], width: number }} spot
 * @param {{ size: number }} layout feuille de patron
 * @returns {[number, number]}
 */
export function stretchAt(part, sewn, worn, { at, width }, layout) {
  if (sewn === worn) return [1, 1];
  const { uv, index, simTris = index } = part, piece = regionAt(at, layout), reach = width / layout.size / 2, sum = [0, 0, 0, 0];
  let closest = null, far = Infinity;
  const add = (tri) => {
    const after = steps(part, worn, tri), before = sewn ? steps(part, sewn, tri) : after && { area: after.area, across: layout.size, along: layout.size };
    if (before && after) [before.across, before.along, after.across, after.along].forEach((v, i) => { sum[i] += v * before.area; });
  };
  for (let t = 0; t < simTris.length; t += 3) {
    const tri = [index[t], index[t + 1], index[t + 2]], u = (uv[2 * tri[0]] + uv[2 * tri[1]] + uv[2 * tri[2]]) / 3 - at[0], v = (uv[2 * tri[0] + 1] + uv[2 * tri[1] + 1] + uv[2 * tri[2] + 1]) / 3 - at[1], away = Math.max(Math.abs(u), Math.abs(v));
    if (away > reach && away >= far) continue;
    if (regionAt([u + at[0], v + at[1]], layout) !== piece) continue;
    if (away < far) { far = away; closest = tri; }
    if (away <= reach) add(tri);
  }
  if (!sum[0] && closest) add(closest);
  return sum[0] && sum[1] ? [sum[2] / sum[0], sum[3] / sum[1]] : [1, 1];
}
