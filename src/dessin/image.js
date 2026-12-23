// Ouvre l'image d'un visiteur sur son appareil : elle est vérifiée, redressée, puis réduite aux deux tailles que lit l'établi.
const TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/avif', 'image/gif', 'image/bmp', 'image/svg+xml', 'image/heic', 'image/heif'];
export const ACCEPTS = [...TYPES, '.svg', '.heic'].join(',');
const MAX_BYTES = 30 * 1024 * 1024, MAX_PIXELS = 1e8, SMALL = 560, LARGE = 1400, LEAST = 120, THUMB = 340;

/** Vérifie le fichier avant de l'ouvrir. @param {File} file @returns {Blob} */
export function checkDrawing(file) {
  if (!file) throw new Error('Aucune image reçue.');
  const svg = /\.svg$/i.test(file.name ?? '') && !file.type;
  if (!svg && file.type && !TYPES.includes(file.type)) throw new Error('Ce fichier n’est pas une image. Prenez une photo du dessin, ou exportez-le en JPG ou en PNG.');
  if (file.size > MAX_BYTES) throw new Error('Cette image dépasse 30 Mo. Une version plus légère donnera le même vêtement.');
  return svg ? new Blob([file], { type: 'image/svg+xml' }) : file;
}

/** Une image légère peut cacher une surface énorme, qui viderait la mémoire d'un téléphone. */
export function checkSize(width, height) {
  if (Math.max(width, height) < LEAST) throw new Error('Cette image est trop petite pour qu’on y lise une coupe. Il faut au moins 120 pixels de haut.');
  if (width * height > MAX_PIXELS) throw new Error('Cette image a trop de pixels. Une version plus petite donnera le même vêtement.');
}

/** Tailles de travail : le grand côté ramené à `most`, sans jamais agrandir une photo. */
export const fitted = (width, height, most, stretch = false) => { const k = most / Math.max(width, height), s = stretch ? k : Math.min(1, k); return { w: Math.max(1, Math.round(width * s)), h: Math.max(1, Math.round(height * s)) }; };

const TIGHT = 0.62, MARGIN = 0.1; // sous cette part de l'image, on s'approche ; air laissé autour
/** Recadrage qui rapproche une tenue trop petite dans son image, `null` si elle l'occupe déjà bien. @param {number[]} box ce qu'on a trouvé, en parts de l'image @param {number} shape largeur de l'image pour une hauteur de un */
export function closer([x0, y0, x1, y1], shape) {
  const tall = Math.max(y1 - y0, (x1 - x0) * shape), most = Math.max(1, shape);
  if (tall / most > TIGHT) return null;
  const air = tall * MARGIN;
  return [Math.max(0, x0 - air / shape), Math.max(0, y0 - air), Math.min(1, x1 + air / shape), Math.min(1, y1 + air)];
}

function opened(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Cette image n’a pas pu être ouverte. Une photo HEIC doit d’abord être enregistrée en JPG.'));
    image.src = src;
  });
}

function drawn(source, { w, h }, [x, y, sw, sh]) {
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }), ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high'; ctx.drawImage(source, x, y, sw, sh, 0, 0, w, h);
  return canvas;
}
function pixels(canvas) {
  try { return { data: canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data, w: canvas.width, h: canvas.height }; }
  catch (cause) { throw new Error('Le navigateur refuse de lire ce fichier, sans doute à cause d’un contenu protégé. Enregistrez-le en PNG, puis réessayez.', { cause }); }
}

/**
 * @param {File|Blob} file @param {number[]} [frame] partie à garder, `[gauche, haut, droite, bas]` en parts de l'image
 * @returns {Promise<{ petit: object, grand: object, vue: HTMLCanvasElement, vignette: string }>} `vue` : l'image à montrer ; `vignette` : son rappel, en petit
 */
export async function openDrawing(file, frame = [0, 0, 1, 1]) {
  const blob = checkDrawing(file), src = URL.createObjectURL(blob);
  try {
    const image = await opened(src), vector = blob.type === 'image/svg+xml', width = image.naturalWidth || SMALL, height = image.naturalHeight || SMALL;
    if (!vector) checkSize(width, height);
    const [x0, y0, x1, y1] = frame, part = [x0 * width, y0 * height, (x1 - x0) * width, (y1 - y0) * height], vue = drawn(image, fitted(part[2], part[3], LARGE, vector), part), whole = [0, 0, vue.width, vue.height];
    const petit = drawn(vue, fitted(vue.width, vue.height, SMALL), whole), small = drawn(vue, fitted(vue.width, vue.height, THUMB), whole);
    return { petit: pixels(petit), grand: pixels(vue), vue, vignette: small.toDataURL('image/png') };
  } finally { URL.revokeObjectURL(src); }
}
