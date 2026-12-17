// Peint le patron du vêtement : couleurs, motifs, flocage, coutures et relief.
import { CanvasTexture, NoColorSpace, RepeatWrapping, SRGBColorSpace } from 'three';
import { ATLAS, REGION, sleeveUV, torsoUV } from './atlas.js';
import { shade } from '../core/color.js';

export const SIZE = 2048;
const PX = SIZE / ATLAS; // pixels par mètre
const toPx = ([u, v]) => [u * SIZE, (1 - v) * SIZE];
const canvasOf = (size) => Object.assign(document.createElement('canvas'), { width: size, height: size });

const PANELS = [REGION.front, REGION.back];
const panelRect = (region) => { const [x, y] = toPx(torsoUV(region, 0, 1.1)); return { cx: x, cy: y, half: 0.34 * PX }; };
const inPanel = (ctx, region, draw) => {
  const { cx, half } = panelRect(region), bottom = toPx(torsoUV(region, 0, 0.745))[1];
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - half, 0, half * 2, bottom);
  ctx.clip();
  draw(cx, (y) => toPx(torsoUV(region, 0, y))[1], region === REGION.front ? 1 : -1);
  ctx.restore();
};

export const PATTERNS = {
  uni: { label: 'Uni', paint: () => {} },
  rayures: {
    label: 'Rayures',
    paint: (ctx, fine) => PANELS.forEach((r) => inPanel(ctx, r, (cx) => {
      const step = (fine ? 0.022 : 0.094) * PX, w = step * (fine ? 0.16 : 0.5);
      for (let i = -16; i <= 16; i++) ctx.fillRect(cx + i * step - w / 2, 0, w, SIZE);
    })),
  },
  bandes: {
    label: 'Marinière',
    paint: (ctx, fine) => {
      const step = fine ? 0.03 : 0.062, w = step * 0.42;
      PANELS.forEach((r) => inPanel(ctx, r, (cx, Y) => { for (let y = 0.8; y < 1.4; y += step) ctx.fillRect(0, Y(y + w), SIZE, w * PX); }));
    },
  },
  torse: {
    label: 'Bande',
    paint: (ctx) => PANELS.forEach((r) => inPanel(ctx, r, (cx, Y) => { ctx.fillRect(0, Y(1.3), SIZE, 0.125 * PX); ctx.fillRect(0, Y(1.318), SIZE, 0.007 * PX); ctx.fillRect(0, Y(1.164), SIZE, 0.007 * PX); })),
  },
  echarpe: {
    label: 'Écharpe',
    paint: (ctx) => PANELS.forEach((r) => inPanel(ctx, r, (cx, Y, dir) => {
      ctx.translate(cx, Y(1.16)); ctx.scale(dir, 1); ctx.rotate(-0.86);
      ctx.fillRect(-SIZE, -0.06 * PX, SIZE * 2, 0.12 * PX); ctx.fillRect(-SIZE, 0.07 * PX, SIZE * 2, 0.008 * PX);
    })),
  },
  moitie: {
    label: 'Moitié',
    paint: (ctx) => PANELS.forEach((r) => inPanel(ctx, r, (cx, Y, dir) => ctx.fillRect(dir > 0 ? cx : cx - SIZE, 0, SIZE, SIZE))),
  },
};

// Flocage cerné de la couleur du corps : il reste lisible quand il croise le motif.
function paintLettering(ctx, { numero, nom, encre, corps }) {
  Object.assign(ctx, { fillStyle: encre, strokeStyle: corps, lineJoin: 'round', textAlign: 'center' });
  const write = (text, x, y, rim) => { ctx.lineWidth = rim * PX * 2; ctx.strokeText(text, x, y); ctx.fillText(text, x, y); };
  const [cx, yNum] = toPx(torsoUV(REGION.back, 0, 1.015)), yName = toPx(torsoUV(REGION.back, 0, 1.315))[1];
  if (numero) { ctx.font = `${0.31 * PX}px Graduate`; write(numero, cx, yNum, 0.011); }
  if (nom) {
    const max = 0.29 * PX, size = 0.056 * PX;
    ctx.font = `${size}px Graduate`;
    const w = ctx.measureText(nom).width;
    ctx.font = `${size * Math.min(1, max / w)}px Graduate`;
    write(nom, cx, yName, 0.006);
  }
}

// `design` : { type, corps, second, manches, motif, numero, nom, encre }
// Ombre du col sur la chemise : des traits de plus en plus fins, le long du bord du tombant.
const COLLAR_SHADE = [[0.03, 0.05], [0.02, 0.07], [0.012, 0.1], [0.006, 0.16]];
function paintCollarShade(ctx, line) {
  ctx.beginPath();
  for (let i = 0; i < line.length; i += 2) {
    const [x, y] = toPx([line[i], line[i + 1]]), sameSide = i > 0 && line[i] < 0.5 === line[i - 2] < 0.5;
    if (sameSide) ctx.lineTo(x, y); else ctx.moveTo(x, y);
  }
  Object.assign(ctx, { lineJoin: 'round', lineCap: 'round' });
  COLLAR_SHADE.forEach(([width, alpha]) => { ctx.lineWidth = width * PX; ctx.strokeStyle = `rgb(6 20 40 / ${alpha})`; ctx.stroke(); });
}

