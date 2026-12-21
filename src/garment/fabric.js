import { MODELS } from './models.js';
// Peint le patron du vêtement : couleurs, motifs, flocage, coutures, plis de confection et armures textiles.
import {
  CanvasTexture, DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, RGBAFormat, SRGBColorSpace,
} from 'three';
import { ATLAS, REGION, sleeveUV, torsoUV } from './atlas.js';
import { weaveOf } from './tailoring.js';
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
  carreaux: {
    label: 'Carreaux',
    paint: (ctx) => PANELS.forEach((r) => inPanel(ctx, r, (cx, Y) => {
      for (let i = -9; i <= 10; i++) {
        for (const [shift, width] of [[0, .0023], [.006, .0009]]) {
          ctx.fillRect(cx + (i * .062 + shift) * PX, 0, width * PX, SIZE);
          ctx.fillRect(0, Y(1.14 + i * .062 + shift), SIZE, width * PX);
        }
      }
    })),
  },
  losanges: {
    label: 'Losanges',
    paint: (ctx) => PANELS.forEach((r) => inPanel(ctx, r, (cx, Y) => {
      ctx.translate(cx, Y(1.2)); ctx.scale(.036 * PX, .047 * PX);
      ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = .045;
      for (let i = -10; i <= 10; i++) for (let j = -11; j <= 8; j++) {
        if ((i+j)%2) continue;
        ctx.beginPath(); ctx.moveTo(i-1,j); ctx.lineTo(i,j-1); ctx.lineTo(i+1,j); ctx.lineTo(i,j+1); ctx.closePath(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(i-.17,j); ctx.lineTo(i,j-.38); ctx.lineTo(i+.17,j); ctx.lineTo(i,j+.38); ctx.fill();
      }
    })),
  },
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
function paintLettering(ctx, { numero, nom, encre, corps, port }) {
  Object.assign(ctx, { fillStyle: encre, strokeStyle: corps, lineJoin: 'round', textAlign: 'center' });
  const write = (text, x, y, rim) => { ctx.lineWidth = rim * PX * 2; ctx.strokeText(text, x, y); ctx.fillText(text, x, y); };
  const [cx, yNum] = toPx(torsoUV(REGION.back, 0, port === 'rentre' ? 1.063 : 1.015)), yName = toPx(torsoUV(REGION.back, 0, 1.315))[1];
  if (numero) { ctx.font = `${(port === 'rentre' ? .28 : .31) * PX}px Graduate`; write(numero, cx, yNum, 0.011); }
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

// Les finitions sont tracées sur le patron. Elles suivent les plis du tissu
// et se retrouvent aussi sur les textures exportées.
const placket = (type) => ({
  offset: type === 'tunique' ? -.067 : 0,
  top: type === 'tunique' ? 1.49 : 1.4,
  end: type === 'polo' ? 1.275 : .745,
});
function trim(ctx, design) {
  const { type, corps, second, bas, galon, manches, poche } = design;
  const contrast = galon === 'contraste', piping = galon === 'filet', shirt = type === 'chemise';
  const ink = '#091d3436', stitch = '#ffffff22';
  ctx.save();
  const band = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
  const seam = (x, y, w, h) => {
    ctx.setLineDash([5, 3]); ctx.lineWidth = 1.5; ctx.strokeStyle = ink;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y + h); ctx.stroke(); ctx.setLineDash([]);
  };
  for (const r of [REGION.sleeveL, REGION.sleeveR]) {
    const y = toPx(sleeveUV(r, MODELS[type].cuff, 0))[1];
    const x = r === REGION.sleeveL ? 0 : SIZE / 2, w = SIZE / 2;
    band(x, y, w, SIZE - y, contrast || type === 'maillot' ? second : manches);
    // Ombre douce au-dessus du poignet + légères fronces de manche sur chemise et tunique.
    const cuffShade = ctx.createLinearGradient(0, y - 16, 0, y);
    cuffShade.addColorStop(0, 'rgb(8 24 44 / 0)');
    cuffShade.addColorStop(1, 'rgb(8 24 44 / 0.14)');
    ctx.fillStyle = cuffShade;
    ctx.fillRect(x, y - 16, w, 16);
    if (shirt || type === 'tunique') {
      for (const frac of [0.22, 0.42, 0.62, 0.78]) {
        const gx = x + w * frac;
        const grad = ctx.createLinearGradient(0, y - 72, 0, y - 2);
        grad.addColorStop(0, 'rgb(8 24 44 / 0)');
        grad.addColorStop(1, 'rgb(8 24 44 / 0.08)');
        ctx.fillStyle = grad;
        ctx.fillRect(gx - 5, y - 72, 10, 70);
      }
    }
    band(x, y - 3, w, 3, ink);
    seam(x, y + 5, w, 0);
    if (piping || contrast) {
      band(x, y + 10, w, 7, type === 'maillot' ? corps : contrast ? bas : second);
      if (shirt || contrast) band(x, y + 24, w, 3, type === 'maillot' ? corps : contrast ? bas : second);
    }
  }
  if (MODELS[type].buttons) {
    inPanel(ctx, REGION.front, (cx, Y) => {
      const { offset, top: start, end } = placket(type);
      const x = cx + offset * PX, y = Y(start), h = Y(end) - y, w = .015 * PX;
      const drop = ctx.createLinearGradient(x - w - 10, 0, x - w, 0);
      drop.addColorStop(0, 'rgb(8 24 44 / 0)');
      drop.addColorStop(1, 'rgb(8 24 44 / 0.16)');
      ctx.fillStyle = drop;
      ctx.fillRect(x - w - 10, y, 10, h);
      band(x - w, y, 2 * w, h, contrast ? second : corps);
      band(x + w, y, 3, h, stitch);
      for (const side of [-1, 1]) {
        seam(x + side * (w - 5), y, 0, h);
        if (piping || contrast) band(x + side * w - 2, y, 4, h, contrast ? bas : second);
      }
      if (type === 'polo') seam(x - w, y + h, 2 * w, 0);
      if (!shirt || !poche) return;
      const left = x + .031 * PX, top = Y(1.381), width = .112 * PX, height = .128 * PX;
      ctx.beginPath(); ctx.moveTo(left, top); ctx.lineTo(left + width, top); ctx.lineTo(left + width, top + height);
      ctx.lineTo(left + width / 2, top + height + 21); ctx.lineTo(left, top + height); ctx.closePath();
      ctx.strokeStyle = '#10243c2a'; ctx.lineWidth = 5; ctx.stroke();
      ctx.strokeStyle = '#ffffff26'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 3]); ctx.stroke(); ctx.setLineDash([]);
      band(left, top, width, 12, contrast || piping ? second : ink);
      seam(left, top + 16, width, 0);
    });
    if (shirt) inPanel(ctx, REGION.back, (cx, Y) => {
      const y = Y(1.338);
      if (contrast) band(0, 0, SIZE, y, second);
      const yokeDrop = ctx.createLinearGradient(0, y, 0, y + 14);
      yokeDrop.addColorStop(0, 'rgb(8 24 44 / 0.12)');
      yokeDrop.addColorStop(1, 'rgb(8 24 44 / 0)');
      ctx.fillStyle = yokeDrop;
      ctx.fillRect(0, y, SIZE, 14);
      band(0, y, SIZE, piping || contrast ? 5 : 2, contrast ? bas : piping ? second : ink);
      seam(0, y + 9, SIZE, 0);
      // Pli d'aisance discret sous l'empiècement dos.
      for (const s of [-1, 1]) {
        const px = cx + s * .026 * PX;
        const pleatGrad = ctx.createLinearGradient(0, y + 6, 0, Y(1.14));
        pleatGrad.addColorStop(0, 'rgb(8 24 44 / 0.09)');
        pleatGrad.addColorStop(0.5, 'rgb(8 24 44 / 0.045)');
        pleatGrad.addColorStop(1, 'rgb(8 24 44 / 0)');
        ctx.fillStyle = pleatGrad;
        ctx.fillRect(px - 4, y + 6, 8, Y(1.14) - (y + 6));
      }
    });
  } else if (piping || contrast) {
    for (const r of PANELS) inPanel(ctx, r, (x, Y) => {
      for (const dir of [-1, 1]) {
        ctx.strokeStyle = second; ctx.lineWidth = (contrast ? .058 : .012) * PX;
        ctx.beginPath(); ctx.moveTo(x + dir * .205 * PX, Y(1.39));
        ctx.bezierCurveTo(x + dir * .10 * PX, Y(1.14), x + dir * .185 * PX, Y(1.08), x + dir * .17 * PX, Y(.79));
        ctx.stroke();
      }
    });
  }
  ctx.restore();
}

