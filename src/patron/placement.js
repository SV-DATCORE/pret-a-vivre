// Range des pièces sans qu'elles se touchent : sur le tissu, pour savoir combien en acheter, et sur la grande feuille, pour en imprimer le moins possible.
import { RENTRE } from './piece.js';
import { boite, decale, miroir, touche } from './traits.js';

const BORD = 0.003; // ce qu'une page montre au-delà de son cadre, sans risque, en mètres
const CASE = 0.01, LIGNES = 3; // côté d'une case de rangement, en mètres ; lignes lues dans chaque rangée de cases
const ARRONDI = 0.1; // le tissu s'achète par dix centimètres
export const LAIZES = [1.4, 1.1];

/** Cases couvertes par un tour, en suites par rangée. @param {number[][][]} paths tours fermés d'une même pièce @param {number} gap espace laissé autour @returns {{ w: number, h: number, runs: [number, number, number][], x: number, y: number }} */
function empreinte(paths, gap) {
  const [x0, y0, x1, y1] = boite(paths.map((points) => ({ points }))), x = x0 - gap / 2, y = y0 - gap / 2, w = Math.ceil((x1 - x0 + gap) / CASE - 1e-6), h = Math.ceil((y1 - y0 + gap) / CASE - 1e-6), rows = Array.from({ length: h }, () => new Uint8Array(w));
  const fill = (row, a, b) => { if (row >= 0 && row < h) rows[row].fill(1, Math.max(0, Math.floor((a - gap / 2 - x) / CASE)), Math.min(w, Math.ceil((b + gap / 2 - x) / CASE))); };
  for (const path of paths) for (let r = 0; r < h; r++) for (let l = 0; l < LIGNES; l++) {
    const at = y + (r + (l + 0.5) / LIGNES) * CASE, cuts = [];
    path.forEach((p, i) => { const q = path[(i + 1) % path.length]; if ((p[1] > at) !== (q[1] > at)) cuts.push(p[0] + ((q[0] - p[0]) * (at - p[1])) / (q[1] - p[1])); });
    cuts.sort((a, b) => a - b);
    for (let k = 0; k + 1 < cuts.length; k += 2) for (const row of [r - 1, r, r + 1]) fill(row, cuts[k], cuts[k + 1]);
  }
  const runs = rows.flatMap((row, r) => { const list = []; for (let i = 0; i < w; i++) if (row[i]) { let j = i; while (j < w && row[j]) j++; list.push([r, i, j]); i = j; } return list; });
  return { w, h, runs, x, y };
}

/** Pose chaque empreinte au plus bas, puis au plus à gauche. @returns {{ places: { x: number, y: number, feuille: number }[], hauts: number[] }|null} `null` si l'une est trop large */
function ranger(prints, order, cols, most) {
  const sheets = [], places = [];
  const free = ({ grid }, runs, x, y) => { for (const [r, a, b] of runs) { const line = grid[y + r]; if (line) for (let i = b - 1; i >= a; i--) if (line[x + i]) return x + i - a + 1; } return -1; };
  for (const k of order) {
    const { w, h, runs } = prints[k];
    if (w > cols || h > most) return null;
    let done = false;
    for (let s = 0; !done; s++) {
      sheets[s] ??= { grid: [], high: 0 };
      const sheet = sheets[s];
      for (let y = 0; !done && y + h <= most && y <= sheet.high; y++) for (let x = 0; x + w <= cols;) {
        const next = free(sheet, runs, x, y);
        if (next >= 0) { x = next; continue; }
        while (sheet.grid.length < y + h) sheet.grid.push(new Uint8Array(cols));
        runs.forEach(([r, a, b]) => sheet.grid[y + r].fill(1, x + a, x + b));
        sheet.high = Math.max(sheet.high, y + h); places[k] = { x, y, feuille: s }; done = true; break;
      }
    }
  }
  return { places, hauts: sheets.map((s) => s.high * CASE), grilles: sheets.map((s) => s.grid) };
}
const ORDRES = [(p) => p.h, (p) => p.w * p.h, (p) => p.w];

