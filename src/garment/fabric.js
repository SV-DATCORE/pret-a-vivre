// Peint le patron du vêtement : couleurs, motifs, flocage, coutures, plis de confection et armures textiles.
import { CanvasTexture, DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RGBAFormat, RepeatWrapping, SRGBColorSpace, TextureSource } from 'three';
import { ATLAS, REGION, SIZE, sleeveUV, TORSO_LOW, torsoUV } from './atlas.js';
import { couponFill, turnOver } from './coupon.js';
import { sheetFor } from './feuille.js';
import { isImported, isMoulded, isWhole, layoutOf, modelOf, ownRetouch } from './models.js';
import { carveVeste, shadeVeste } from './devants.js';
import { BUSTIER_SHEET, DRESS_SHEET, trimBustier, trimDress } from './robe.js';
import { isEtoffe } from './etoffes.js';
import { UPSIDE_DOWN } from './vestes.js';
import { weaveOf } from './tailoring.js';
import { paintStitches, threadOf } from './surpiqures.js';
import { shade } from '../core/color.js';

export { SIZE };
const PX = SIZE / ATLAS; // pixels par mètre
const toPx = ([u, v]) => [u * SIZE, (1 - v) * SIZE];
const canvasOf = (size) => Object.assign(document.createElement('canvas'), { width: size, height: size });

// Manches à peindre : aucune sur un modèle qui n'a pas de poignet.
// Les poignets d'une tenue importée n'ont pas de place fixe sur la feuille : leur bord cousu suffit.
// Un poignet rapporté est rangé à part, dans l'angle libre de la feuille (CUFF_SPOT de tools/couture/manches.py).
const CUFF = { u: .245, half: .100, top: -.040, low: .022 };
const cuffsOf = (type) => (modelOf(type).gathered ? sleevesOf(type) : []);
const cuffRect = (r) => {
  const side = r === REGION.sleeveL ? -1 : 1, [x0, y0] = toPx(sleeveUV(r, CUFF.top, side * CUFF.u - CUFF.half)), [x1, y1] = toPx(sleeveUV(r, CUFF.low, side * CUFF.u + CUFF.half));
  return [x0, y0, x1 - x0, y1 - y0];
};
// Manches finies par un ourlet, et hauteur où il commence.
const hemsOf = (type) => (modelOf(type).gathered ? [] : sleevesOf(type));
// `cut` : ce dont la manche a été raccourcie ou allongée.
const hemLine = (r, type, cut = 0) => toPx(sleeveUV(r, modelOf(type).cuff + (modelOf(type).sheet ?? 0) + cut, 0))[1];
const sleevesOf = (type) => (modelOf(type).cuff && !isImported(type) ? [REGION.sleeveL, REGION.sleeveR] : []);
const panelRect = (region) => { const [x, y] = toPx(torsoUV(region, 0, 1.1)); return { cx: x, cy: y, half: 0.34 * PX }; };
/** Peint dans le devant ou le dos d'un haut. `draw` reçoit le milieu, la hauteur en pixels d'une hauteur du patron, le côté et le bas de la pièce. */
const inPanel = (ctx, region, draw) => {
  const { cx, half } = panelRect(region), bottom = toPx(torsoUV(region, 0, TORSO_LOW))[1];
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - half, 0, half * 2, bottom);
  ctx.clip();
  draw(cx, (y) => toPx(torsoUV(region, 0, y))[1], region === REGION.front ? 1 : -1, TORSO_LOW);
  ctx.restore();
};
const PANELS = [REGION.front, REGION.back];
// Feuille à peindre : ses pixels par mètre, et de quoi peindre dans chacune de ses pièces.
const TOP_SHEET = { px: PX, each: (ctx, draw) => PANELS.forEach((region) => inPanel(ctx, region, draw)) };
const sheetOf = (type) => (isImported(type) || modelOf(type).layer ? { px: SIZE / layoutOf(type).size } : isWhole(type) ? DRESS_SHEET : isMoulded(type) ? BUSTIER_SHEET : TOP_SHEET);

