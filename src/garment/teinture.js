// Le dessin d'une étoffe, posé dans une image ordinaire. À l'écran, le nuanceur le lit dans la tuile ; un rendu ou un logiciel qui n'en a pas le trouve ici.
import { CanvasTexture, NoColorSpace, RepeatWrapping } from 'three';
import { reduced } from '../ui/loupe.js';
import { layoutOf } from './models.js';
import { isEtoffe, tintOf } from './etoffes.js';
import { weaveTexture } from './fabric.js';
import { weaveOf } from './tailoring.js';

const GRAIN = 2048, LEAST = 4, MEAN = 0.58; // côté de feuille où une tuile tombe sur un nombre entier de pixels, sa plus petite taille, et ombre moyenne d'une tuile

/** Côté d'une tuile sur une feuille, en pixels : entier, pour que la couleur et le relief restent l'un sur l'autre d'un bout à l'autre. @param {number} tile @param {number} sheet en mètres @param {number} across côté de l'image */
export const tileSize = (tile, sheet, across) => Math.max(LEAST, Math.round((GRAIN * tile) / sheet)) * Math.max(1, Math.round(across / GRAIN));

/**
 * Pixels d'une tuile réduite : seconde couleur et ombre des creux, à poser par-dessus la couleur du tissu.
 * @param {{ data: Uint8Array, width: number }} image @param {number} size @param {{ tint: string|null, grain: number }} look @returns {Uint8ClampedArray}
 */
export function dyeOf({ data, width }, size, { tint, grain }) {
  const out = new Uint8ClampedArray(size * size * 4), step = width / size, main = tint ? [1, 3, 5].map((k) => parseInt(tint.slice(k, k + 2), 16)) : [0, 0, 0];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const x0 = Math.floor(x * step), y0 = Math.floor(y * step), x1 = Math.max(x0 + 1, Math.floor((x + 1) * step)), y1 = Math.max(y0 + 1, Math.floor((y + 1) * step)); let shade = 0, share = 0;
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { shade += data[4 * (j * width + i) + 2]; share += data[4 * (j * width + i) + 3]; }
    const n = 255 * (x1 - x0) * (y1 - y0), dark = Math.max(0, (MEAN - shade / n) * grain * 2), cover = tint ? share / n : 0, alpha = cover + dark * (1 - cover);
    const to = 4 * ((size - 1 - y) * size + x); // la première rangée d'une tuile est en bas
    for (let k = 0; k < 3; k++) out[to + k] = alpha ? (main[k] * cover * (1 - dark)) / alpha : 0;
    out[to + 3] = 255 * alpha;
  }
  return out;
}

const RELIEF = 256; // côté de la tuile de relief d'une garniture, en pixels
/** L'armure d'un tissu en relief ordinaire, pour une garniture lue en mètres. @param {{ weave: string, tile: number, bump: number }} cloth @returns {CanvasTexture} */
export function reliefTile({ weave, tile, bump }) {
  const { data, width } = weaveTexture(weave).image, canvas = Object.assign(document.createElement('canvas'), { width: RELIEF, height: RELIEF }), ctx = canvas.getContext('2d'), image = ctx.createImageData(RELIEF, RELIEF), small = reduced(data, width, RELIEF);
  for (let y = 0; y < RELIEF; y++) for (let x = 0; x < RELIEF; x++) {
    const from = 4 * ((RELIEF - 1 - y) * RELIEF + x), n = [(small[from] / 127.5 - 1) * bump, (small[from + 1] / 127.5 - 1) * bump, 1], l = Math.hypot(...n);
    image.data.set([...n.map((v) => (v / l + 1) * 127.5), 255], 4 * (y * RELIEF + x));
  }
  ctx.putImageData(image, 0, 0);
  const texture = Object.assign(new CanvasTexture(canvas), { colorSpace: NoColorSpace, wrapS: RepeatWrapping, wrapT: RepeatWrapping, anisotropy: 8 });
  texture.repeat.set(1 / tile, 1 / tile);
  return texture;
}

/** Le patron peint, avec le dessin de son étoffe. Rend l'image reçue si la matière n'en a pas. @param {HTMLCanvasElement} canvas @param {object} design couleurs résolues */
export function dyed(canvas, design) {
  if (!isEtoffe(design.tissu) || !canvas.width) return canvas;
  const across = canvas.width, { weave, tile, grain } = weaveOf(design), size = tileSize(tile, layoutOf(design.type).size, across), make = (side) => Object.assign(document.createElement('canvas'), { width: side, height: side });
  const swatch = make(size), out = make(across), ctx = out.getContext('2d');
  swatch.getContext('2d').putImageData(new ImageData(dyeOf(weaveTexture(weave).image, size, { tint: tintOf(design), grain }), size, size), 0, 0);
  ctx.drawImage(canvas, 0, 0);
  // La feuille se lit de bas en haut : on part du bord inférieur.
  ctx.translate(0, across % size); ctx.fillStyle = ctx.createPattern(swatch, 'repeat'); ctx.fillRect(0, -size, across, across + size);
  return out;
}