/**
 * Range des tours dans une largeur.
 * @param {number[][][][]} shapes un ou plusieurs tours fermés par pièce @param {number} wide en mètres @param {{ ecart?: number, long?: number, juge?: (found: object) => number }} [options] `long` : plus grande longueur d'une feuille ; `juge` : ce qu'on veut le plus petit
 * @returns {{ poses: { dx: number, dy: number, feuille: number }[], hauts: number[], grilles: Uint8Array[][] }|null}
 */
export function placer(shapes, wide, { ecart = 0.01, long = Infinity, juge = ({ hauts }) => hauts.reduce((s, h) => s + h, 0) } = {}) {
  const prints = shapes.map((s) => empreinte(s, ecart)), cols = Math.floor(wide / CASE + 1e-6), most = long === Infinity ? Infinity : Math.floor(long / CASE + 1e-6);
  const tries = ORDRES.map((size) => ranger(prints, prints.map((_, i) => i).sort((a, b) => size(prints[b]) - size(prints[a])), cols, most)).filter(Boolean);
  if (!tries.length) return null;
  const best = tries.reduce((a, b) => (juge(b) < juge(a) ? b : a));
  return { hauts: best.hauts, grilles: best.grilles, poses: best.places.map(({ x, y, feuille }, i) => ({ dx: x * CASE - prints[i].x, dy: y * CASE - prints[i].y, feuille })) };
}

/** Une bande plus longue que la laize se coupe en plusieurs lés, qu'on assemble. @param {{ long: number, large: number }} strip @param {number} laize @returns {[number, number][]} */
export function lesDe({ long, large }, laize) {
  if (large > laize) return [];
  if (long <= laize) return [[long, large]];
  const n = Math.ceil((long - RENTRE) / (laize - RENTRE)), each = (long - RENTRE) / n + RENTRE;
  return Array.from({ length: n }, () => [each, large]);
}
/** Tours d'une pièce à couper dans le tissu, dépliée si elle est au pli. */
const tours = ({ pli, coupe }) => (pli ? [coupe, miroir(coupe)] : [coupe]);

/**
 * Le tissu qu'il faut pour un vêtement, tout posé à plat sur une seule épaisseur.
 * @param {{ pieces: object[], bandes: object[] }} vetement @param {number} laize largeur du tissu, en mètres
 * @returns {{ laize: number, metres: number, poses: { nom: string, tours: number[][][] }[], coutures: string[] }|null} `coutures` : pièces au pli trop larges, à couper en deux avec une couture au milieu ; `null` si une pièce n'entre pas
 */
export function metrage({ pieces, bandes }, laize) {
  const widthOf = (paths) => { const [a, , b] = boite(paths.map((points) => ({ points }))); return b - a; }, coutures = [], shapes = [];
  for (const p of pieces) {
    const whole = tours(p), split = p.pli && widthOf(whole) + CASE > laize, seam = split && p.coupe.map(([x, y]) => [x <= 1e-6 ? x - 0.015 : x, y]);
    if (split) coutures.push(p.nom);
    for (let k = 0; k < p.quantite; k++) shapes.push(...(split ? [{ nom: p.nom, tours: [seam] }, { nom: p.nom, tours: [miroir(seam)] }] : [{ nom: p.nom, tours: p.miroir && k % 2 ? whole.map((path) => miroir(path)) : whole }]));
  }
  for (const b of bandes.filter((s) => s.tissu === 'principal')) for (let k = 0; k < b.quantite; k++) {
    const list = lesDe(b, laize - CASE);
    if (!list.length) return null;
    shapes.push(...list.map(([w, h]) => ({ nom: b.nom, tours: [[[0, 0], [w, 0], [w, h], [0, h]]] })));
  }
  if (!shapes.length) return null;
  const found = placer(shapes.map((s) => s.tours), laize, { ecart: 0.008 });
  return found && { laize, coutures, metres: Math.ceil(found.hauts[0] / ARRONDI - 1e-6) * ARRONDI, poses: shapes.map((s, i) => ({ nom: s.nom, tours: s.tours.map((path) => path.map(([x, y]) => [x + found.poses[i].dx, y + found.poses[i].dy])) })) };
}