// `paint(ctx, feuille, serré)` : les hauteurs sont celles du patron, le motif continue d'une pièce à l'autre.
export const PATTERNS = {
  uni: { label: 'Uni', paint: () => {} },
  carreaux: {
    label: 'Carreaux',
    paint: (ctx, { px, each }) => each(ctx, (cx, Y) => {
      for (let i = -16; i <= 16; i++) {
        for (const [shift, width] of [[0, .0023], [.006, .0009]]) {
          ctx.fillRect(cx + (i * .062 + shift) * px, 0, width * px, SIZE);
          ctx.fillRect(0, Y(1.14 + i * .062 + shift), SIZE, width * px);
        }
      }
    }),
  },
  losanges: {
    label: 'Losanges',
    paint: (ctx, { px, each }) => each(ctx, (cx, Y, dir, low) => {
      const down = Math.ceil((1.2 - low) / .047) + 1, wide = Math.ceil((SIZE / px) / .072);
      ctx.translate(cx, Y(1.2)); ctx.scale(.036 * px, .047 * px);
      ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = .045;
      for (let i = -wide; i <= wide; i++) for (let j = -11; j <= down; j++) {
        if ((i+j)%2) continue;
        ctx.beginPath(); ctx.moveTo(i-1,j); ctx.lineTo(i,j-1); ctx.lineTo(i+1,j); ctx.lineTo(i,j+1); ctx.closePath(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(i-.17,j); ctx.lineTo(i,j-.38); ctx.lineTo(i+.17,j); ctx.lineTo(i,j+.38); ctx.fill();
      }
    }),
  },
  rayures: {
    label: 'Rayures',
    paint: (ctx, { px, each }, fine) => each(ctx, (cx) => {
      const step = (fine ? 0.022 : 0.094) * px, w = step * (fine ? 0.16 : 0.5);
      for (let i = -16; i <= 16; i++) ctx.fillRect(cx + i * step - w / 2, 0, w, SIZE);
    }),
  },
  bandes: {
    label: 'Marinière',
    paint: (ctx, { px, each }, fine) => {
      const step = fine ? 0.03 : 0.062, w = step * 0.42;
      each(ctx, (cx, Y, dir, low) => { for (let y = 0.8 - step * Math.max(0, Math.ceil((0.8 - low) / step)); y < 1.4; y += step) ctx.fillRect(0, Y(y + w), SIZE, w * px); });
    },
  },
  torse: {
    label: 'Bande',
    paint: (ctx, { px, each }) => each(ctx, (cx, Y) => { ctx.fillRect(0, Y(1.3), SIZE, 0.125 * px); ctx.fillRect(0, Y(1.318), SIZE, 0.007 * px); ctx.fillRect(0, Y(1.164), SIZE, 0.007 * px); }),
  },
  echarpe: {
    label: 'Écharpe',
    paint: (ctx, { px, each }) => each(ctx, (cx, Y, dir) => {
      ctx.translate(cx, Y(1.16)); ctx.scale(dir, 1); ctx.rotate(-0.86);
      ctx.fillRect(-SIZE, -0.06 * px, SIZE * 2, 0.12 * px); ctx.fillRect(-SIZE, 0.07 * px, SIZE * 2, 0.008 * px);
    }),
  },
  moitie: {
    label: 'Moitié',
    paint: (ctx, { each }) => each(ctx, (cx, Y, dir) => ctx.fillRect(dir > 0 ? cx : cx - SIZE, 0, SIZE, SIZE)),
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
  top: type === 'tunique' ? 1.49 : modelOf(type).placket ?? 1.4,
  end: type === 'polo' ? 1.275 : TORSO_LOW,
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
  if (contrast) for (const r of cuffsOf(type)) band(...cuffRect(r), second);
  const { manche: cut } = ownRetouch(design);
  for (const r of hemsOf(type)) {
    const y = hemLine(r, type, cut), x = r === REGION.sleeveL ? 0 : SIZE / 2, w = SIZE / 2;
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
  if (modelOf(type).buttons) {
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
        const at = (out) => x + dir * out * PX;
        ctx.strokeStyle = second; ctx.fillStyle = second; ctx.lineWidth = (contrast ? .058 : .012) * PX;
        ctx.beginPath(); ctx.moveTo(at(.205), Y(1.39));
        ctx.bezierCurveTo(at(.10), Y(1.14), at(.185), Y(1.08), at(.17), Y(.79));
        ctx.stroke();
        // Contraste : le panneau est plein jusqu'à la couture de côté, quelle que soit la largeur du vêtement.
        if (contrast) { ctx.lineTo(at(.17), Y(TORSO_LOW)); ctx.lineTo(at(.34), Y(TORSO_LOW)); ctx.lineTo(at(.34), Y(1.39)); ctx.closePath(); ctx.fill(); }
      }
    });
  }
  ctx.restore();
}

