// Photos d'essai : une tenue ombrée, un mur en dégradé, du grain et un meuble. Toujours les mêmes, d'un essai à l'autre.
import { drawn, HIGH, maskOf, SCALE, SHAPES, WIDE } from './dessins.js';

/** Bruit régulier entre -1 et 1 (mulberry32). */
function grain(seed) {
  let a = seed;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1; };
}
const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
export const CABINET = box(76, 88, 96, 126);

/** @param {{ parts: { shape: number[][], fill: number[] }[], furniture?: boolean }} scene pièces de la tenue, de la première posée à la dernière */
export function photographed({ parts, furniture = true }) {
  const wall = (x, y) => [214 - x * 0.35 - y * 0.12, 206 - x * 0.35 - y * 0.12, 192 - x * 0.35 - y * 0.12], data = drawn(SHAPES.epaules, { fill: null, ink: null, paper: wall }), next = grain(7);
  const all = [...(furniture ? [{ shape: CABINET, fill: [34, 74, 52] }, { shape: box(0, 125, 100, 128), fill: [120, 88, 40] }] : []), ...parts];
  all.forEach(({ shape, fill }) => maskOf(shape).forEach((v, i) => { if (v) { const x = (i % WIDE) / SCALE, light = 1 + 0.2 * Math.sin(x * 0.9); data.set(fill.map((c) => c * light), 4 * i); } }));
  for (let i = 0; i < WIDE * HIGH; i++) { const g = next() * 7; for (let k = 0; k < 3; k++) data[4 * i + k] += g + next() * 2; }
  return data;
}
/** Point du papier, en pixels. */
export const touch = (x, y, on = true) => ({ x: Math.round(x * SCALE), y: Math.round(y * SCALE), on });
/** L'image telle que l'écran la donne à l'établi. */
export const image = (data) => ({ petit: { data, w: WIDE, h: HIGH }, grand: { data, w: WIDE, h: HIGH } });
