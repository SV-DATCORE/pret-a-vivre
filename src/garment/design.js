// Traduit l'état (identifiants de fils, emplacements) en couleurs et en positions réelles.
import { hexOf } from '../config.js';
import { contrast } from '../core/color.js';
import { clamp } from '../core/sdf.js';
import { ATLAS, bodiceUV, COLLAR_LENGTH, collarUV, HAUT, REGION, ROBE, sleeveUV, torsoUV } from './atlas.js';
import { couponOf } from './coupon.js';
import { bottomsOf, layoutOf, MODELS } from './models.js';
import { isDraped } from './souples.js';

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
// Les mêmes emplacements sur le bustier d'une robe, plus petits : chacun tient dans un seul panneau, sans passer sur une couture ni sur la fermeture du dos.
const DRESS_ZONES = {
  coeur: { ...ZONES.coeur, at: bodiceUV(REGION.front, 0.135, 1.3), width: 0.045 },
  torse: { ...ZONES.torse, at: bodiceUV(REGION.front, 0, 1.285), width: 0.08 },
  dos: { ...ZONES.dos, at: bodiceUV(REGION.back, 0.034, 1.29), width: 0.045 },
};
export const MAX_LOGOS = 6;
// Tailles possibles d'un logo (en mètres), largeur de départ et cadrage pour chaque pièce du vêtement.
const ANY_PIECE = { min: 0.03, max: 0.36, width: 0.1, shot: 'tenue', center: null };
const PIECES = {
  [REGION.front]: { min: 0.03, max: 0.36, width: 0.1, shot: 'torse', center: torsoUV(REGION.front, 0, 1.2)[0] },
  [REGION.back]: { min: 0.03, max: 0.36, width: 0.12, shot: 'dos', center: torsoUV(REGION.back, 0, 1.2)[0] },
  [REGION.sleeveL]: { min: 0.025, max: 0.14, width: 0.07, shot: 'manche', center: sleeveUV(REGION.sleeveL, 0, 0)[0] },
  [REGION.sleeveR]: { min: 0.025, max: 0.14, width: 0.07, shot: 'manche2', center: sleeveUV(REGION.sleeveR, 0, 0)[0] },
  [REGION.collar]: { min: 0.015, max: 0.06, width: 0.03, shot: 'col', center: null },
};

/** Pièce du patron sous un point, `null` en dehors. @param {number[]} uv @returns {number|string|null} */
export const regionAt = (uv, layout = HAUT) => layout.find(uv)?.id ?? null;
/** Règles de pose d'un logo sur la pièce qui se trouve sous un point. */
export const pieceAt = (at, layout = HAUT) => {
  const piece = layout.find(at), rules = PIECES[piece?.id] ?? ANY_PIECE;
  return { ...rules, label: piece?.name ?? 'Tenue', center: piece?.center ?? rules.center, max: piece?.max ?? rules.max };
};
export const fitWidth = (at, width, layout = HAUT) => { const { min, max } = pieceAt(at, layout); return clamp(width, min, max); };
/** Ramène un angle entre -180 et 180 degrés. @param {number} a @returns {number} */
export const wrapAngle = (a) => ((((a + 180) % 360) + 360) % 360) - 180;

const readable = (bg, options) => options.reduce((best, hex) => (contrast(hex, bg) > contrast(best, bg) ? hex : best));

/** Couleur réelle d'une partie. Une tenue importée garde la teinte de son dessin tant qu'on n'a pas choisi un autre fil. Une veste sans couleur choisie est noire. @param {'corps'|'second'|'manches'|'bas'|'surtout'} part */
export function toneOf(design, part) {
  const model = MODELS[design.type], own = part === 'bas' ? model?.bas : model?.teintes?.[['corps', 'second'].indexOf(part)];
  return own && own.fil === design[part] ? own.hex : hexOf(design[part] ?? (part === 'surtout' ? 'noir' : undefined));
}

const CUTS = { corps: 'haut', manches: 'haut', bas: 'bas', surtout: 'veste' };
/** Tissu du visiteur où une partie est coupée, `null` si elle est au fil. Des manches d'une autre couleur le restent ; un pantalon droit ou un short aussi. */
export function couponAt(design, part) {
  const own = CUTS[part] && couponOf(design, CUTS[part]);
  return !own || (part === 'manches' && design.manches !== design.corps) || (part === 'bas' && !isDraped(bottomsOf(design))) ? null : own;
}