// Grain textile peint dans la texture de base (visible aussi dans l'export GLB et sur le portant).
const samples = new Map();
const TONE = 128;
/** Couleur d'une pièce vue de loin, son grain compris : une garniture ton sur ton la reprend. @param {object} design couleurs résolues @returns {string} */
export function grainedTone(design) {
  const ctx = canvasOf(TONE).getContext('2d', { willReadFrequently: true }), sum = [0, 0, 0];
  ctx.fillStyle = design.corps; ctx.fillRect(0, 0, TONE, TONE); grain(ctx, design);
  const { data } = ctx.getImageData(0, 0, TONE, TONE);
  for (let i = 0; i < data.length; i++) if (i % 4 < 3) sum[i % 4] += data[i];
  return `rgb(${sum.map((v) => Math.round(v / (data.length / 4))).join(', ')})`;
}
function grain(ctx, design) {
  if (isEtoffe(design.tissu)) return; // sa tuile porte déjà son grain (voir teinture.js)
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
export function paintBase(canvas, design, collarLine = [], edges = null) {
  paintSheet(canvas, design, collarLine);
  const thread = edges && threadOf(design);
  if (thread) paintStitches(canvas.getContext('2d'), edges, thread, sheetOf(design.type).px);
  return canvas;
}
function paintSheet(canvas, plain, collarLine) {
  const ctx = canvas.getContext('2d'), model = modelOf(plain.type), cloth = couponFill(ctx, plain, layoutOf(plain.type).size);
  // Coupée dans le tissu du visiteur, une pièce se peint avec lui partout où elle serait de sa couleur : fond, manches, patte et ourlets.
  const design = cloth ? { ...plain, corps: cloth, manches: plain.manches === plain.corps ? cloth : plain.manches } : plain;
  // Le tissu d'une tenue importée est déjà peint : c'est son dessin.
  if (model.feuille && !cloth) { ctx.drawImage(sheetFor(model, design), 0, 0, SIZE, SIZE); grain(ctx, design); return canvas; }
  ctx.fillStyle = design.corps;
  ctx.fillRect(0, 0, SIZE, SIZE);
  // Les manches d'une veste sont rangées la tête en bas : le tissu y est retourné, pour que son motif reste droit sur le bras.
  if (cloth && model.lapel) { ctx.save(); ctx.setTransform(1, 0, 0, -1, 0, SIZE); ctx.fillRect(0, UPSIDE_DOWN * SIZE, SIZE, SIZE); ctx.restore(); }
  if (cloth && model.mirrored) turnOver(ctx, model.mirrored);
  if (model.layer || model.feuille) { if (model.lapel) shadeVeste(ctx, model); grain(ctx, design); return canvas; }
  ctx.fillStyle = design.second;
  PATTERNS[design.motif]?.paint(ctx, sheetOf(design.type), design.type === 'chemise');
  if (sleevesOf(design.type).length) {
    const top = toPx(torsoUV(0, 0, TORSO_LOW))[1];
    ctx.fillStyle = design.manches;
    ctx.fillRect(0, top, SIZE, SIZE - top);
  }
  if (isWhole(design.type)) trimDress(ctx, design); else if (isMoulded(design.type)) trimBustier(ctx, design); else trim(ctx, design);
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

// Relief des bords et des coutures, en couches : largeur en centimètres, niveau de gris (110 : à plat).
const STITCHES = { hems: [[4.6, 150], [4.1, 100], [3.8, 150], [3.5, 100], [3.2, 150]], seams: [[2.0, 140], [1.6, 95], [1.35, 140], [0.5, 60]] };
// Couture à la main : ni surpiqûre ni ourlet visible, une simple ligne fermée au fer.
const COUTURE = { hems: [[1.1, 122], [0.5, 116]], seams: [[0.9, 122], [0.4, 74]] };
function paintHeight(type, { seams, hems }, cut) {
  const canvas = canvasOf(SIZE), ctx = canvas.getContext('2d', { willReadFrequently: true }), { px } = sheetOf(type), sewn = isWhole(type) || isMoulded(type) || isImported(type) || modelOf(type).lapel ? COUTURE : STITCHES;
  const line = (path, cm, level) => { ctx.lineWidth = (cm / 100) * px; ctx.strokeStyle = `rgb(${level},${level},${level})`; ctx.stroke(path); };
  ctx.fillStyle = 'rgb(110,110,110)';
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.lineCap = ctx.lineJoin = 'round';
  sewn.hems.forEach(([w, l]) => line(hems, w, l));
  sewn.seams.forEach(([w, l]) => line(seams, w, l));
  // Légers plis de couture (fronçage naturel le long des poignets, empiècement dos et patte).
  for (const r of hemsOf(type)) {
    const y = hemLine(r, type, cut);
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
  if (modelOf(type).buttons) {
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
  if (modelOf(type).lapel) carveVeste(ctx, modelOf(type));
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

/** Relief des coutures et des ourlets. @param {number} [cut] retouche de la manche, en mètres */
export const seamNormals = (type, edges, cut) => texture(toCanvas(heightToNormal(paintHeight(type, edges, cut), SIZE, 2.2), SIZE), NoColorSpace);
/** Le même, repeint dans la même image quand un ourlet a changé de place. */
export function reseam(relief, type, edges, cut) {
  relief.image.getContext('2d').putImageData(new ImageData(heightToNormal(paintHeight(type, edges, cut), SIZE, 2.2), SIZE, SIZE), 0, 0);
  relief.needsUpdate = true;
}
export const baseTexture = () => texture(canvasOf(SIZE), SRGBColorSpace);

// Armures tissées fil à fil dans Blender (tools/couture/tissus.py), une tuile chacune :
// R,G = normale tangentielle · B = ombre au creux des fils · A = part de la seconde couleur, pour les étoffes de la tissuthèque (tools/couture/etoffes.py).
const WEAVE_SIDE = 256;
let tiles = {};
const weaveCache = new Map();

/** Donne les tuiles lues dans geometrie.bin. À appeler avant de créer un vêtement. @param {Record<string, { image: Uint8Array }>} woven */
export function setWeaves(woven) { tiles = woven; weaveCache.clear(); }
/** Ajoute la tuile d'une étoffe chargée à la demande. @param {string} name @param {{ image: Uint8Array, side: number }} tile quatre octets par pixel */
export function addWeave(name, tile) { tiles = { ...tiles, [name]: tile }; }
export const hasWeave = (name) => Object.hasOwn(tiles, name);

/** @param {string} name armure d'une fiche de `WEAVES` (tailoring.js) */
export function weaveTexture(name = 'popeline') {
  if (weaveCache.has(name)) return weaveCache.get(name);
  const source = tiles[name]?.image;
  if (!source) throw new Error(`Armure inconnue : ${name}`);
  const side = tiles[name].side ?? WEAVE_SIDE, tinted = source.length === 4 * side * side, data = tinted ? source : new Uint8Array(side * side * 4);
  if (!tinted) for (let i = 0; i < side * side; i++) for (let k = 0; k < 3; k++) data[4 * i + k] = source[3 * i + k];
  const tex = Object.assign(new DataTexture(data, side, side, RGBAFormat), {
    colorSpace: NoColorSpace, wrapS: RepeatWrapping, wrapT: RepeatWrapping, magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter,
    generateMipmaps: true, anisotropy: 8, premultiplyAlpha: false, needsUpdate: true,
  });
  weaveCache.set(name, tex);
  return tex;
}

/** La même armure en vraie carte de normales, pour une matière standard : l'ombre du bleu laisse place à la profondeur. */
export function weaveNormals(name) {
  const { data } = weaveTexture(name).image, flat = data.slice();
  for (let i = 0; i < flat.length; i += 4) {
    const x = data[i] / 127.5 - 1, y = data[i + 1] / 127.5 - 1;
    flat[i + 2] = Math.round((Math.sqrt(Math.max(0, 1 - x * x - y * y)) * 0.5 + 0.5) * 255); flat[i + 3] = 255;
  }
  // Un clone partage l'image de l'original : sans source à lui, il l'écraserait pour toutes les matières.
  return Object.assign(weaveTexture(name).clone(), { source: new TextureSource({ data: flat, width: WEAVE_SIDE, height: WEAVE_SIDE }), needsUpdate: true });
}

// Compatibilité : retourne la texture de trame par défaut du modèle.
export function detailNormals(type) {
  return weaveTexture(weaveOf({ type }).weave);
}
/** Un col d'une autre couleur que la pièce. */
export const collarApart = (design) => design.type === 'maillot' || design.galon === 'contraste';
export const collarTone = (design) => (collarApart(design) ? design.second : shade(design.corps, 0.02));
