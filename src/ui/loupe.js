// Un échantillon d'étoffe vu au compte-fils : la tuile de Blender, éclairée de biais dans les couleurs de la pièce.
const LIGHT = [-0.42, 0.52, 0.74], AMBIENT = 0.34;

/** Réduit une tuile en moyennant ses quatre valeurs. @param {Uint8Array} image @param {number} side @param {number} size @returns {Uint8Array} */
export function reduced(image, side, size) {
  const out = new Uint8Array(size * size * 4), step = side / size;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const x0 = Math.floor(x * step), y0 = Math.floor(y * step), x1 = Math.max(x0 + 1, Math.floor((x + 1) * step)), y1 = Math.max(y0 + 1, Math.floor((y + 1) * step)), sum = [0, 0, 0, 0];
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) for (let k = 0; k < 4; k++) sum[k] += image[4 * (j * side + i) + k];
    for (let k = 0; k < 4; k++) out[4 * (y * size + x) + k] = Math.round(sum[k] / ((x1 - x0) * (y1 - y0)));
  }
  return out;
}

const channels = (hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
/**
 * Pixels d'un échantillon éclairé.
 * @param {Uint8Array} tile normale (x, y), ombre et part de seconde couleur, première rangée en bas @param {number} size côté, en pixels
 * @param {{ corps: string, tint?: string|null, shine?: number }} look couleurs, et force du reflet de 0 à 1 @returns {Uint8ClampedArray}
 */
export function lit(tile, size, { corps, tint = null, shine = 0.2 }) {
  const out = new Uint8ClampedArray(size * size * 4), main = channels(corps), other = channels(tint ?? corps);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const from = 4 * ((size - 1 - y) * size + x), to = 4 * (y * size + x), nx = tile[from] / 127.5 - 1, ny = tile[from + 1] / 127.5 - 1, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    const facing = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]), shade = (AMBIENT + facing * (1.32 - AMBIENT)) * (1 + (tile[from + 2] / 255 - 0.58) * 0.8), glint = 255 * shine * facing ** 18, share = tint ? tile[from + 3] / 255 : 0;
    for (let k = 0; k < 3; k++) out[to + k] = (main[k] + (other[k] - main[k]) * share) * shade + glint;
    out[to + 3] = 255;
  }
  return out;
}
