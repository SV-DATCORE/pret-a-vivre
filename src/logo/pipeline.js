// Du fichier (ou du texte) au programme de broderie et à l'image d'impression.
import { CanvasTexture, LinearFilter, SRGBColorSpace } from 'three';
import { EMBLEMS } from '../collection.js';
import { FONTS } from '../config.js';
import { removeBackground, quantize } from './quantize.js';
import { stitchLogo } from './stitches.js';

const GRID = 320, PRINT = 1024, MARGIN = 0.03, MAX_BYTES = 8 * 1024 * 1024, MAX_PIXELS = 50e6, KEPT = 12;
const TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];

const canvasOf = (w, h = w) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const context = (c) => c.getContext('2d', { willReadFrequently: true });

export function checkFile(file) {
  if (!file) throw new Error('Aucun fichier reçu.');
  const svgByName = !file.type && /\.svg$/i.test(file.name);
  if (!TYPES.includes(file.type) && !svgByName) throw new Error('Ce format n’est pas lu ici. Essayez un PNG, un JPG ou un SVG.');
  if (file.size > MAX_BYTES) throw new Error('Ce fichier dépasse 8 Mo. Une version plus légère suffira largement.');
  // Sans type déclaré, le navigateur refuserait d'afficher le SVG.
  return svgByName ? new Blob([file], { type: 'image/svg+xml' }) : file;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Cette image n’a pas pu être ouverte. Essayez de l’exporter à nouveau en PNG.'));
    image.src = src;
  });
}

// Centre l'image dans un carré et la recadre sur ce qui est réellement dessiné.
function squareUp(source, width, height) {
  const draft = canvasOf(PRINT), ctx = context(draft), k = (PRINT * 0.96) / Math.max(width, height);
  ctx.drawImage(source, (PRINT - width * k) / 2, (PRINT - height * k) / 2, width * k, height * k);
  const raw = ctx.getImageData(0, 0, PRINT, PRINT);
  const bordered = width === height ? raw : ctx.getImageData(Math.ceil((PRINT - width * k) / 2) + 1, Math.ceil((PRINT - height * k) / 2) + 1, Math.floor(width * k) - 2, Math.floor(height * k) - 2);
  const clean = removeBackground(bordered.data, bordered.width, bordered.height);
  const cut = canvasOf(bordered.width, bordered.height);
  context(cut).putImageData(new ImageData(Uint8ClampedArray.from(clean), bordered.width, bordered.height), 0, 0);
  const box = bounds(clean, bordered.width, bordered.height);
  if (!box) throw new Error('Ce logo semble vide. Vérifiez qu’il n’est pas entièrement transparent.');
  const out = canvasOf(PRINT), fit = (PRINT * (1 - 2 * MARGIN)) / Math.max(box.w, box.h), o = context(out);
  o.imageSmoothingQuality = 'high';
  o.drawImage(cut, box.x, box.y, box.w, box.h, (PRINT - box.w * fit) / 2, (PRINT - box.h * fit) / 2, box.w * fit, box.h * fit);
  return out;
}

export function bounds(data, w, h) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > 40) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

async function drawText({ text, font, color }) {
  const face = FONTS.find((f) => f.id === font) ?? FONTS[0], size = 300, spec = `${face.weight ?? 400} ${size}px "${face.id}"`;
  await document.fonts.load(spec, text);
  const lines = text.trim().split(/\n/).slice(0, 2), canvas = canvasOf(2400, 1000), ctx = context(canvas);
  ctx.font = spec; ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const scale = Math.min(1, 2200 / Math.max(...lines.map((l) => ctx.measureText(l).width)));
  ctx.translate(1200, 500); ctx.scale(scale, scale);
  lines.forEach((l, i) => ctx.fillText(l, 0, (i - (lines.length - 1) / 2) * size * 0.98));
  return canvas;
}

function buildProgram(art) {
  const small = canvasOf(GRID), ctx = context(small);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(art, 0, 0, GRID, GRID);
  const { labels, palette } = quantize(ctx.getImageData(0, 0, GRID, GRID).data, GRID, GRID);
  return { ...stitchLogo({ labels, size: GRID, palette }), labels, palette };
}

const cache = new Map();
// `logo` : { kind: 'demo', id } | { kind: 'texte', text, font, color } | { kind: 'fichier', src, vector }
// Préparations gardées en mémoire, la plus anciennement servie part en premier.
export function prepareLogo(logo) {
  const key = JSON.stringify(logo), hit = cache.get(key);
  if (hit) { cache.delete(key); cache.set(key, hit); return hit; }
  const job = makeLogo(logo, key);
  cache.set(key, job);
  job.catch(() => { if (cache.get(key) === job) cache.delete(key); });
  if (cache.size > KEPT) {
    const [oldest, old] = cache.entries().next().value;
    cache.delete(oldest);
    old.then((ready) => ready.texture.dispose(), () => {});
  }
  return job;
}

async function makeLogo(logo, key) {
  let art;
  if (logo.kind === 'texte') { const c = await drawText(logo); art = squareUp(c, c.width, c.height); }
  else {
    const image = await loadImage(logo.kind === 'demo' ? EMBLEMS[logo.id].src : logo.src);
    // Un SVG se redessine à la taille voulue : seule une image en pixels peut être démesurée.
    if (!logo.vector && image.naturalWidth * image.naturalHeight > MAX_PIXELS) throw new Error('Cette image est trop grande. Réduisez-la à 5000 pixels de côté environ.');
    art = squareUp(image, image.naturalWidth || 800, image.naturalHeight || 800);
  }
  const program = buildProgram(art);
  if (!program.count) throw new Error('Aucune forme nette à broder dans ce logo. Essayez une version plus contrastée.');
  const texture = Object.assign(new CanvasTexture(art), { colorSpace: SRGBColorSpace, anisotropy: 8, minFilter: LinearFilter, generateMipmaps: false });
  return { key, art, program, texture };
}
