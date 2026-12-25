// Une tenue dessinée en une ligne de la mémoire : sa coupe en un bloc, ses images en fichiers, et la recette pour la retailler.
import { parseGeometry, writeGeometry } from '../core/geometry.js';

const CLOTH = 0.95, PICTURE = 0.9, HEAVY = 4 * 1024 * 1024, SOURCE = 2800; // qualités d'image ; poids au-delà duquel le dessin d'origine est réduit, et son plus grand côté alors, en pixels
const BROKEN = 'Cette tenue dessinée n’a pas pu être relue.';

const canvasOf = (width, height) => Object.assign(document.createElement('canvas'), { width, height });
const blobOf = (canvas, quality) => new Promise((resolve, reject) => { canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Cette image n’a pas pu être gardée.'))), 'image/webp', quality); });
const imageOf = (file) => new Promise((resolve, reject) => {
  const src = URL.createObjectURL(file), image = new Image(), end = (done) => () => { URL.revokeObjectURL(src); done(); };
  image.onload = end(() => resolve(image)); image.onerror = end(() => reject(new Error(BROKEN))); image.src = src;
});
/** L'image d'un fichier, sur une toile qu'on relit souvent. */
async function canvasFrom(file) {
  const image = await imageOf(file), canvas = canvasOf(image.naturalWidth, image.naturalHeight);
  canvas.getContext('2d', { willReadFrequently: true }).drawImage(image, 0, 0);
  return canvas;
}

/** Le dessin d'origine tel qu'il est, ou réduit s'il est lourd : une photo de téléphone pèse souvent plus que toute la tenue. @param {Blob} file */
export async function lighter(file) {
  if (file.size <= HEAVY) return file;
  const image = await imageOf(file), k = Math.min(1, SOURCE / Math.max(image.naturalWidth, image.naturalHeight)), canvas = canvasOf(Math.round(image.naturalWidth * k), Math.round(image.naturalHeight * k)), ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high'; ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return blobOf(canvas, CLOTH);
}

/** La coupe se tient-elle ? Un indice hors du tissu ferait planter la carte graphique. @param {object} geo */
export function soundGeo(geo) {
  const { position, uv, index, simIndex, simTris } = geo ?? {};
  if (![position, uv].every((a) => a instanceof Float32Array) || ![index, simIndex, simTris].every((a) => a instanceof Uint32Array || a instanceof Uint16Array)) return false;
  const points = position.length / 3, corners = uv.length / 2, under = (list, most) => list.every((v) => v < most);
  return Number.isInteger(points) && points > 0 && simIndex.length === corners && position.every(Number.isFinite) && under(index, corners) && under(simIndex, points) && under(simTris, points);
}

export const codec = {
  /** @param {{ geo: object, model: { feuille: HTMLCanvasElement, planche: HTMLCanvasElement, vignette: string }, coupe: { plat: object, mask: Uint8Array, wide: number, view: HTMLCanvasElement }, recette: object }} piece */
  async pack({ geo, model, coupe: { view, ...coupe }, recette }) {
    const [feuille, planche, vue, image, dos] = await Promise.all([blobOf(model.feuille, CLOTH), blobOf(model.planche, PICTURE), blobOf(view, PICTURE), lighter(recette.image), recette.dos ? lighter(recette.dos) : null]);
    return { corps: writeGeometry({ geo, coupe }).buffer, feuille, planche, vue, vignette: model.vignette, recette: { ...recette, image, dos } };
  },
  /** @returns {Promise<{ geo: object, images: object, coupe: object, recette: object }>} `images` : ce qui manquait à sa fiche (patron.js) */
  async unpack({ corps, feuille, planche, vue, vignette, recette }) {
    const { geo, coupe } = parseGeometry(corps);
    if (!soundGeo(geo)) throw new Error(BROKEN);
    const [sheet, board, view] = await Promise.all([feuille, planche, vue].map(canvasFrom));
    return { geo, images: { feuille: sheet, planche: board, vignette }, coupe: { ...coupe, view }, recette };
  },
};
