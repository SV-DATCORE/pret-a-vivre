// La découpe posée sur la photo d'un tissu : un carré qu'on déplace, agrandit et redresse, sans jamais sortir de l'image.
import { clamp } from '../core/sdf.js';

/** Plus petite découpe, en part du plus petit bord de la photo. */
export const LEAST = 0.12;

/**
 * Garde une découpe dans sa photo : tournée, elle prend plus de place.
 * @param {{ x: number, y: number, share: number, lean: number }} frame milieu en parts de la photo, côté en part du plus petit bord, angle en degrés @param {{ w: number, h: number }} size
 * @returns {{ x: number, y: number, share: number, lean: number }}
 */
export function framed({ x, y, share, lean }, { w, h: tall }) {
  const a = (lean * Math.PI) / 180, wide = Math.abs(Math.cos(a)) + Math.abs(Math.sin(a)), least = Math.min(w, tall), kept = clamp(share, LEAST, 1 / wide), reach = (kept * least * wide) / 2;
  return { x: clamp(x, reach / w, 1 - reach / w), y: clamp(y, reach / tall, 1 - reach / tall), share: kept, lean };
}
/** Coins de la découpe, en pixels de la photo, depuis celui du haut à gauche. */
export function cornersOf({ x, y, share, lean }, { w, h: tall }) {
  const half = (share * Math.min(w, tall)) / 2, a = (lean * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [x * w + half * (i * c - j * s), y * tall + half * (i * s + j * c)]);
}
