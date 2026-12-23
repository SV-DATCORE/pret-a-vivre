// Feuilles de patron des toiles : où chaque pièce se pose à plat, et ce qu'elle heurte. Cotes de tools/couture/fiches.py, en mètres.
import { HITS } from '../body/skeleton.js';
import { createLayout, REGION } from '../garment/atlas.js';
import { PIECE } from './coupe.js';

const FAR = 9, BODY = HITS.buste | HITS.cuisses;
const NAMES = { [PIECE.front]: 'Devant', [PIECE.back]: 'Dos', [PIECE.sleeveL]: 'Manche gauche', [PIECE.sleeveR]: 'Manche droite', [PIECE.skirt]: 'Jupe' };
const IDS = { [PIECE.front]: REGION.front, [PIECE.back]: REGION.back, [PIECE.sleeveL]: REGION.sleeveL, [PIECE.sleeveR]: REGION.sleeveR, [PIECE.skirt]: REGION.skirt };
const HIT = { [PIECE.front]: BODY, [PIECE.back]: BODY, [PIECE.sleeveL]: HITS.brasG, [PIECE.sleeveR]: HITS.brasD, [PIECE.skirt]: BODY };

/** `centres` : milieu de chaque pièce ; `cuts` : limites entre deux pièces voisines ; `base` : hauteur du patron posée sur la ligne `low` ; `cap` : haut des manches ; `skirt` : pointe du cercle de la jupe. */
const SHEETS = {
  droite: { size: 2, centres: [0.33, 0.99, 1.49, 1.83], cuts: [0.66, 1.32, 1.66], base: 0.085, low: 0.03, cap: 1.5 },
  evasee: { size: 2.7, centres: [0.45, 1.15, 1.75, 2.2], cuts: [0.8, 1.5, 1.97], base: 1.128, low: 1.42, cap: 2.05, skirt: [1.35, 1.34], split: 1.375 },
};

function sheet(name, { size, centres, cuts, base, low, cap, skirt, split }) {
  const edges = [-FAR, ...cuts.map((v) => v / size), FAR], floor = split ? split / size : -FAR;
  const pieces = centres.map((c, i) => ({ id: IDS[i], name: NAMES[i], hits: HIT[i], box: [edges[i], floor, edges[i + 1], FAR], center: c / size }));
  const place = [
    (u, h) => [centres[0] + u, low + h - base], (u, h) => [centres[1] - u, low + h - base],
    (u, t) => [centres[2] + u, cap - t], (u, t) => [centres[3] - u, cap - t], (u, v) => [skirt[0] + u, skirt[1] + v],
  ];
  const layout = createLayout({ name: `toile-${name}`, size, trunk: FAR, pieces: skirt ? [{ id: IDS[4], name: NAMES[4], hits: HIT[4], box: [-FAR, -FAR, FAR, floor], center: skirt[0] / size }, ...pieces] : pieces });
  return {
    name, size, layout,
    /** Place de chaque point du patron sur la feuille, entre 0 et 1. */
    laid: ({ pattern, piece }) => Float32Array.from(Array.from(piece, (p, i) => place[p](pattern[2 * i], pattern[2 * i + 1])).flat(), (v) => v / size),
  };
}
export const PATRONS = Object.fromEntries(Object.entries(SHEETS).map(([name, s]) => [name, sheet(name, s)]));
