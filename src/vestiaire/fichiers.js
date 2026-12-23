// Les images des logos importés : rangées telles qu'on les brode, redessinées quand elles arrivent par un lien.
import { prepareLogo } from '../logo/pipeline.js';
import { enlarge } from './griffe.js';

const SIDE = 1024, QUALITY = 0.95;
const blobOf = (canvas, type, quality) => new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Ce logo n’a pas pu être gardé.'))), type, quality));

export const files = {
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
