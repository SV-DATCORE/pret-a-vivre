// Les images du visiteur : son logo, rangé tel qu'on le brode et redessiné quand il arrive par un lien, et le carreau de son tissu, qui ne voyage jamais.
import { prepareLogo } from '../logo/pipeline.js';
import { CUT } from '../coupon/raccord.js';
import { boltOf, unroll } from '../garment/coupon.js';
import { enlarge } from './griffe.js';

const SIDE = 1024, QUALITY = 0.95;
const blobOf = (canvas, type, quality) => new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Cette image n’a pas pu être gardée.'))), type, quality));

const TILE_QUALITY = 0.9;
const decoded = (file) => new Promise((resolve, reject) => {
  const src = URL.createObjectURL(file), image = new Image(), end = (done) => () => { URL.revokeObjectURL(src); done(); };
  image.onload = end(() => resolve(image)); image.onerror = end(() => reject(new Error('Ce tissu n’a pas pu être relu.'))); image.src = src;
});

export const files = {
  /** Le carreau d'un tissu photographié. @param {string} id @returns {Promise<Blob|null>} `null` s'il n'est plus déroulé */
  saveCloth: async (id) => { const tile = boltOf(id); return tile && blobOf(tile, 'image/webp', TILE_QUALITY); },
  /** Le déroule de nouveau. @param {string} id @param {Blob} file */
  async openCloth(id, file) {
    if (boltOf(id)) return;
    const image = await decoded(file), { naturalWidth: w, naturalHeight: h } = image;
    if (!w || !h || Math.max(w, h) > CUT) throw new Error('Ce tissu n’a pas pu être relu.');
    const tile = Object.assign(document.createElement('canvas'), { width: w, height: h }); tile.getContext('2d').drawImage(image, 0, 0); unroll(id, tile);
  },
  /** Le logo détouré et recadré, bien plus léger que le fichier d'origine. */
  save: async (logo) => blobOf((await prepareLogo(logo)).art, 'image/webp', QUALITY),
  // L'adresse vit autant que la page : « Annuler » peut ramener ce logo.
  open: (file) => URL.createObjectURL(file),
  paint(art) {
    const { data, size } = enlarge(art, SIDE), canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
    canvas.getContext('2d').putImageData(new ImageData(data, size, size), 0, 0);
    return blobOf(canvas, 'image/png');
  },
};
