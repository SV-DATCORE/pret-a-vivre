// Patron à plat : une feuille et ses pièces. Celle des hauts porte devant et dos côte à côte, manches en dessous, à la même échelle.
import { HITS } from '../body/skeleton.js';

export const ATLAS = 1.44; // largeur de la feuille des hauts, en mètres
export const SIZE = 2048; // côté d'une feuille peinte, en pixels
export const REGION = { front: 0, back: 1, sleeveL: 2, sleeveR: 3, collar: 4, skirt: 5 };
// Le col de la chemise se déplie au-dessus du patron (v > 1) : ses couleurs ne viennent pas de l'image du tissu.
export const COLLAR_LENGTH = 0.488, COLLAR_FOLD = 1.2;
const SLEEVE_T0 = -0.04, SLEEVE_H = 0.64;
export const TORSO_LOW = 0.72; // bas de la zone du devant et du dos, dans le repère du patron
const CX = [0.36, 1.08];
export const SPLIT = SLEEVE_H / ATLAS; // hauteur qui sépare le buste des manches sur le patron

/**
 * Feuille de patron. Chaque pièce déclare son nom, sa place et les zones du corps qu'elle heurte.
 * @param {{ name: string, size: number, trunk: number, pieces: { id: string|number, name: string, hits: number, box: number[], center?: number, max?: number }[] }} sheet
 *   `name` : un logo déplacé à la main n'a de sens que sur sa feuille ; `size` : côté de la feuille en mètres ; `trunk` : demi-largeur du corps du vêtement au repos, au-delà ce sont les manches ;
 *   `box` : [u0, v0, u1, v1], bornes hautes exclues ; `center` et `max` : milieu de la pièce et plus grand logo qu'elle accepte.
 */
export function createLayout({ name, size, trunk, pieces }) {
  if (new Set(pieces.map((p) => p.id)).size < pieces.length) throw new Error('Une pièce du patron est déclarée deux fois.');
  const find = ([u, v]) => pieces.find(({ box: [u0, v0, u1, v1] }) => u >= u0 && u < u1 && v >= v0 && v < v1) ?? null;
  return { name, size, trunk, pieces, find };
}
/**
 * Zones du corps heurtées par chaque point du tissu. Sur une couture, la pièce déclarée en dernier l'emporte :
 * à l'emmanchure, le tissu bute contre le bras et non contre le buste, sinon l'aisselle gonfle.
 */
export function hitsOf({ position, simIndex, uv }, { pieces, find }) {
  const rank = new Int8Array(position.length / 3).fill(-1);
  simIndex.forEach((s, i) => { rank[s] = Math.max(rank[s], pieces.indexOf(find([uv[2 * i], uv[2 * i + 1]]))); });
  return Uint8Array.from(rank, (r) => pieces[r]?.hits ?? 0);
}
const FAR = 9; // les pièces du bord s'étendent au-delà de la feuille : un logo qui déborde garde sa pièce
const BODY = HITS.buste | HITS.cuisses;
export const HAUT = createLayout({ name: 'hauts', size: ATLAS, trunk: 0.26, pieces: [
  { id: REGION.front, name: 'Devant', hits: BODY, box: [-FAR, SPLIT, 0.5, 1] },
  { id: REGION.back, name: 'Dos', hits: BODY, box: [0.5, SPLIT, FAR, 1] },
  { id: REGION.sleeveL, name: 'Manche gauche', hits: HITS.brasG, box: [-FAR, -FAR, 0.5, SPLIT] },
  { id: REGION.sleeveR, name: 'Manche droite', hits: HITS.brasD, box: [0.5, -FAR, FAR, SPLIT] },
  { id: REGION.collar, name: 'Col', hits: 0, box: [-FAR, 1, FAR, FAR] },
] });

/**
 * Robe bustier, sur une feuille de deux mètres : la jupe d'un seul tenant en bas, le corsage au-dessus, devant à gauche et dos à droite.
 * Cotes de tools/couture/fiches.py, en mètres. `skirt` : pointe du cercle, rayon à la taille et à l'ourlet ; `bodice` : milieu du devant,
 * du dos, et hauteur de la taille sur la feuille ; `waist` : la taille sur le corps.
 */
export const DRESS = { size: 2, waist: 1.195, length: .66, skirt: { at: [1, .895], inner: .204, outer: .864 }, bodice: { front: .5, back: 1.5, waist: 1.12 } };
const BODICE_LOW = .915 / DRESS.size;
// Le corsage est moulé sur le corps : il n'a pas à y buter. Les panneaux princesse se touchent à la poitrine, un logo passe de l'un à l'autre.
export const ROBE = createLayout({ name: 'robe', size: DRESS.size, trunk: FAR, pieces: [
  { id: REGION.skirt, name: 'Jupe', hits: BODY, box: [-FAR, -FAR, FAR, BODICE_LOW], center: DRESS.skirt.at[0] / DRESS.size },
  { id: REGION.front, name: 'Bustier devant', hits: 0, box: [-FAR, BODICE_LOW, 0.5, FAR], center: DRESS.bodice.front / DRESS.size, max: .16 },
  { id: REGION.back, name: 'Bustier dos', hits: 0, box: [0.5, BODICE_LOW, FAR, FAR], center: DRESS.bodice.back / DRESS.size, max: .13 },
] });

/** Le bustier seul, sur la même feuille que le corsage de la robe : il descend jusqu'aux hanches, et un logo y garde sa place de l'une à l'autre. */
export const BUSTIER_LOW = .87;
export const BUSTIER = createLayout({ name: 'robe', size: DRESS.size, trunk: FAR, pieces: [
  { id: REGION.front, name: 'Bustier devant', hits: 0, box: [-FAR, BUSTIER_LOW / DRESS.size, 0.5, FAR], center: DRESS.bodice.front / DRESS.size, max: .16 },
  { id: REGION.back, name: 'Bustier dos', hits: 0, box: [0.5, BUSTIER_LOW / DRESS.size, FAR, FAR], center: DRESS.bodice.back / DRESS.size, max: .13 },
] });

/** Point du bustier sur la feuille : à `x` mètres du milieu, vers la gauche du corps (devant) ou la droite (dos), à la hauteur `y` sur le corps. Les panneaux y sont écartés : `x` y est plus grand que sur le corps. */
export const bodiceUV = (region, x, y) => [(region === REGION.front ? DRESS.bodice.front + x : DRESS.bodice.back - x), DRESS.bodice.waist + y - DRESS.waist].map((v) => v / DRESS.size);

// Centre (u) et convention de hauteur de chaque pièce, en mètres dans le patron.
export const torsoUV = (region, x, y) => [CX[region] + (region === REGION.front ? x : -x), SLEEVE_H + (y - TORSO_LOW)].map((v) => v / ATLAS);
export const sleeveUV = (region, t, across) => [CX[region - 2] + across, SLEEVE_H - 0.01 - (t - SLEEVE_T0)].map((v) => v / ATLAS);

/** Point du col : `s` mètres le long du pli depuis le milieu du dos (négatif vers le cœur), `down` mètres sous le pli. */
export const collarUV = (s, down) => [0.5 + s / ATLAS, COLLAR_FOLD - down / ATLAS];