/** Peint le patron à plat. `collarLine` : bord du col sur le patron (chemise seulement). */
export function paintBase(canvas, design, collarLine = []) {
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = design.corps;
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.fillStyle = design.second;
  PATTERNS[design.motif]?.paint(ctx, design.type === 'chemise');
  const top = toPx(torsoUV(0, 0, 0.745))[1];
  ctx.fillStyle = design.manches;
  ctx.fillRect(0, top, SIZE, SIZE - top);
  if (design.type === 'maillot') {
    ctx.fillStyle = design.second;
    [REGION.sleeveL, REGION.sleeveR].forEach((r) => { const y = toPx(sleeveUV(r, 0.19, 0))[1]; ctx.fillRect(r === REGION.sleeveL ? 0 : SIZE / 2, y, SIZE / 2, SIZE); });
    paintLettering(ctx, design);
  } else paintCollarShade(ctx, collarLine);
  return canvas;
}

// Arêtes du patron : `seams` (pièces cousues entre elles) et `hems` (bords libres).
export function patternEdges({ simIndex, index, uv, simTris }) {
  const count = (list, map = (i) => i) => {
    const m = new Map();
    for (let t = 0; t < list.length; t += 3) for (let i = 0; i < 3; i++) {
      const a = map(list[t + i]), b = map(list[t + ((i + 1) % 3)]), k = a < b ? `${a}_${b}` : `${b}_${a}`;
      m.set(k, (m.get(k) ?? 0) + 1);
    }
    return m;
  };
  const faces = index.subarray(0, simTris.length);
  const sim = count(simTris), seams = new Path2D(), hems = new Path2D();
  for (const [key, c] of count(faces)) {
    if (c > 1) continue;
    const [a, b] = key.split('_').map(Number), sa = simIndex[a], sb = simIndex[b];
    const free = sim.get(sa < sb ? `${sa}_${sb}` : `${sb}_${sa}`) === 1;
    const path = free ? hems : seams;
    path.moveTo(uv[2 * a] * SIZE, (1 - uv[2 * a + 1]) * SIZE);
    path.lineTo(uv[2 * b] * SIZE, (1 - uv[2 * b + 1]) * SIZE);
  }
  return { seams, hems };
}

function paintHeight(type, { seams, hems }) {
  const canvas = canvasOf(SIZE), ctx = canvas.getContext('2d', { willReadFrequently: true });
  const line = (path, cm, level) => { ctx.lineWidth = (cm / 100) * PX; ctx.strokeStyle = `rgb(${level},${level},${level})`; ctx.stroke(path); };
  ctx.fillStyle = 'rgb(110,110,110)';
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.lineCap = ctx.lineJoin = 'round';
  [[4.6, 150], [4.1, 100], [3.8, 150], [3.5, 100], [3.2, 150]].forEach(([w, l]) => line(hems, w, l));
  [[2.0, 140], [1.6, 95], [1.35, 140], [0.5, 60]].forEach(([w, l]) => line(seams, w, l));
  if (type === 'chemise') {
    const x = (v) => toPx(torsoUV(REGION.front, v, 1))[0], y0 = toPx(torsoUV(REGION.front, 0, 1.4))[1], y1 = toPx(torsoUV(REGION.front, 0, 0.745))[1];
    const strip = (half, level) => { ctx.fillStyle = `rgb(${level},${level},${level})`; ctx.fillRect(x(-half), y0, x(half) - x(-half), y1 - y0); };
    [[0.0175, 160], [0.0135, 95], [0.0122, 160]].forEach(([h, l]) => strip(h, l));
  }
  return ctx.getImageData(0, 0, SIZE, SIZE).data;
}

// Convertit un relief en niveaux de gris en carte de normales.
export function heightToNormal(height, size, strength, wrap = false) {
  const out = new Uint8ClampedArray(size * size * 4);
  const at = (x, y) => {
    const i = wrap ? [(x + size) % size, (y + size) % size] : [Math.min(size - 1, Math.max(0, x)), Math.min(size - 1, Math.max(0, y))];
    return height[(i[1] * size + i[0]) * 4];
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = ((at(x - 1, y) - at(x + 1, y)) / 255) * strength, dy = ((at(x, y + 1) - at(x, y - 1)) / 255) * strength;
    const l = 1 / Math.sqrt(dx * dx + dy * dy + 1), o = (y * size + x) * 4;
    out[o] = (dx * l * 0.5 + 0.5) * 255; out[o + 1] = (dy * l * 0.5 + 0.5) * 255; out[o + 2] = (l * 0.5 + 0.5) * 255; out[o + 3] = 255;
  }
  return out;
}

const toCanvas = (data, size) => { const c = canvasOf(size); c.getContext('2d').putImageData(new ImageData(data, size, size), 0, 0); return c; };
const texture = (canvas, colorSpace) => Object.assign(new CanvasTexture(canvas), { colorSpace, anisotropy: 8 });

export const seamNormals = (type, edges) => texture(toCanvas(heightToNormal(paintHeight(type, edges), SIZE, 2.2), SIZE), NoColorSpace);
export const baseTexture = () => texture(canvasOf(SIZE), SRGBColorSpace);

// Maille fine répétée : jersey pour le maillot, toile pour la chemise.
export function detailNormals(type) {
  const size = 128, data = new Uint8ClampedArray(size * size * 4);
  const n = type === 'maillot' ? 8 : 16;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x / size) * n, v = (y / size) * n;
    const h = type === 'maillot'
      ? Math.abs(Math.sin(Math.PI * u)) * (0.55 + 0.45 * Math.cos(2 * Math.PI * (v + Math.abs((u % 1) - 0.5) * 1.2)))
      : (Math.floor(u) + Math.floor(v)) % 2 ? Math.sin(Math.PI * (u % 1)) : Math.sin(Math.PI * (v % 1));
    data.set([h * 255, h * 255, h * 255, 255], (y * size + x) * 4);
  }
  const tex = texture(toCanvas(heightToNormal(data, size, 1.2, true), size), NoColorSpace);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  return tex;
}
export const collarTone = (design) => (design.type === 'maillot' ? design.second : shade(design.corps, 0.02));
