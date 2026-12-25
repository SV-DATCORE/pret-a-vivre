// Une pièce à couper, prête à imprimer : son tour, sa ligne de coupe, ses crans, son droit-fil et ce qu'on écrit dessus.
import { longueur, pointA } from './contours.js';
import { coupeDe, cransDe } from './marges.js';
import { filDe } from './ouvertures.js';
import { boite } from './traits.js';

/**
 * @param {string} nom @param {{ role: string, points: number[][], marge?: number, couture?: number }[]} bords tour fermé, en mètres, dans le sens inverse des aiguilles d'une montre
 * @param {{ regle: { maille?: boolean, ourlet: number }, quantite?: number, miroir?: boolean, pinces?: object[], crans?: object[], traits?: object[], fil?: number[][]|null, notes?: string[], entoile?: boolean }} options
 *   `miroir` : la moitié des morceaux se coupe à l'envers ; `traits` : `{ genre, points, texte? }`, dessinés à l'intérieur
 */
export function pieceA(nom, bords, { regle, quantite = 1, miroir = false, pinces = [], crans = [], traits = [], fil = null, notes = [], entoile = false }) {
  const coupe = coupeDe(bords, regle);
  return { nom, quantite, miroir, pli: bords.some((b) => b.role === 'pli'), bords, coupe, pinces, crans: cransDe({ bords, crans }, regle), traits, fil: fil ?? filDe(bords), notes, entoile, boite: boite([{ points: coupe }]) };
}
/** Longueur d'une ligne jusqu'à une hauteur ; `null` si elle ne la passe pas. @param {number[][]} path @param {number} y */
export function jusqua(path, y) {
  for (let i = 1, run = 0; i < path.length; i++) { const [a, b] = [path[i - 1], path[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if ((a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1]) return run + l * ((y - a[1]) / (b[1] - a[1])); run += l; }
  return null;
}
/** Cran à une hauteur d'un bord, s'il y passe. */
export const cranA = (bords, role, y) => { const at = y === null ? null : bords.filter((b) => b.role === role).map((b) => jusqua(b.points, y)).find((d) => d !== null); return at === null || at === undefined ? [] : [{ role, at }]; };
/** Longueur de tous les bords d'un rôle. @param {object[]} bords @param {...string} roles */
export const bordDe = (bords, ...roles) => bords.filter((b) => roles.includes(b.role)).reduce((s, b) => s + longueur(b.points), 0);

/** Une bande droite, qu'on trace directement sur le tissu : ses mesures comprennent les coutures. @param {string} nom @param {number} long @param {number} large @param {{ quantite?: number, note?: string, entoile?: boolean, tissu?: string }} [options] */
export const bande = (nom, long, large, { quantite = 1, note = '', entoile = false, tissu = 'principal' } = {}) => ({ nom, long, large, quantite, note, entoile, tissu });
export const RENTRE = 0.03; // deux coutures de 1,5 cm
export { longueur, pointA };