// Grain textile peint dans la texture de base (visible aussi dans l'export GLB et sur le portant).
const samples = new Map();
function grain(ctx, design) {
  const kind = weaveOf(design).weave;
  if (!samples.has(kind)) {
    const tile = canvasOf(128), g = tile.getContext('2d');
    if (kind === 'pique') {
      const step = 4;
      for (let y = 0; y < 128; y += step) for (let x = 0; x < 128; x += step) {
        const u = (x + (Math.round(y / step) % 2 ? 2 : 0)) % 128;
        g.fillStyle = '#ffffff14'; g.fillRect(u + 1, y + 1, 1.5, 1.5);
        g.fillStyle = '#0017311e'; g.fillRect(u, y, 1.5, 1.5);
      }
    } else if (kind === 'mesh') {
      const step = 6.4;
      for (let y = 0; y < 128; y += step) for (let x = 0; x < 128; x += step) {
        const u = x + (Math.round(y / step) % 2 ? step * 0.5 : 0);
        g.fillStyle = '#ffffff26'; g.fillRect(u + 1, y + 2, 2.2, 2);
        g.fillStyle = '#00173146'; g.fillRect(u, y, 2.2, 2.6);
      }
    } else if (kind === 'serge') {
      g.lineWidth = 1.4;
      for (let i = -128; i < 256; i += 4) {
        g.strokeStyle = '#ffffff14'; g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.stroke();
        g.strokeStyle = '#07153718'; g.beginPath(); g.moveTo(i + 2, 0); g.lineTo(i + 130, 128); g.stroke();
      }
    } else if (kind === 'lin') {
      for (let i = 0; i < 128; i++) {
        const slub = 0.45 + 0.55 * Math.abs(Math.sin(i * 19.7 + Math.sin(i * 3.1) * 4));
        g.fillStyle = i % 2 ? '#ffffff' : '#0b182c';
        g.globalAlpha = slub * 0.115;
        g.fillRect(i, 0, i % 7 === 0 ? 1.8 : 1, 128);
        g.globalAlpha = (0.4 + 0.6 * Math.abs(Math.cos(i * 27.3))) * 0.115;
        g.fillRect(0, (i * 53) % 128, 128, i % 11 === 0 ? 1.8 : 1);
      }
    } else if (kind === 'satin') {
      for (let y = 0; y < 128; y += 2) for (let x = 0; x < 128; x += 2) {
        if ((x + y) % 4 === 0) {
          g.fillStyle = '#ffffff08';
          g.fillRect(x, y, 1, 1);
        }
      }
    } else if (kind === 'jersey') {
      for (let y = 0; y < 128; y += 2) for (let x = 0; x < 128; x += 2) {
        const alt = ((x + y) >> 1) & 1;
        g.fillStyle = alt ? '#ffffff09' : '#07153709';
        g.fillRect(x, y, 1, 1);
      }
    } else {
      for (let i = 0; i < 128; i += 2) {
        g.fillStyle = i % 4 === 0 ? '#ffffff' : '#071537';
        g.globalAlpha = 0.028;
        g.fillRect(i, 0, 1, 128);
        g.fillRect(0, i, 128, 1);
      }
    }
    samples.set(kind, tile);
  }
  ctx.fillStyle = ctx.createPattern(samples.get(kind), 'repeat');
  ctx.fillRect(0, 0, SIZE, SIZE);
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
  trim(ctx, design);
  grain(ctx, design);
  if (design.type === 'maillot') {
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
  // Légers plis de couture (fronçage naturel le long des poignets, empiècement dos et patte).
  for (const r of [REGION.sleeveL, REGION.sleeveR]) {
    const y = toPx(sleeveUV(r, MODELS[type].cuff, 0))[1];
    const x = r === REGION.sleeveL ? 0 : SIZE / 2, w = SIZE / 2;
    ctx.fillStyle = 'rgb(75,75,75)';
    ctx.fillRect(x, y - 4, w, 5);
    ctx.fillStyle = 'rgb(142,142,142)';
    ctx.fillRect(x, y + 1, w, 7);
    if (type === 'chemise' || type === 'tunique') {
      for (const frac of [0.22, 0.42, 0.62, 0.78]) {
        const gx = x + w * frac;
        const grad = ctx.createLinearGradient(0, y - 75, 0, y - 4);
        grad.addColorStop(0, 'rgba(110,110,110,0)');
        grad.addColorStop(1, 'rgba(148,148,148,0.85)');
        ctx.fillStyle = grad;
        ctx.fillRect(gx - 10, y - 75, 20, 71);
        ctx.fillStyle = 'rgba(82,82,82,0.55)';
        ctx.fillRect(gx - 2, y - 56, 4, 52);
      }
    }
  }
  if (MODELS[type].buttons) {
    const { offset, top, end } = placket(type);
    const x = (v) => toPx(torsoUV(REGION.front, v + offset, 1))[0], y0 = toPx(torsoUV(REGION.front, 0, top))[1], y1 = toPx(torsoUV(REGION.front, 0, end))[1];
    const strip = (half, level) => { ctx.fillStyle = `rgb(${level},${level},${level})`; ctx.fillRect(x(-half), y0, x(half) - x(-half), y1 - y0); };
    [[0.0175, 160], [0.0135, 95], [0.0122, 160]].forEach(([h, l]) => strip(h, l));
  }
  if (type === 'chemise') {
    inPanel(ctx, REGION.back, (cx, Y) => {
      const y = Y(1.338);
      ctx.fillStyle = 'rgb(142,142,142)'; ctx.fillRect(0, y - 5, SIZE, 5);
      ctx.fillStyle = 'rgb(76,76,76)'; ctx.fillRect(0, y, SIZE, 4);
      // Pli creux discret sous l'empiècement dos.
      for (const s of [-1, 1]) {
        const px = cx + s * .026 * PX, h = Y(1.13) - (y + 4);
        const g1 = ctx.createLinearGradient(0, y + 4, 0, y + 4 + h);
        g1.addColorStop(0, 'rgba(72,72,72,0.85)'); g1.addColorStop(1, 'rgba(110,110,110,0)');
        ctx.fillStyle = g1; ctx.fillRect(px - 3, y + 4, 6, h);
        const g2 = ctx.createLinearGradient(0, y + 4, 0, y + 4 + h);
        g2.addColorStop(0, 'rgba(146,146,146,0.75)'); g2.addColorStop(1, 'rgba(110,110,110,0)');
        ctx.fillStyle = g2; ctx.fillRect(px + s * 6 - 5, y + 4, 10, h);
      }
    });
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

// Sept armures textiles procédurales (256×256) :
// R,G = normale tangentielle · B = hauteur/creux du fil (occlusion micro) · A = variation de rugosité.
const weaveCache = new Map();
const fract = (v) => v - Math.floor(v);
const hash1 = (i) => fract(Math.sin(i * 127.1 + 311.7) * 43758.5453);

function sampleWeave(name, fx, fy) {
  if (name === 'lin') {
    const nx = 14, ny = 14, u = fx * nx, v = fy * ny;
    const ix = Math.floor(u), iy = Math.floor(v), fu = fract(u), fv = fract(v);
    const slubU = 0.72 + 0.52 * hash1(ix * 13 + 7);
    const slubV = 0.72 + 0.52 * hash1(iy * 29 + 19);
    const warp = Math.pow(Math.sin(Math.PI * fu), 0.75) * slubU;
    const weft = Math.pow(Math.sin(Math.PI * fv), 0.75) * slubV;
    const over = (ix + iy) % 2 === 0;
    const crinkle = 0.08 * Math.sin(2 * Math.PI * (fx * 2 + fy * 3)) * Math.cos(2 * Math.PI * (fx * 3 - fy * 2));
    const h = Math.max(0, Math.min(1, (over ? 0.68 * warp + 0.22 * weft : 0.68 * weft + 0.22 * warp) + crinkle));
    const r = 0.55 - 0.14 * h;
    return [h, r];
  }
  if (name === 'satin') {
    // Satin 5 fils : longs flottés chaîne soyeux, points de liage fins en diagonale.
    const nx = 20, ny = 20, u = fx * nx, v = fy * ny;
    const ix = Math.floor(u), iy = Math.floor(v), fu = fract(u), fv = fract(v);
    const tie = (ix + 2 * iy) % 5 === 0;
    const warp = Math.pow(Math.sin(Math.PI * fu), 0.6);
    const weft = Math.pow(Math.sin(Math.PI * fv), 0.75);
    const h = tie ? 0.36 + 0.34 * weft : 0.62 + 0.34 * warp;
    const r = tie ? 0.68 : 0.34 + 0.12 * (1 - warp);
    return [h, r];
  }
  if (name === 'jersey') {
    // Maille jersey fine : colonnes très fines de petits V entrelacés (sans effet côtelé).
    const nx = 18, ny = 22, u = fx * nx, v = fy * ny;
    const fu = fract(u), fv = fract(v);
    const leg = Math.abs(fu - 0.5) * 2;
    const chevron = Math.sin(2 * Math.PI * (fv + leg * 0.45));
    const wale = 0.42 + 0.58 * Math.pow(Math.sin(Math.PI * fu), 0.72);
    const h = Math.max(0, Math.min(1, 0.34 + 0.38 * wale * (0.68 + 0.32 * chevron) + 0.10 * Math.sin(Math.PI * leg)));
    const r = 0.56 - 0.14 * h;
    return [h, r];
  }
  if (name === 'pique') {
    // Piqué nid d'abeille / losanges en quinconce.
    const nx = 10, ny = 10, u = fx * nx, v = fy * ny;
    const iy = Math.floor(v), uShift = fract(u + (iy % 2) * 0.5), fv = fract(v);
    const dx = Math.abs(uShift - 0.5) * 2, dy = Math.abs(fv - 0.5) * 2;
    const diamond = Math.min(1, dx + dy);
    const pit = Math.pow(Math.max(0, 1 - diamond), 1.5);
    const rib = 0.5 + 0.5 * Math.cos(Math.PI * (dx - dy));
    const h = Math.max(0, Math.min(1, 0.78 - 0.68 * pit + 0.14 * rib * (1 - pit)));
    const r = 0.38 + 0.40 * pit;
    return [h, r];
  }
  if (name === 'mesh') {
    // Mesh sportif ajouré : micro-alvéoles respirantes en quinconce.
    const nx = 10, ny = 12, u = fx * nx, v = fy * ny;
    const iy = Math.floor(v), uShift = fract(u + (iy % 2) * 0.5), fv = fract(v);
    const d = Math.hypot((uShift - 0.5) * 1.9, (fv - 0.5) * 1.7);
    const pore = Math.max(0, 1 - d * 1.45);
    const poreSmooth = pore * pore * (3 - 2 * pore);
    const rim = Math.exp(-(((d - 0.58) / 0.18) ** 2));
    const h = Math.max(0, Math.min(1, 0.62 + 0.28 * rim - 0.58 * poreSmooth));
    const r = 0.36 + 0.48 * poreSmooth - 0.10 * rim;
    return [h, r];
  }
  if (name === 'serge') {
    // Sergé 2/2 : côtes obliques nettes à 45°.
    const nx = 16, ny = 16, u = fx * nx, v = fy * ny;
    const diag = fract((u + v) * 0.25);
    const rib = 0.5 + 0.5 * Math.sin(2 * Math.PI * diag);
    const yarn = 0.5 + 0.5 * Math.sin(2 * Math.PI * u) * Math.sin(2 * Math.PI * v);
    const h = Math.max(0, Math.min(1, 0.22 + 0.60 * Math.pow(rib, 0.85) + 0.16 * yarn));
    const r = 0.58 - 0.22 * rib;
    return [h, r];
  }
  // Popeline : armure toile serrée à fine côte transversale (chaîne dense, trame fine).
  const nx = 16, ny = 28, u = fx * nx, v = fy * ny;
  const ix = Math.floor(u), iy = Math.floor(v), fu = fract(u), fv = fract(v);
  const warp = Math.pow(Math.sin(Math.PI * fu), 0.72);
  const weft = Math.pow(Math.sin(Math.PI * fv), 0.72);
  const h = (ix + iy) % 2 === 0 ? 0.32 + 0.64 * warp : 0.28 + 0.58 * weft;
  const r = 0.56 - 0.16 * h;
  return [h, r];
}

export function weaveTexture(name = 'popeline') {
  if (weaveCache.has(name)) return weaveCache.get(name);
  const size = 256;
  const H = new Float32Array(size * size), R = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const [h, r] = sampleWeave(name, x / size, y / size);
    H[y * size + x] = h;
    R[y * size + x] = r;
  }
  const data = new Uint8Array(size * size * 4);
  const at = (x, y) => H[((y + size) % size) * size + ((x + size) % size)];
  const strength = name === 'satin' ? 1.05 : name === 'pique' || name === 'mesh' ? 1.85 : 1.45;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    // Gradient lissé type Sobel pour des normales propres à toutes les distances.
    const dx = ((at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1)) - (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1))) * 0.25 * strength;
    const dy = ((at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1))) * 0.25 * strength;
    const l = 1 / Math.sqrt(dx * dx + dy * dy + 1), o = (y * size + x) * 4;
    data[o] = Math.round((dx * l * 0.5 + 0.5) * 255);
    data[o + 1] = Math.round((dy * l * 0.5 + 0.5) * 255);
    data[o + 2] = Math.round(H[y * size + x] * 255);
    data[o + 3] = Math.round(Math.max(0, Math.min(1, R[y * size + x])) * 255);
  }
  const tex = new DataTexture(data, size, size, RGBAFormat);
  tex.colorSpace = NoColorSpace;
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.premultiplyAlpha = false;
  tex.needsUpdate = true;
  weaveCache.set(name, tex);
  return tex;
}

// Compatibilité : retourne la texture de trame par défaut du modèle.
export function detailNormals(type) {
  return weaveTexture(weaveOf({ type }).weave);
}
export const collarTone = (design) => (design.type === 'maillot' || design.galon === 'contraste' ? design.second : shade(design.corps, 0.02));
