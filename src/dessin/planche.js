// Le dessin redressé aux mesures du mannequin : de quoi le poser sur la 3D, épaules sur épaules et ourlet sur ourlet.
import { through } from './fiche.js';

/** Taille de la planche, en mètres : la carrure bras ouverts, et du sol au-dessus de la tête. */
export const PLANCHE = { w: 1.24, h: 1.96 };
const FINE = 480; // pixels par mètre

/**
 * Bandes à recopier du dessin vers la planche. Entre deux repères, le dessin est étiré d'un seul tenant.
 * @param {{ k: number, axe: number, lignes: number[][] }} calage mètres par pixel, milieu de la tenue, et `[hauteur, ligne]` de l'ourlet, de la taille et du haut
 * @returns {{ from: number[], to: number[] }[]} rectangles `[x, y, largeur, hauteur]`, en pixels du dessin et en mètres depuis le coin haut gauche
 */
export function bandsOf({ k, axe, lignes }) {
  const row = through(lignes), knots = [0, ...lignes.map(([y]) => y), PLANCHE.h].filter((y, i, all) => i === 0 || y > all[i - 1]);
  return knots.slice(1).map((high, i) => {
    const low = knots[i], top = PLANCHE.h - high, under = PLANCHE.h - low, wide = PLANCHE.w / k;
    return { from: [axe - wide / 2, row(high), wide, row(low) - row(high)], to: [0, top, PLANCHE.w, under - top] };
  });
}

/** Couleur moyenne du tour de l'image : le papier se prolonge là où le dessin s'arrête. */
function paperOf(ctx, w, h) {
  const { data } = ctx.getImageData(0, 0, w, h), sum = [0, 0, 0];
  let n = 0;
  for (let x = 0; x < w; x += 3) for (const y of [0, h - 1]) { const i = 4 * (y * w + x), a = data[i + 3] / 255; for (let c = 0; c < 3; c++) sum[c] += data[i + c] * a + 255 * (1 - a); n++; }
  return `rgb(${sum.map((v) => Math.round(v / n)).join(' ')})`;
}

/**
 * @param {HTMLCanvasElement} vue l'image importée @param {{ k: number, axe: number, lignes: number[][] }} calage mesuré sur l'image lue par l'établi @param {number} ratio pixels de `vue` pour un pixel de cette image
 * @returns {HTMLCanvasElement}
 */
export function drawPlanche(vue, calage, ratio) {
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(PLANCHE.w * FINE), height: Math.round(PLANCHE.h * FINE) }), ctx = canvas.getContext('2d');
  ctx.fillStyle = paperOf(vue.getContext('2d'), vue.width, vue.height); ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.imageSmoothingQuality = 'high';
  for (const { from, to } of bandsOf(calage)) {
    // Hors de l'image il n'y a rien à copier : on rogne la bande des deux côtés, à la même proportion.
    const [sx, sy, sw, sh] = from.map((v) => v * ratio), [dx, dy, dw, dh] = to.map((v) => v * FINE), x0 = Math.max(0, sx), x1 = Math.min(vue.width, sx + sw), y0 = Math.max(0, sy), y1 = Math.min(vue.height, sy + sh);
    if (x1 > x0 && y1 > y0) ctx.drawImage(vue, x0, y0, x1 - x0, y1 - y0, dx + ((x0 - sx) / sw) * dw, dy + ((y0 - sy) / sh) * dh, ((x1 - x0) / sw) * dw, ((y1 - y0) / sh) * dh + 0.6);
  }
  return canvas;
}
