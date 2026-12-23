// Un logo importé, réduit à ses points de broderie pour tenir dans un lien, puis redessiné à l'arrivée.
import { clamp } from '../core/sdf.js';

/** Côtés possibles de la grille, du plus fin au plus léger. */
export const GRIDS = [320, 200, 128];
const MOST_COLORS = 8, HEAD = 3;
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hex = (bytes) => `#${[...bytes].map((v) => v.toString(16).padStart(2, '0')).join('')}`;

/** @param {{ labels: Uint8Array, size: number, palette: string[] }} art 0 : vide, puis une valeur par couleur @param {number} grid @returns {Uint8Array} */
export function packArt({ labels, size, palette }, grid) {
  const pick = (i) => Math.floor(((i + 0.5) * size) / grid);
  const points = Uint8Array.from({ length: grid * grid }, (_, i) => labels[pick(Math.floor(i / grid)) * size + pick(i % grid)]);
  return Uint8Array.from([grid >> 8, grid & 255, palette.length, ...palette.flatMap(rgb), ...points]);
}

/** L'inverse. Lève une erreur si une seule valeur ne colle pas. */
export function unpackArt(bytes) {
  const size = (bytes[0] << 8) | bytes[1], colors = bytes[2], start = HEAD + colors * 3;
  if (!GRIDS.includes(size) || !(colors >= 1 && colors <= MOST_COLORS) || bytes.length !== start + size * size) throw new Error('Griffe illisible.');
  const labels = bytes.slice(start);
  if (labels.some((v) => v > colors) || !labels.some(Boolean)) throw new Error('Griffe illisible.');
  return { size, labels, palette: Array.from({ length: colors }, (_, k) => hex(bytes.subarray(HEAD + k * 3, HEAD + k * 3 + 3))) };
}

// Adoucit un masque sur ses voisins : sans cela, l'agrandissement garderait les marches de la grille.
function soften(mask, n) {
  const pass = (from, step, edge) => from.map((v, i) => { const [a, b] = edge(i); return (v * 2 + (a ? from[i - step] : 0) + (b ? from[i + step] : 0)) / 4; });
  return pass(pass(mask, 1, (i) => [i % n > 0, i % n < n - 1]), n, (i) => [i >= n, i < n * (n - 1)]);
}

/** Redessine la griffe en grand, contours lissés. @returns {{ data: Uint8ClampedArray, size: number }} image RVBA */
export function enlarge({ labels, size: n, palette }, size) {
  const colors = palette.map(rgb), masks = [0, ...palette.map((_, k) => k + 1)].map((k) => soften(Float32Array.from(labels, (v) => (v === k ? 1 : 0)), n));
  const data = new Uint8ClampedArray(size * size * 4), sharp = (2 * size) / n, last = n - 1;
  const spots = Array.from({ length: size }, (_, i) => { const s = clamp(((i + 0.5) * n) / size - 0.5, 0, last), low = Math.min(last - 1, Math.floor(s)); return [low, s - low]; });
  const read = (mask, i, fx, fy) => (mask[i] * (1 - fx) + mask[i + 1] * fx) * (1 - fy) + (mask[i + n] * (1 - fx) + mask[i + n + 1] * fx) * fy;
  spots.forEach(([y, fy], Y) => spots.forEach(([x, fx], X) => {
    const i = y * n + x, empty = read(masks[0], i, fx, fy), alpha = clamp((0.5 - empty) * sharp + 0.5, 0, 1);
    if (alpha <= 0) return;
    let best = 0, most = -1;
    for (let k = 1; k < masks.length; k++) { const v = read(masks[k], i, fx, fy); if (v > most) { most = v; best = k - 1; } }
    data.set([...colors[best], alpha * 255], (Y * size + X) * 4);
  }));
  return { data, size };
}

/** Empreinte d'une griffe : deux fichiers qui se brodent pareil ont la même. */
export function markOf({ labels, palette }) {
  let mark = 2166136261;
  for (const v of labels) mark = Math.imul(mark ^ v, 16777619);
  return `${(mark >>> 0).toString(36)}-${palette.join('')}`;
}
