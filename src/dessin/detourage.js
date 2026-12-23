// Sépare la tenue de son fond. Un dessin sur papier, même mal éclairé, se détoure ici ; un fond chargé passe par `coupure.js`.
import { distance } from '../core/color.js';
import { flooded, frameOf, grown, pieces } from './grille.js';

const RIM = 0.035, TERMS = 6; // largeur de la bande où l'on lit le fond, en part de l'image ; termes de la surface qui le décrit
const CALM = 24; // écart au-delà duquel le bord de l'image n'est plus un fond uni
const STROKE = 160; // un trait interrompu se referme jusqu'à 1/80 de la largeur
const HOLE = 0.004, CORE = 0.22; // plus petit jour à rouvrir entre un bras et le corps ; part de la largeur, de chaque côté de l'axe, où un blanc est du tissu

const terms = (x, y) => [1, x, y, x * x, x * y, y * y];

/** Résout un petit système linéaire par élimination, pivot le plus grand d'abord. */
function solved(rows) {
  const m = rows.map((r) => [...r]), n = m.length;
  for (let c = 0; c < n; c++) {
    const pivot = m.slice(c).reduce((best, r, k) => (Math.abs(r[c]) > Math.abs(m[best][c]) ? c + k : best), c);
    [m[c], m[pivot]] = [m[pivot], m[c]];
    if (Math.abs(m[c][c]) < 1e-9) continue;
    for (let r = 0; r < n; r++) if (r !== c) { const f = m[r][c] / m[c][c]; for (let k = c; k < m[r].length; k++) m[r][k] -= f * m[c][k]; }
  }
  return m.map((r, i) => r.slice(n).map((v) => (Math.abs(r[i]) < 1e-9 ? 0 : v / r[i])));
}

/**
 * Le fond, lu sur le bord de l'image : une couleur qui varie doucement, comme une feuille photographiée sous une lampe.
 * @returns {{ at: (i: number) => number[], spread: number }} couleur du fond sous chaque pixel, et écart du bord à cette couleur
 */
export function paperOf(data, w, h) {
  const rim = Math.max(2, Math.round(Math.min(w, h) * RIM)), step = Math.max(1, Math.floor(Math.max(w, h) / 220)), seen = [];
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) {
    if (x >= rim && x < w - rim && y >= rim && y < h - rim) continue;
    const i = (y * w + x) * 4;
    seen.push({ t: terms(x / w, y / h), c: [data[i], data[i + 1], data[i + 2]] });
  }
  const fit = (list) => {
    const rows = Array.from({ length: TERMS }, () => new Array(TERMS + 3).fill(0));
    for (const { t, c } of list) for (let r = 0; r < TERMS; r++) { for (let k = 0; k < TERMS; k++) rows[r][k] += t[r] * t[k]; for (let k = 0; k < 3; k++) rows[r][TERMS + k] += t[r] * c[k]; }
    for (let r = 0; r < TERMS; r++) rows[r][r] += 1e-3 * list.length;
    return solved(rows);
  };
  const color = (surface, t) => [0, 1, 2].map((k) => surface.reduce((s, row, r) => s + row[k] * t[r], 0));
  const off = (surface) => seen.map((p) => distance(color(surface, p.t), p.c)), rank = (list, share) => [...list].sort((a, b) => a - b)[Math.floor(list.length * share)];
  // On part de la couleur médiane : une tenue qui touche le bord ne doit pas tirer le fond vers elle.
  const middle = [0, 1, 2].map((k) => rank(seen.map((p) => p.c[k]), 0.5));
  let kept = seen.filter((p) => distance(p.c, middle) < 3 * CALM), surface = fit(kept.length > TERMS * 4 ? kept : seen);
  for (let round = 0; round < 3; round++) {
    const gaps = off(surface), limit = Math.max(8, 2.5 * rank(gaps, 0.5));
    kept = seen.filter((_, i) => gaps[i] <= limit);
    if (kept.length > TERMS * 4) surface = fit(kept);
  }
  return { at: (i) => color(surface, terms((i % w) / w, Math.floor(i / w) / h)), spread: rank(off(surface), 0.8) };
}

const transparent = (data, w, h) => { const rim = frameOf(w, h); return rim.filter((i) => data[i * 4 + 3] < 40).length > rim.length * 0.5; };

/** Rouvre les jours entre un bras et le buste : couleur du fond, à l'écart de l'axe, et assez grands pour ne pas être un détail. */
function opened(mask, ground, w, h) {
  const [whole] = pieces(mask, w, h), [x0, , x1] = whole.box, axis = (x0 + x1) / 2, core = (x1 - x0) * CORE;
  const gaps = pieces(Uint8Array.from(mask, (v, i) => v & ground[i]), w, h).filter(({ area, box }) => area > whole.area * HOLE && (box[2] < axis - core || box[0] > axis + core));
  return mask.map((v, i) => (v && gaps.some((g) => g.mask[i]) ? 0 : v));
}

/**
 * Détoure une tenue ou une silhouette posée sur un fond uni.
 * @param {Uint8ClampedArray} data pixels RVBA
 * @returns {{ mask: Uint8Array, plain: boolean, ground: Uint8Array }} `plain` : le fond était assez uni pour s'y fier ; `ground` : pixels de la couleur du fond
 */
export function cutOut(data, w, h) {
  if (transparent(data, w, h)) { const mask = Uint8Array.from({ length: w * h }, (_, i) => (data[i * 4 + 3] > 40 ? 1 : 0)); return { mask, plain: true, ground: mask.map((v) => 1 - v) }; }
  const { at, spread } = paperOf(data, w, h), limit = Math.min(46, Math.max(20, 14 + 3 * spread));
  const ground = Uint8Array.from({ length: w * h }, (_, i) => (distance([data[i * 4], data[i * 4 + 1], data[i * 4 + 2]], at(i)) <= limit ? 1 : 0));
  const reach = Math.max(1, Math.round(w / STROKE)), walls = grown(ground.map((v) => 1 - v), w, h, reach);
  const outside = flooded(walls, w, h, frameOf(w, h)), closed = grown(outside.map((v) => 1 - v), w, h, -reach);
  // La fermeture arrondit les coins : on rend au dessin ce qu'il a vraiment de plus que le fond.
  const mask = closed.map((v, i) => (v || (!ground[i] && !outside[i]) ? 1 : 0));
  const share = mask.reduce((s, v) => s + v, 0) / mask.length;
  if (share < 0.01) return { mask, plain: false, ground };
  return { mask: opened(mask, ground, w, h), plain: spread < CALM && share < 0.94, ground };
}

/**
 * Les vues présentes sur l'image, de gauche à droite : un dessin technique montre souvent le devant et le dos côte à côte.
 * Les petites taches et les annotations sont laissées de côté.
 */
export function viewsOf(mask, w, h) {
  const all = pieces(mask, w, h);
  if (!all.length) return [];
  const [{ area, box }] = all, tall = box[3] - box[1];
  return all.filter((p) => p.area > area * 0.45 && p.box[3] - p.box[1] > tall * 0.7).slice(0, 3).sort((a, b) => a.box[0] - b.box[0]);
}
