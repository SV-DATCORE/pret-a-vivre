// Du fichier au fil : contrôle du fichier, couleurs, points, et petits réglages des sorties.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { slug, toBlob } from '../src/export/files.js';
import { planAt, VIDEO } from '../src/export/video.js';
import { bounds, checkFile } from '../src/logo/pipeline.js';
import { quantize, removeBackground } from '../src/logo/quantize.js';
import { contours, realStitchCount, STITCH_FIELDS, stitchLogo } from '../src/logo/stitches.js';
import { nextRatio } from '../src/ui/frame-loop.js';
import { eyeFromFace } from '../src/ui/window-mode.js';

const SIZE = 64;
// Image d'essai : un disque rouge et un carré bleu sur fond uni.
const picture = (bg = [255, 255, 255, 255]) => Uint8ClampedArray.from({ length: SIZE * SIZE * 4 }, (_, i) => {
  const x = (i >> 2) % SIZE, y = Math.floor((i >> 2) / SIZE);
  return (Math.hypot(x - 20, y - 32) < 12 ? [220, 30, 30, 255] : Math.abs(x - 46) < 8 && Math.abs(y - 32) < 8 ? [20, 40, 200, 255] : bg)[i % 4];
});

describe('fichier importé', () => {
  const fake = (type, size = 10, name = 'logo') => ({ type, size, name });
  it('accepte les formats annoncés', () => {
    for (const type of ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']) expect(checkFile(fake(type))).toBeTruthy();
    expect(checkFile(fake('', 10, 'logo.SVG'))).toBeTruthy();
  });
  it('refuse le reste avec un message clair', () => {
    expect(() => checkFile(null)).toThrow('Aucun fichier');
    expect(() => checkFile(fake('application/pdf'))).toThrow('PNG');
    expect(() => checkFile(fake('text/html', 10, 'a.svg'))).toThrow('format');
    expect(() => checkFile(fake('image/png', 9 * 1024 * 1024))).toThrow('8 Mo');
  });
});

describe('couleurs du logo', () => {
  it('efface un fond uni depuis les bords', () => {
    const clean = removeBackground(picture(), SIZE, SIZE);
    expect(clean[3]).toBe(0);
    expect(bounds(clean, SIZE, SIZE)).toEqual({ x: 9, y: 21, w: 45, h: 23 });
  });
  it('laisse intacts un fond transparent et une photo', () => {
    const clear = picture([0, 0, 0, 0]), photo = picture(); photo.set([0, 0, 0, 255], 0);
    expect(removeBackground(clear, SIZE, SIZE)).toBe(clear);
    expect(removeBackground(photo, SIZE, SIZE)).toBe(photo);
    expect(bounds(new Uint8ClampedArray(16), 2, 2)).toBe(null);
  });
  it('retient peu de fils, du plus présent au moins présent', () => {
    const { labels, palette } = quantize(picture([0, 0, 0, 0]), SIZE, SIZE);
    expect(palette).toEqual(['#dc1e1e', '#1428c8']);
    expect(new Set(labels)).toEqual(new Set([0, 1, 2]));
    expect(quantize(new Uint8ClampedArray(16), 2, 2).palette).toEqual([]);
  });
});

describe('programme de broderie', () => {
  const art = { ...quantize(picture([0, 0, 0, 0]), SIZE, SIZE), size: SIZE }, program = stitchLogo(art);
  it('remplit chaque couleur sans sortir du dessin', () => {
    expect(program.blocks).toHaveLength(2);
    expect(program.blocks.reduce((s, b) => s + b.count, 0)).toBe(program.count);
    for (let i = 0; i < program.count; i++) {
      const [x0, y0, x1, y1] = program.stitches.subarray(i * STITCH_FIELDS, i * STITCH_FIELDS + 4);
      for (const v of [x0, x1]) { expect(v).toBeGreaterThan(6); expect(v).toBeLessThan(57); }
      for (const v of [y0, y1]) { expect(v).toBeGreaterThan(18); expect(v).toBeLessThan(47); }
    }
  });
  it('suit un contour fermé', () => {
    const loops = contours(art.labels, SIZE, 1);
    expect(loops).toHaveLength(1);
    const [first, last] = [loops[0][0], loops[0].at(-1)];
    expect(Math.hypot(first[0] - last[0], first[1] - last[1])).toBeLessThan(1.5);
  });
  it('estime plus de points pour un logo plus grand', () => {
    expect(realStitchCount(art, 20)).toBeGreaterThan(3.5 * realStitchCount(art, 10));
    expect(realStitchCount(art, 10) % 50).toBe(0);
  });
});

describe('sorties et affichage', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('nomme les fichiers sans accent ni espace', () => {
    expect(slug('Hôtel Mirabelle')).toBe('hotel-mirabelle');
    expect(slug('Prêt-à-Vivre !')).toBe('pret-a-vivre');
    expect(slug('★')).toBe('creation');
  });
  it('signale une image impossible à enregistrer', async () => {
    await expect(toBlob({ toBlob: (f) => f(null) })).rejects.toThrow('enregistrée');
    await expect(toBlob({ toBlob: (f) => f('ok') })).resolves.toBe('ok');
  });
  it('déroule le plan de caméra sans à-coup', () => {
    let last = planAt(0);
    for (let t = 0; t <= VIDEO.seconds + 1; t += 1 / VIDEO.fps) { const p = planAt(t); expect(Math.abs(p.h - last.h)).toBeLessThan(0.05); expect(Object.values(p).every(Number.isFinite)).toBe(true); last = p; }
  });
  it('adapte la finesse à la machine', () => {
    expect(nextRatio({ ratio: 2, mean: 0.05, max: 2 })).toBeLessThan(2);
    expect(nextRatio({ ratio: 0.8, mean: 0.05, max: 2 })).toBe(0.75);
    expect(nextRatio({ ratio: 1.9, mean: 0.01, max: 2 })).toBe(2);
    expect(nextRatio({ ratio: 1.5, mean: 0.02, max: 2 })).toBe(1.5);
  });
  it('déduit la position de l’œil du visage', () => {
    const still = eyeFromFace({ xCenter: 0.5, yCenter: 0.5, width: 0.2 }, 4 / 3, 0.2);
    expect(still).toEqual({ x: 0, y: 0, z: 1 });
    // L'image de la webcam n'est pas en miroir : un visage à gauche de l'image est à droite de l'écran.
    expect(eyeFromFace({ xCenter: 0.3, yCenter: 0.5, width: 0.2 }, 4 / 3, 0.2).x).toBeGreaterThan(0);
    expect(eyeFromFace({ xCenter: 0.5, yCenter: 0.5, width: 0.4 }, 4 / 3, 0.2).z).toBeLessThan(1);
    expect(eyeFromFace({ xCenter: 0, yCenter: 0, width: 0 }, 1, 0.2).z).toBe(1.6);
  });
});
