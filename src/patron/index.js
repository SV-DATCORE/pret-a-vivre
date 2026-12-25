// Le patron d'une création : on taille chaque pièce portée, on compte le tissu, on range la feuille et on compose le PDF.
import { bottomsOf, trimsOf, vesteOf } from '../garment/models.js';
import { wornPieces } from '../garment/portees.js';
import { composer, PAPIERS } from './dossier.js';
import { feuille, LAIZES, metrage } from './placement.js';
import { TUILE } from './planche.js';
import { tailler } from './vetement.js';

export { PAPIERS };
const COLONNES = [2, 3, 4, 5, 6, 7], ROULEAU = 4.8; // largeurs de feuille essayées, en pages ; un PDF ne dépasse pas cinq mètres
const ROLES = ['haut', 'bas', 'veste'];
const LAINE = 1.5; // une veste, un manteau ou une robe se coupent souvent dans une plus grande laize

/** Les vêtements d'une création, du haut à la veste. @param {object} studio @param {object} design tenue résolue @returns {{ role: string, garment: object, design: object, kind: string|null, trims: Record<string, string> }[]} */
export function vetementsDe(studio, design) {
  const kinds = { haut: null, bas: bottomsOf(design), veste: vesteOf(design) }, worn = wornPieces(studio, design).map(({ garment, design: own, role }) => ({ role, garment: garment.geo ?? garment, design: own }));
  const straight = ['trousers', 'shorts'].includes(kinds.bas) ? [{ role: 'bas', garment: studio.geo.bottoms[kinds.bas], design }] : [];
  return [...worn, ...straight].map((w) => ({ ...w, kind: kinds[w.role], trims: trimsOf(design, w.role) })).sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role));
}
/** Taille un vêtement et compte son tissu. @param {object} worn @param {{ silhouette: object, homme: boolean }} corps */
export function preparer(worn, corps) {
  const made = tailler(worn, corps), found = LAIZES.map((laize) => metrage(made, laize));
  return { ...made, metrages: found.some(Boolean) ? found : [metrage(made, LAINE)] };
}
/** Numérote les pièces et les range sur la feuille. @param {ReturnType<typeof preparer>[]} vetements @param {keyof typeof PAPIERS} papier */
export function ranger(vetements, papier) {
  const { rouleau } = PAPIERS[papier], numbered = vetements.reduce(({ list, next }, v) => ({ list: [...list, { ...v, pieces: v.pieces.map((p, i) => ({ ...p, numero: next + i })) }], next: next + v.pieces.length }), { list: [], next: 1 }).list, pieces = numbered.flatMap((v) => v.pieces);
  if (!pieces.length) return { vetements: numbered, feuille: null };
  return { vetements: numbered, feuille: rouleau ? feuille(pieces, { page: [rouleau, ROULEAU], colonnes: [1], long: ROULEAU }) : feuille(pieces, { page: TUILE.map((v) => v / 1000), colonnes: COLONNES }) };
}
/** @param {{ vetements: object[], feuille: object|null }} range rendu par `ranger` @param {{ nom: string, taille: object, papier: string, photo?: object|null }} options */
export const imprimer = ({ vetements, feuille: sheet }, options) => composer({ ...options, vetements, feuille: sheet, metrages: vetements.map((v) => v.metrages) });
