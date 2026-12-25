// Ce qui s'ouvre sur une pièce tracée : boutonnages, empiècements, pièces coupées en travers. Les demi-pièces ont leur milieu en x = 0.
import { longueur } from './contours.js';
import { boite, miroir, moitie, traverses, xA } from './traits.js';

export const CROISURE = 0.015, PAREMENTURE = 0.03; // ce qu'un devant boutonné dépasse du milieu, puis ce qui se replie derrière

/** Bord au pli d'une demi-pièce, du haut vers le bas. */
export const auPli = (bords) => [...bords, { role: 'pli', points: [bords.at(-1).points.at(-1), bords[0].points[0]] }];
/** La pièce entière, dépliée. @param {object[]} half demi-pièce, du milieu en bas au milieu en haut */
export const entiere = (half) => [...half, ...half.toReversed().map((b) => ({ ...b, points: miroir(b.points) }))];

const turned = (bords, quarter) => bords.map((b) => ({ ...b, points: b.points.map(quarter) }));
/** Garde ce qui est au-dessus, ou au-dessous, d'une hauteur, et ferme par une couture. @param {object[]} bords tour fermé @param {number} y @param {boolean} above @param {string} [role] */
export function tranche(bords, y, above, role = 'couture') {
  const kept = turned(moitie(turned(bords, above ? ([a, b]) => [b, -a] : ([a, b]) => [-b, a]), above ? y : -y), above ? ([a, b]) => [-b, a] : ([a, b]) => [b, -a]);
  return [...kept.filter((b) => longueur(b.points) > 1e-4), { role, points: [kept.at(-1).points.at(-1), kept[0].points[0]] }];
}
/** Une pince ouverte en haut, raccourcie quand on baisse la taille. @param {{ points: number[][] }} dart @param {number} y */
export function pinceSous(dart, y) {
  const { points } = dart, low = points.reduce((best, p, i) => (p[1] < points[best][1] ? i : best), 0), down = points.slice(0, low + 1), up = points.slice(low);
  return { ...dart, points: [[xA(down, y), y], ...points.filter((p) => p[1] < y - 1e-6), [xA(up, y), y]] };
}

/** Hauteurs d'une ligne à une distance de son bout. @param {number[][]} path @param {number} x */
const yA = (path, x) => xA(path.map(([a, b]) => [b, a]), x);
/**
 * Un devant qui s'ouvre : on le garde jusqu'à `bord`, on le replie là, et la parementure reprend la forme de l'encolure.
 * @param {object[]} half demi-devant @param {number} bord abscisse du pli, à gauche du milieu ou à droite
 * @returns {object[]} tour fermé
 */
export function boutonne(half, bord) {
  const chain = moitie(entiere(half), bord), steps = [1, 2, 3, 4, 5, 6].map((k) => (PAREMENTURE * k) / 6), top = chain.slice(-2).flatMap((b) => b.points).toReversed(), low = chain[0].points;
  const over = steps.map((d) => [bord - d, yA(top, bord + d)]), under = steps.map((d) => [bord - d, yA(low, bord + d)]).toReversed();
  return [{ ...chain[0], points: [...under, ...low] }, ...chain.slice(1, -1), { ...chain.at(-1), points: [...chain.at(-1).points, ...over] }, { role: 'parementure', points: [over.at(-1), under[0]] }];
}

/** Place des boutons sur la feuille. @param {{ part: object, layout: { size: number }, panneaux: object[] }} piece @returns {number[][]} de haut en bas */
export function boutonsDe({ part, layout: { size }, panneaux }) {
  const { buttons = [], simIndex, uv } = part, seen = new Map();
  for (const p of panneaux) for (const i of p.points) if (!seen.has(simIndex[i])) seen.set(simIndex[i], i);
  return Array.from({ length: buttons.length / 3 }, (_, k) => [0, 1].map((axis) => [0, 1, 2].reduce((s, j) => s + (uv[2 * seen.get(buttons[3 * k + j]) + axis] * size) / 3, 0))).sort((a, b) => b[1] - a[1]);
}
/** Droit-fil : une verticale qui reste dans la pièce, en son milieu ou à l'abscisse donnée. @param {object[]} bords @param {number} [x] */
export function filDe(bords, x = null) {
  const [x0, y0, x1, y1] = boite(bords), at = x ?? (x0 + x1) / 2, [low, high] = traverses(bords.flatMap((b) => b.points), at, 0).reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a), [0, 0]), [from, to] = high > low ? [low, high] : [y0, y1];
  return [[at, from + (to - from) * 0.2], [at, from + (to - from) * 0.8]];
}