/** Pages d'une feuille où il y a quelque chose à voir, à une case près. @param {{ grilles: Uint8Array[][] }} found @param {number} columns @param {[number, number]} tile largeur et hauteur d'une page, en mètres @returns {{ feuille: number, colonne: number, rang: number }[]} dans l'ordre de lecture, du haut vers le bas */
export function pagesDe({ grilles }, columns, [tw, th]) {
  return grilles.flatMap((grid, feuille) => {
    const rows = Math.ceil((grid.length * CASE) / th - 1e-6), seen = new Set();
    grid.forEach((line, r) => line.forEach((v, c) => { if (v) for (const y of [r * CASE + 1e-6, (r + 1) * CASE - 1e-6]) seen.add(`${Math.floor(y / th)}_${Math.min(columns - 1, Math.floor(((c + 0.5) * CASE) / tw))}`); }));
    return Array.from({ length: rows }, (_, k) => rows - 1 - k).flatMap((rang) => Array.from({ length: columns }, (_, colonne) => ({ feuille, colonne, rang }))).filter(({ rang, colonne }) => seen.has(`${rang}_${colonne}`));
  });
}
/**
 * Retire les pages où une pièce n'entre que d'un bord, par le bas ou par la droite : la page voisine, qui déborde de son cadre, le montre déjà.
 * @param {{ feuille: number, colonne: number, rang: number }[]} pages @param {{ path: number[][], feuille: number }[]} posees contours à leur place @param {[number, number]} tile
 */
export function pagesUtiles(pages, posees, [tw, th]) {
  const has = (list, feuille, colonne, rang) => list.some((p) => p.feuille === feuille && p.colonne === colonne && p.rang === rang);
  return pages.reduce((kept, page) => {
    const { feuille, colonne, rang } = page, [x0, y0, x1, y1] = [colonne * tw, rang * th, (colonne + 1) * tw, (rang + 1) * th], own = posees.filter((p) => p.feuille === feuille), meets = (box) => own.some(({ path }) => touche(path, box));
    if (meets([x0, y0 + BORD, x1 - BORD, y1])) return kept;
    const lost = (meets([x1 - BORD, y0, x1, y1]) && !has(kept, feuille, colonne + 1, rang)) || (meets([x0, y0, x1, y0 + BORD]) && !has(kept, feuille, colonne, rang - 1));
    return lost ? kept : kept.filter((p) => p !== page);
  }, pages);
}
/**
 * La grande feuille à imprimer : chaque pièce une fois, demi-pièces au pli comprises.
 * @param {object[]} pieces @param {{ page: [number, number], colonnes: number[], long?: number }} papier `colonnes` : largeurs essayées, en pages
 * @returns {{ colonnes: number, rangs: number, poses: { dx: number, dy: number, feuille: number }[], pages: object[], hauts: number[] }}
 */
export function feuille(pieces, { page, colonnes, long }) {
  const shapes = pieces.map((p) => [p.coupe]), tried = colonnes.flatMap((n) => { const own = { page, n }, found = placer(shapes, page[0] * n, { ecart: 0.012, long, juge: (f) => pagesDe(f, own.n, page).length }); if (!found) return []; const posees = found.poses.map(({ dx, dy, feuille }, i) => ({ path: decale(pieces[i].coupe, dx, dy), feuille })); return [{ ...found, colonnes: n, pages: pagesUtiles(pagesDe(found, n, page), posees, page) }]; });
  if (!tried.length) throw new Error('Une pièce est plus grande que la feuille.');
  const { grilles, ...best } = tried.reduce((a, b) => (b.pages.length < a.pages.length ? b : a));
  return { ...best, rangs: Math.min(Math.ceil(best.hauts[0] / page[1] - 1e-6), 1 + Math.max(...best.pages.map((p) => p.rang))) };
}
