// Ce qu'on peut retoucher d'une pièce, et jusqu'où. Longueurs en mètres, positives quand la pièce s'allonge ; largeurs en parts.
import { level } from '../body/proportions.js';
import { clamp } from '../core/sdf.js';

/** Pièces d'une tenue qui se retouchent, chacune à part. */
export const PIECES = ['haut', 'bas', 'veste'];
export const FIELDS = {
  long: { label: 'Longueur', unit: 'cm' }, manche: { label: 'Manches', unit: 'cm' }, col: { label: 'Encolure', unit: 'cm' },
  taille: { label: 'Taille', ends: ['Cintrée', 'Ample'] }, ample: { label: 'Ampleur', ends: ['Étroite', 'Évasée'] },
};
const CM = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1, signDisplay: 'exceptZero' }), PART = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 0, signDisplay: 'exceptZero' });
/** Une mesure en toutes lettres : « −4,5 cm », « cintrée 40 % ». @param {string} field @param {number} value @returns {string} */
export function measured(field, value) {
  const { unit, ends } = FIELDS[field];
  if (unit) return value ? `${CM.format(value * 100)} ${unit}` : 'd’origine';
  if (Math.abs(value) < 0.001) return field === 'taille' ? 'droite' : 'd’origine';
  return field === 'taille' ? `${ends[value < 0 ? 0 : 1].toLowerCase()} ${PART.format(Math.abs(value)).replace('+', '')}` : PART.format(value);
}
/** Les retouches d'une pièce, pour une fiche : « Longueur −4,5 cm ». @param {Record<string, number>} own voir `within` @returns {string[]} */
export const noted = (own) => Object.keys(FIELDS).filter((field) => field in own).map((field) => `${FIELDS[field].label} ${measured(field, own[field])}`);

const CROP = 1.15, MINI = 0.76, FLOOR = 0.035; // ourlet le plus haut d'un haut court et d'une jupe, et le plus bas d'un bas, en mètres
const SLEEVE = { least: 0.12, most: 0.575, grow: 0.13 }; // longueur de manche gardée, place sur la feuille, et ce qu'une manche courte peut gagner
const LONGER = 0.16; // ce qu'un haut gagne au plus en longueur
const LIMITS = {
  robe: { long: [-0.26, 0.30], taille: [-1, 1] }, bustier: { long: [-0.05, 0.05] },
  etages: { long: [-0.16, 0.14] }, // seul le dernier volant change
  crayon: { ample: [0, 0.25] }, sirene: { ample: [-0.4, 0.3] }, cigarette: { long: [-0.30, 0.05] }, large: { long: [-0.30, 0] }, combinaison: { long: [-0.30, 0] },
  blazer: { long: [-0.14, 0.12], manche: [-0.16, 0.03] }, manteau: { long: [-0.22, 0.12], manche: [-0.16, 0.03] },
};
const FINE = 0.0005; // en deçà, une retouche ne se voit pas : elle ne compte pas

const top = ({ hem, cuff, sheet = 0, gathered, echancre }) => ({
  long: [level(hem) - CROP, LONGER], taille: [-1, 1],
  ...(cuff && !gathered && { manche: [SLEEVE.least - cuff, clamp(SLEEVE.most - cuff - sheet, 0, SLEEVE.grow)] }), ...(echancre && { col: [0, 0.06] }),
});
const skirt = ({ hem, low = hem, floor }) => ({ ...(!floor && { long: [hem - MINI, Math.min(0.30, Math.max(0, low - FLOOR))] }), ample: [-0.5, 0.35] });

/**
 * Retouches permises sur une pièce, avec leurs bornes. Vide si elle n'en accepte aucune.
 * @param {'haut'|'bas'|'veste'} piece @param {string} kind son nom dans les fiches @param {object|undefined} sheet sa fiche
 * @param {{ tucked?: boolean }} [worn] `tucked` : haut rentré, dont l'ourlet est caché
 * @returns {Record<string, [number, number]>}
 */
export function limitsOf(piece, kind, sheet, { tucked = false } = {}) {
  // Une tenue importée se retaille d'après son dessin (« Retoucher la coupe »).
  if (!sheet || sheet.imported) return {};
  const own = LIMITS[kind], all = piece === 'bas' ? { ...(!sheet.legs && skirt(sheet)), ...own } : piece === 'haut' && !own ? top(sheet) : own ?? {};
  return Object.fromEntries(Object.entries(all).filter(([field]) => !(tucked && field === 'long')));
}

/** Ne garde que les retouches permises, dans leurs bornes. @param {unknown} wanted @param {Record<string, [number, number]>} limits @returns {Record<string, number>} */
export const within = (wanted, limits) => Object.fromEntries(Object.entries(limits).flatMap(([field, [low, high]]) => {
  const v = typeof wanted === 'object' && wanted !== null && Object.hasOwn(wanted, field) ? wanted[field] : undefined;
  if (!Number.isFinite(v)) return [];
  const kept = clamp(v, low, high);
  // La taille est une place entre deux coupes : zéro y veut dire « droite ».
  return Math.abs(kept) < FINE && field !== 'taille' ? [] : [[field, kept]];
}));
