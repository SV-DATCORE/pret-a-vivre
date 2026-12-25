// Trace une veste ou un manteau : croisure, revers obtenu en retournant sa largeur de l'autre côté de la pliure, col, parementure et poches.
import { lerp, smoothstep } from '../core/sdf.js';
import { VESTES } from '../garment/models.js';
import { colTailleur } from './cols.js';
import { longueur, pointA } from './contours.js';
import { troncon } from './traits.js';

const CROISURE = 0.02, BAS = 0.44; // ce que le devant dépasse du milieu ; hauteur du bas de la feuille d'une veste (src/garment/vestes.js)
const PAREMENTURE = 0.085, EPAULE = 0.04; // largeur de la parementure à l'ourlet, puis à l'épaule
const SOUDE = 0.12; // au-dessus du bouton, longueur où le revers prolonge le bord du devant
const PLAT = 0.15; // pente sous laquelle un bord est un ourlet
const PENCHE = 0.2, TOUR = 0.17; // de combien un col châle penche vers l'épaule, et un col tailleur s'enroule, pour se rabattre sans tirer
// Mêmes tables que tools/couture/fiches_vestiaire.py : largeur du col selon le chemin parcouru du bas du V au milieu de la nuque.
const COLS = {
  blazer: { revers: [[0, 0.004], [0.1, 0.034], [0.3, 0.072], [0.46, 0.09]], collet: [[0.46, 0.06], [0.7, 0.064], [1, 0.062]], cran: 0.46, pied: 0.026 },
  manteau: { revers: [[0, 0.004], [0.08, 0.036], [0.25, 0.082], [0.48, 0.098], [0.7, 0.088], [1, 0.074]], cran: null, pied: 0.028 },
};
const lue = (table, t) => { const k = Math.max(1, table.findIndex(([at]) => at >= t)), [[a, u], [b, v]] = [table[k - 1], table[k]]; return lerp(u, v, Math.min(1, Math.max(0, (t - a) / (b - a)))); };
const find = (bords, role) => bords.find((b) => b.role === role).points;

/** Sépare l'ourlet, à plat, du bord arrondi qui remonte vers le bouton. */
function ourlets(path) {
  const k = path.findIndex((p, i) => i > 0 && p[0] > path[i - 1][0] && Math.abs(p[1] - path[i - 1][1]) < PLAT * (p[0] - path[i - 1][0]));
  return { ouverture: path.slice(0, k).toReversed(), ourlet: path.slice(k - 1) };
}
/** Bord extérieur du revers, du bas du V vers le haut. @param {number[][]} roll pliure, dans le même sens @param {(s: number) => number} wide largeur à cette distance @param {number} [to] */
function revers(roll, wide, to = longueur(roll)) {
  const n = Math.max(12, Math.round(to / 0.012));
  return Array.from({ length: n + 1 }, (_, k) => { const s = (to * k) / n, p = pointA(roll, s), a = pointA(roll, Math.max(0, s - 0.012)), b = pointA(roll, Math.min(longueur(roll), s + 0.012)), l = Math.hypot(b[0] - a[0], b[1] - a[1]), w = wide(s), x = p[0] - ((b[1] - a[1]) / l) * w; return [s < SOUDE ? Math.min(-CROISURE, x) : x, p[1] + ((b[0] - a[0]) / l) * w]; });
}

/**
 * @param {'blazer'|'manteau'} kind @param {ReturnType<import('./haut.js').tracerHaut>} trace
 * @returns {{ devant: object[], parementure: object[], col: object[]|null, poche: number[][], bouton: number[] }} tours fermés ; `col` : demi-pièce au pli
 */
export function tracerVeste(kind, { devant, dos, pose }) {
  const { revers: table, collet, cran, pied } = COLS[kind], { closed, pockets } = VESTES[kind], neck = find(devant.bords, 'encolure').toReversed(), nape = longueur(find(dos.bords, 'encolure')), front = longueur(neck), whole = front + nape;
  const { ouverture, ourlet } = ourlets(find(devant.bords, 'ourlet')), start = ourlet[0], tip = neck.at(-1), shift = ([x, y]) => [x - CROISURE, y];
  const last = pointA(neck, front - 0.03), way = Math.atan2(tip[1] - last[1], tip[0] - last[0]) - PENCHE, end = [tip[0] + Math.cos(way) * nape, tip[1] + Math.sin(way) * nape], roll = cran ? neck : [...neck, end];
  const stand = (s) => pied * smoothstep(front, front + nape * 0.6, s), outer = cran ? revers(neck, (s) => lue(table, s / whole), cran * whole) : revers(roll, (s) => lue(table, s / whole) + stand(s));
  const bord = [...outer.toReversed(), shift(neck[0]), shift(ouverture.at(-1)), ...ouverture.toReversed().map(shift), shift(start)].filter((p, i, all) => !i || Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1]) > 1e-4);
  const at = cran ? pointA(neck, cran * whole) : null, gorge = cran ? [{ role: 'encolure', points: troncon(neck, cran * whole, front).toReversed() }, { role: 'cran', points: [at, outer.at(-1)] }] : [{ role: 'encolure', points: [tip, end] }, { role: 'milieu-col', points: [end, outer.at(-1)] }];
  const hem = { role: 'ourlet', points: [shift(start), ...ourlet] }, shoulder = find(devant.bords, 'epaule'), top = longueur(shoulder), inside = pointA(shoulder, top - EPAULE), foot = pointA(hem.points, PAREMENTURE), waist = [foot[0], neck[0][1]];
  const inner = Array.from({ length: 17 }, (_, k) => { const t = k / 16, u = 1 - t; return [0, 1].map((i) => u * u * waist[i] + 2 * u * t * [foot[0], (waist[1] + inside[1]) / 2][i] + t * t * inside[i]); });
  const middle = (closed[0] + closed[1]) / 2 - BAS, [left, right] = [pockets.off - pockets.width / 2, pockets.off + pockets.width / 2].map((x) => pose([x, pockets.at - BAS]));
  return {
    devant: [hem, ...devant.bords.filter((b) => !['ourlet', 'encolure'].includes(b.role)), ...gorge, { role: 'bord', points: bord }],
    parementure: [{ role: 'ourlet', points: troncon(hem.points, 0, PAREMENTURE) }, { role: 'arriere', marge: 0, points: [foot, ...inner] }, { role: 'epaule', points: troncon(shoulder, top - EPAULE, top) }, ...gorge, { role: 'bord', points: bord }],
    col: cran ? colTailleur(whole - cran * whole, (s) => lue(collet, 1 - s / whole) + pied * (1 - smoothstep(nape * 0.4, whole - cran * whole, s)), TOUR) : null,
    poche: [left, right], bouton: pose([0, middle]),
  };
}
