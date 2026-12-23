// Enregistrement des fichiers et plateau de tournage commun aux exports.
import { NAME, SIGNATURE } from '../config.js';

const REST = 0.05, STEP = 1 / 60;
export const slug = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'creation';
export const breathe = () => new Promise((r) => setTimeout(r, 0));

export function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob), a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export const toBlob = (canvas) => new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('L’image n’a pas pu être enregistrée.'))), 'image/png'));

// Laisse le tissu et la lumière se poser avant de filmer. L'attitude vient d'être prise d'un coup : le tissu, s'il y en a un sur le plateau, y est d'abord reposé.
export async function settle(studio, seconds) {
  studio.repose?.();
  const frames = Math.round(seconds / STEP);
  for (let i = 0; i < frames; i++) { studio.advance(STEP); if (i % Math.round(REST / STEP) === 0) await breathe(); }
}

// Redimensionne le rendu le temps d'un tournage, puis remet l'écran comme avant.
export async function onSet(studio, { w, h, shot }, work) {
  const { renderer } = studio, before = { ...studio.size() }, ratio = renderer.getPixelRatio();
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }), ctx = canvas.getContext('2d');
  try {
    studio.rig.film({ w, h, shot });
    renderer.setPixelRatio(1); renderer.setSize(w, h, false);
    return await work({
      canvas,
      // Photographie la scène et y pose la signature.
      shoot(draw = studio.render) { draw(); ctx.drawImage(renderer.domElement, 0, 0, w, h); sign(ctx, w, h); return canvas; },
    });
  } finally {
    studio.rig.film(null);
    studio.resize(before.w, before.h, ratio);
  }
}

function sign(ctx, w, h) {
  const size = Math.round(w * 0.021), m = Math.round(w * 0.04);
  ctx.save();
  ctx.fillStyle = '#ffffff'; ctx.shadowColor = 'rgba(6,36,58,.55)'; ctx.shadowBlur = size * 0.6;
  ctx.textBaseline = 'alphabetic';
  ctx.font = `300 ${Math.round(size * 2.3)}px "Big Shoulders Display Variable"`; ctx.textAlign = 'left'; ctx.fillText(NAME.toUpperCase(), m, h - m);
  ctx.font = `600 ${size}px "Archivo Variable"`; ctx.textAlign = 'right'; ctx.fillText(SIGNATURE, w - m, h - m);
  ctx.restore();
}
