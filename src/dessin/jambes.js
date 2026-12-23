// Une tenue avec un pantalon ou un short : on coupe le haut du dessin, et le bas de l'atelier prend sa couleur.
import { distance, hexToRgb, rgbToHex } from '../core/color.js';
import { runAt } from './contour.js';

const LEGS = 0.24, GAP = 0.006; // hauteur minimale des deux jambes et jour qui les sépare, en parts de la tenue
const CLOSED = 0.12; // part de la tenue où le haut de l'entrejambe peut rester caché
const EVEN = 1.9, KIN = 55; // les deux jambes se ressemblent ; écart de couleur sous lequel le haut et le bas ne font qu'un
const SHORT = 0.42; // jambes plus courtes que cette part du buste, du col à l'entrejambe : un short
const SHOES = 0.12; // hauteur de souliers pris avec la tenue
const LEAST = 0.28; // le haut garde au moins cette part de la hauteur jusqu'à l'entrejambe

/** Couleur moyenne d'une tranche de la tenue. */
const tone = (data, w, y, [a, b]) => { const sum = [0, 0, 0]; for (let x = a; x <= b; x++) for (let k = 0; k < 3; k++) sum[k] += data[4 * (y * w + x) + k]; return sum.map((v) => v / (b - a + 1)); };
const middle = (list) => [0, 1, 2].map((k) => [...list].map((c) => c[k]).sort((a, b) => a - b)[Math.floor(list.length / 2)]);

/** Tronçons d'une ligne du masque, de gauche à droite. */
function runsOf(mask, w, y, x0, x1) {
  const out = [];
  for (let x = x0; x <= x1; x++) if (mask[y * w + x]) { const [a, b] = runAt(mask, w, y, x); out.push([a, b]); x = b; }
  return out;
}
/** Les deux tronçons voisins dont le jour est le plus près du milieu : quelqu'un qui pose n'a pas les jambes bien au centre. */
const around = (runs, axis) => runs.slice(1).map((right, i) => [runs[i], right]).sort(([a, b], [c, d]) => Math.abs((a[1] + b[0]) / 2 - axis) - Math.abs((c[1] + d[0]) / 2 - axis))[0] ?? [];

/**
 * Cherche deux jambes sous la tenue.
 * @param {Uint8Array} mask la tenue seule @param {Uint8ClampedArray} data image RVBA @param {number} axis milieu de la tenue
 * @returns {{ fourche: number, taille: number, fin: number, court: boolean, hex: string, uni: boolean } | null} hauteurs en pixels ;
 *   `taille` : haut du pantalon ; `court` : un short ; `uni` : même couleur que le haut
 */
export function jambesOf(mask, data, w, [x0, y0, x1, y1], axis) {
  const tall = y1 - y0; let rows = [];
  for (let y = y1; y > y0 + tall * 0.25; y--) {
    const [left, right] = around(runsOf(mask, w, y, x0, x1), axis);
    const apart = left && right && right[0] - left[1] > tall * GAP, even = apart && Math.max(left[1] - left[0], right[1] - right[0]) + 1 < EVEN * (Math.min(left[1] - left[0], right[1] - right[0]) + 1);
    // Deux souliers écartés ne font pas des jambes : on repart de plus haut.
    if (!even && rows.length && y < rows.at(-1).y - tall * 0.02) { if (rows.length >= tall * LEGS) break; rows = []; }
    if (even && left[1] < axis + tall * 0.04 && right[0] > axis - tall * 0.04) rows = [...rows, { y, left, right }];
  }
  // Tout en haut, le jour est plus mince qu'un pixel : on le prolonge jusqu'où il se ferme.
  const gap = ({ left, right }) => right[0] - left[1] - 1, last = rows.at(-1), low = rows[Math.floor(rows.length * 0.3)], slope = last && (gap(low) - gap(last)) / Math.max(1, low.y - last.y);
  const fourche = last && Math.round(last.y - Math.min(tall * CLOSED, slope > 0.01 ? gap(last) / slope : 0));
  if (!rows.length || rows.length < tall * LEGS || rows[0].y < y1 - tall * SHOES) return null;
  const hue = middle(rows.map(({ y, left }) => tone(data, w, y, left))), same = (y) => { const run = runAt(mask, w, y, axis, Math.round(tall * 0.02)); return !run || distance(tone(data, w, y, run), hue) < KIN; };
  // On remonte depuis la dernière ligne sûre : la hauteur de l'entrejambe n'est qu'une estimation.
  let taille = last.y, away = 0;
  for (let y = last.y; y > y0 + (fourche - y0) * LEAST && away < tall * 0.02; y--) if (same(y)) { taille = y; away = 0; } else away++;
  const uni = away === 0;
  // D'une seule couleur, rien ne dit où finit le haut : on le coupe aux hanches.
  return { fourche, taille: uni ? Math.round(y0 + (fourche - y0) * 0.86) : Math.round(taille - tall * 0.006), fin: rows[0].y, court: rows[0].y - fourche < (fourche - y0) * SHORT, hex: rgbToHex(hue), uni };
}
