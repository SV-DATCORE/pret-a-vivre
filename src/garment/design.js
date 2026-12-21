import { MODELS } from './models.js';
// Traduit l'état (identifiants de fils, emplacements) en couleurs et en positions réelles.
import { hexOf } from '../config.js';
import { contrast } from '../core/color.js';
import { clamp } from '../core/sdf.js';
import { ATLAS, COLLAR_LENGTH, collarUV, REGION, SPLIT, sleeveUV, torsoUV } from './atlas.js';

const COLLAR_TIP = COLLAR_LENGTH / 2 - 0.028; // milieu de la pointe du col
// Emplacements proposés d'un clic ; `shot` est le cadrage qui les montre.
export const ZONES = {
  coeur: { label: 'Cœur', at: torsoUV(REGION.front, 0.082, 1.315), width: 0.092, shot: 'coeur' },
  torse: { label: 'Torse', at: torsoUV(REGION.front, 0, 1.2), width: 0.235, shot: 'torse' },
  dos: { label: 'Dos', at: torsoUV(REGION.back, 0, 1.22), width: 0.27, shot: 'dos' },
  manche: { label: 'Manche gauche', at: sleeveUV(REGION.sleeveL, 0.1, 0), width: 0.07, shot: 'manche' },
  manche2: { label: 'Manche droite', at: sleeveUV(REGION.sleeveR, 0.1, 0), width: 0.07, shot: 'manche2' },
  col: { label: 'Col gauche', at: collarUV(-COLLAR_TIP, 0.05), width: 0.03, shot: 'col' },
  col2: { label: 'Col droit', at: collarUV(COLLAR_TIP, 0.05), width: 0.03, shot: 'col2' },
};
export const MAX_LOGOS = 6;
// Tailles possibles (en mètres), largeur de départ, nom et cadrage de chaque pièce du vêtement.
const PIECES = {
  [REGION.front]: { label: 'Devant', min: 0.03, max: 0.36, width: 0.1, shot: 'torse', center: torsoUV(REGION.front, 0, 1.2)[0] },
  [REGION.back]: { label: 'Dos', min: 0.03, max: 0.36, width: 0.12, shot: 'dos', center: torsoUV(REGION.back, 0, 1.2)[0] },
  [REGION.sleeveL]: { label: 'Manche gauche', min: 0.025, max: 0.14, width: 0.07, shot: 'manche', center: sleeveUV(REGION.sleeveL, 0, 0)[0] },
  [REGION.sleeveR]: { label: 'Manche droite', min: 0.025, max: 0.14, width: 0.07, shot: 'manche2', center: sleeveUV(REGION.sleeveR, 0, 0)[0] },
  [REGION.collar]: { label: 'Col', min: 0.015, max: 0.06, width: 0.03, shot: 'col', center: null },
};

/** Pièce du patron sous un point. @param {number[]} uv @returns {number} */
export function regionAt([u, v]) {
  if (v > 1) return REGION.collar;
  const left = u < 0.5;
  if (v < SPLIT) return left ? REGION.sleeveL : REGION.sleeveR;
  return left ? REGION.front : REGION.back;
}
export const pieceAt = (at) => PIECES[regionAt(at)];
export const fitWidth = (at, width) => { const { min, max } = pieceAt(at); return clamp(width, min, max); };
/** Ramène un angle entre -180 et 180 degrés. @param {number} a @returns {number} */
export const wrapAngle = (a) => ((((a + 180) % 360) + 360) % 360) - 180;

const readable = (bg, options) => options.reduce((best, hex) => (contrast(hex, bg) > contrast(best, bg) ? hex : best));

export function resolveDesign(design) {
  const [corps, second, manches, bas] = [design.corps, design.second, design.manches, design.bas].map(hexOf);
  // Le flocage reprend la seconde couleur si elle se lit bien, sinon la craie ou l'encre.
  const encre = contrast(second, corps) > 2.4 && design.motif !== 'moitie' ? second : readable(corps, [hexOf('craie'), hexOf('encre')]);
  return { ...design, corps, second, manches, bas, encre };
}

// Le maillot n'a pas de col où broder : ses logos de col attendent le retour de la chemise.
export const offered = (id, type) => Boolean(ZONES[id]) && (MODELS[type]?.collar || regionAt(ZONES[id].at) !== REGION.collar);
const fits = (id, type, placements) => { const at = placements[id]?.at ?? ZONES[id]?.at; return Boolean(at) && (MODELS[type]?.collar || regionAt(at) !== REGION.collar); };

/** Tous les logos posés, dans l'ordre : `{ id, label, at, width, angle, on }`. */
export function resolvePlacements(design, placements = {}) {
  const lettering = design.type === 'maillot' && (design.numero || design.nom);
  return design.zones.filter((id) => fits(id, design.type, placements)).map((id) => {
    const custom = placements[id] ?? {};
    // Avec un nom et un numéro, le logo du dos se range sous la nuque, en petit.
    const base = id === 'dos' && lettering ? { ...ZONES.dos, at: torsoUV(REGION.back, 0, 1.402), width: 0.062 } : ZONES[id];
    let at = custom.at ?? base.at;
    const width = fitWidth(at, custom.width ?? base?.width ?? pieceAt(at).width), angle = custom.angle ?? 0;
    if (design.port === 'rentre' && [REGION.front, REGION.back].includes(regionAt(at))) {
      const a = angle * Math.PI / 180, margin = width * (Math.abs(Math.cos(a)) + Math.abs(Math.sin(a))) / 2;
      at = [at[0], Math.max(at[1], torsoUV(REGION.front, 0, 1.01 + margin)[1])];
    }
    return { id, at, width, angle, on: 1 };
  });
}

/** Point du tissu vu dans le repère du logo, en parts de sa largeur (0 au centre). */
export function toLocal([u, v], { at, width, angle }) {
  const x = ((u - at[0]) * ATLAS) / width, y = ((v - at[1]) * ATLAS) / width, a = (angle * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return [x * c - y * s, x * s + y * c];
}
/** L'inverse : un point du logo ramené sur le patron. */
export function fromLocal([x, y], { at, width, angle }) {
  const a = (angle * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), k = width / ATLAS;
  return [at[0] + (x * c + y * s) * k, at[1] + (y * c - x * s) * k];
}