export function resolveDesign(design) {
  const [corps, second, manches, bas, surtout] = ['corps', 'second', 'manches', 'bas', 'surtout'].map((part) => couponAt(design, part)?.teinte ?? toneOf(design, part));
  // Le flocage reprend la seconde couleur si elle se lit bien, sinon la craie ou l'encre.
  const encre = contrast(second, corps) > 2.4 && design.motif !== 'moitie' ? second : readable(corps, [hexOf('craie'), hexOf('encre')]);
  return { ...design, corps, second, manches, bas, surtout, encre };
}

// Le maillot n'a pas de col où broder : ses logos de col attendent le retour de la chemise.
const holds = (at, type) => { const region = regionAt(at, layoutOf(type)); return region !== null && (region !== REGION.collar || Boolean(MODELS[type]?.collar)); };
// Une tenue importée a ses propres emplacements : ils dépendent de sa coupe.
const zoneFor = (id, type) => (MODELS[type]?.zones ?? { [HAUT.name]: ZONES, [ROBE.name]: DRESS_ZONES }[layoutOf(type).name])?.[id];
// Un logo déplacé à la main garde sa place tant que la tenue est taillée sur la même feuille.
const movedOn = (placement, type) => { const { name } = layoutOf(type); return (placement?.sheet ?? HAUT.name) === name ? placement : placement?.others?.[name]; };
/** Place choisie à la main, à ranger dans l'état. Celle que le même logo avait sur une autre feuille est gardée dans `others`. */
export function placed(before, spot, type) {
  const { others, ...last } = before ?? {}, sheet = last.sheet ?? HAUT.name, { name } = layoutOf(type);
  const kept = last.at && sheet !== name ? { ...others, [sheet]: last } : others;
  return { ...spot, sheet: name, ...(kept && { others: kept }) };
}
export const offered = (id, type) => { const zone = zoneFor(id, type); return Boolean(zone) && holds(zone.at, type); };
const fits = (id, type, placements) => { const at = movedOn(placements[id], type)?.at ?? zoneFor(id, type)?.at; return Boolean(at) && holds(at, type); };

/** Tous les logos posés, dans l'ordre : `{ id, at, width, angle, on, moved }`. `moved` : il a quitté son emplacement proposé. */
export function resolvePlacements(design, placements = {}) {
  const layout = layoutOf(design.type), lettering = design.type === 'maillot' && (design.numero || design.nom);
  return design.zones.filter((id) => fits(id, design.type, placements)).slice(0, MAX_LOGOS).map((id) => {
    const custom = movedOn(placements[id], design.type) ?? {};
    // Avec un nom et un numéro, le logo du dos se range sous la nuque, en petit.
    const base = id === 'dos' && lettering ? { ...ZONES.dos, at: torsoUV(REGION.back, 0, 1.402), width: 0.062 } : zoneFor(id, design.type);
    let at = custom.at ?? base.at;
    const width = fitWidth(at, custom.width ?? base?.width ?? pieceAt(at, layout).width, layout), angle = custom.angle ?? 0;
    if (design.port === 'rentre' && [REGION.front, REGION.back].includes(regionAt(at, layout))) {
      const a = angle * Math.PI / 180, margin = width * (Math.abs(Math.cos(a)) + Math.abs(Math.sin(a))) / 2;
      at = [at[0], Math.max(at[1], torsoUV(REGION.front, 0, 1.01 + margin)[1])];
    }
    return { id, at, width, angle, on: 1, moved: Boolean(custom.at) };
  });
}

/** La tenue porte-t-elle déjà tous ses logos ? Ceux qu'un autre modèle garde en réserve ne comptent pas. */
export const isFull = (design, placements) => resolvePlacements(design, placements).length >= MAX_LOGOS;

/** Point du tissu vu dans le repère du logo, en parts de sa largeur (0 au centre). `stretch` : étirement du tissu à cet endroit. */
export function toLocal([u, v], { at, width, angle, stretch = [1, 1] }, size = ATLAS) {
  const x = ((u - at[0]) * size * stretch[0]) / width, y = ((v - at[1]) * size * stretch[1]) / width, a = (angle * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return [x * c - y * s, x * s + y * c];
}
/** L'inverse : un point du logo ramené sur le patron. */
export function fromLocal([x, y], { at, width, angle, stretch = [1, 1] }, size = ATLAS) {
  const a = (angle * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), k = width / size;
  return [at[0] + ((x * c + y * s) * k) / stretch[0], at[1] + ((y * c - x * s) * k) / stretch[1]];
}
