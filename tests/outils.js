// Lecture des pièces livrées et mesures communes aux tests.
import { readFileSync } from 'node:fs';
import { parseGeometry } from '../src/core/geometry.js';
import { setWeaves } from '../src/garment/fabric.js';
import { isLate, MODELS } from '../src/garment/models.js';

/** Fichier binaire rangé dans le projet. @param {string} path depuis la racine */
export const bytes = (path) => { const b = readFileSync(new URL(`../${path}`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
export const read = (path) => parseGeometry(bytes(path));
/** Ce que l'application charge, et ce que Blender a cousu et sculpté. */
export const geo = read('src/assets/geometrie.bin');
setWeaves(geo.weaves);
/** Tous les hauts, ceux du premier fichier et ceux que le vestiaire charge à la demande. */
export const garments = { ...geo.garments, ...Object.fromEntries(Object.keys(MODELS).filter(isLate).map((type) => [type, read(`src/assets/vestiaire/${type}.bin`)])) };
export const sewn = () => read('tools/couture/couture.bin');
export const sculpted = () => read('tools/mannequin/mannequin.bin');

export const at = (position, i) => [position[3 * i], position[3 * i + 1], position[3 * i + 2]];
export const all = (position) => Array.from({ length: position.length / 3 }, (_, i) => at(position, i));
export const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const CELL = 0.03;
/**
 * Distance d'un point à une surface, positive du côté de ses normales. Au-delà de trois centimètres, rend `null`.
 * @param {{ position: Float32Array, normal: Float32Array }} surface
 */
export function outside({ position, normal }) {
  const grid = new Map(), cell = (p) => p.map((v) => Math.floor(v / CELL));
  all(position).forEach((p, i) => { const k = cell(p).join(); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
  return (p) => {
    const [x, y, z] = cell(p);
    let near = -1, far = CELL;
    for (let i = x - 1; i <= x + 1; i++) for (let j = y - 1; j <= y + 1; j++) for (let k = z - 1; k <= z + 1; k++) {
      for (const n of grid.get(`${i},${j},${k}`) ?? []) { const d = gap(at(position, n), p); if (d < far) { far = d; near = n; } }
    }
    return near < 0 ? null : [0, 1, 2].reduce((s, k) => s + (p[k] - position[3 * near + k]) * normal[3 * near + k], 0);
  };
}
