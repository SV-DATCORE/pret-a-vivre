// Le tissu du visiteur : un carreau tiré de sa photo, coupé à sa vraie taille dans les pièces qu'il choisit. L'image reste dans cette page et dans la mémoire du navigateur.
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import { CUT } from '../coupon/raccord.js';
import { clamp } from '../core/sdf.js';
import { ATLAS, SIZE } from './atlas.js';

/** Largeur réelle d'une découpe, en mètres : bornes et départ. */
export const WIDTH = { least: 0.03, most: 1.4, first: 0.25 };
const WHOLE = 256, KEPT = 8; // un carreau minuscule est peint plusieurs fois avant d'être répété : l'arrondi au pixel ne se voit plus ; carreaux réduits gardés

const bolts = new Map(), swatches = new Map(), collars = new WeakMap();
/** Déroule un tissu. Il vit autant que la page : « Annuler » peut le ramener. @param {string} id @param {HTMLCanvasElement} tile carreau, à l'échelle d'une découpe de `CUT` pixels */
export const unroll = (id, tile) => { bolts.set(id, tile); };
export const boltOf = (id) => bolts.get(id) ?? null;

/** Le coupon d'une pièce, `null` si elle est teinte au fil. @param {{ coupon?: { sur: string[] } }} design @param {'haut'|'bas'|'veste'} [piece] celle que décrit `design` par défaut @returns {{ id?: string, teinte: string, large: number, sur: string[] }|null} */
export const couponOf = ({ coupon }, piece = 'haut') => (coupon?.sur.includes(piece) ? coupon : null);
/** Le même coupon, vu par une pièce qu'on habille seule : elle est alors le « haut » de sa propre tenue. */
export const couponFor = (design, piece) => { const own = couponOf(design, piece); return own ? { ...own, sur: ['haut'] } : undefined; };

/** Le carreau à sa taille sur une feuille. @param {number} across côté de l'image peinte, en pixels @param {number} sheet le même, en mètres */
function swatchOf({ id, large }, across, sheet) {
  const bolt = boltOf(id), key = [id, large, across, sheet].join(); if (!bolt) return null;
  if (swatches.has(key)) return swatches.get(key);
  const scale = ((clamp(large, WIDTH.least, WIDTH.most) / CUT) * across) / sheet, [w, h] = [bolt.width, bolt.height].map((side) => side * scale), [nx, ny] = [w, h].map((side) => Math.max(1, Math.ceil(WHOLE / side)));
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(2, Math.round(w * nx)), height: Math.max(2, Math.round(h * ny)) }), ctx = canvas.getContext('2d'), [dx, dy] = [canvas.width / nx, canvas.height / ny];
  ctx.imageSmoothingQuality = 'high';
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) ctx.drawImage(bolt, x * dx, y * dy, dx, dy);
  swatches.set(key, canvas); if (swatches.size > KEPT) swatches.delete(swatches.keys().next().value);
  return canvas;
}

/** De quoi remplir une pièce avec son coupon. Sans l'image (création reçue par un lien), la pièce prend sa teinte. @param {CanvasRenderingContext2D} ctx @returns {CanvasPattern|null} */
export function couponFill(ctx, design, sheet, across = SIZE) {
  const coupon = couponOf(design), swatch = coupon && swatchOf(coupon, across, sheet);
  return swatch ? ctx.createPattern(swatch, 'repeat') : null;
}

const AROUND = 0.004; // tissu pris autour d'une pièce retournée, en part de la feuille : la moitié du jour laissé entre deux pièces
/**
 * Morceaux rangés à l'envers sur leur feuille, comme la seconde jambe d'un pantalon : un motif y serait vu dans un miroir.
 * @param {{ uv?: Float32Array, index: Uint32Array, simTris: Uint32Array }} geo @returns {number[][]} `[u0, v0, u1, v1]` de chacun
 */
export function mirroredOf({ uv, index, simTris }) {
  if (!uv) return [];
  const root = Int32Array.from({ length: uv.length / 2 }, (_, i) => i), top = (i) => { while (root[i] !== i) { root[i] = root[root[i]]; i = root[i]; } return i; }, boxes = new Map();
  for (let t = 0; t < simTris.length; t += 3) { const a = top(index[t]); root[top(index[t + 1])] = a; root[top(index[t + 2])] = a; }
  for (let t = 0; t < simTris.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => [uv[2 * index[t + k]], uv[2 * index[t + k] + 1]]), key = top(index[t]), box = boxes.get(key) ?? { area: 0, at: [Infinity, Infinity, -Infinity, -Infinity] };
    boxes.set(key, { area: box.area + (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), at: box.at.map((v, k) => (k < 2 ? Math.min(v, a[k], b[k], c[k]) : Math.max(v, a[k - 2], b[k - 2], c[k - 2]))) });
  }
  return [...boxes.values()].filter(({ area }) => area < 0).map(({ at: [u0, v0, u1, v1] }) => [u0 - AROUND, v0 - AROUND, u1 + AROUND, v1 + AROUND]);
}
/** Retourne le tissu sous ces morceaux, pour que son motif se lise partout à l'endroit. @param {CanvasRenderingContext2D} ctx déjà réglé sur le tissu */
export function turnOver(ctx, boxes, across = SIZE) {
  for (const [u0, v0, u1, v1] of boxes) {
    const [x, y, w, h] = [u0 * across, (1 - v1) * across, (u1 - u0) * across, (v1 - v0) * across];
    ctx.save(); ctx.setTransform(-1, 0, 0, 1, 2 * x + w, 0); ctx.fillRect(x, y, w, h); ctx.restore();
  }
}

/** Une feuille entière de ce tissu, pour un col : il se déplie hors du patron, là où rien n'est peint, toujours à l'échelle de la feuille des hauts. @returns {HTMLCanvasElement|null} */
export function couponSheet(design, sheet = ATLAS, size = SIZE) {
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size }), ctx = canvas.getContext('2d'), fill = couponFill(ctx, design, sheet, size);
  if (!fill) return null;
  ctx.fillStyle = fill; ctx.fillRect(0, 0, size, size);
  return canvas;
}

/** Coupe aussi le col dans le coupon, ou lui rend son tissu uni. @param {object} material matière du col ; un bord-côte n'a pas d'image, il reste uni @param {object} design couleurs résolues @param {boolean} plain le col a sa propre couleur @returns {boolean} le col est-il coupé dans le coupon ? */
export function clothCollar(material, design, plain = false) {
  if (!material.map) return false;
  const coupon = plain ? null : couponOf(design), key = coupon && boltOf(coupon.id) ? [coupon.id, coupon.large].join() : '', worn = collars.get(material);
  if ((worn?.key ?? '') === key) return Boolean(key);
  const before = worn?.plain ?? material.map;
  worn?.map.dispose(); collars.delete(material); material.map = before;
  if (!key) return false;
  material.map = Object.assign(new CanvasTexture(couponSheet(design)), { colorSpace: SRGBColorSpace, wrapS: RepeatWrapping, wrapT: RepeatWrapping, anisotropy: 8 });
  collars.set(material, { key, map: material.map, plain: before });
  return true;
}
