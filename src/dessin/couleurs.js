// Trie les couleurs d'une image détourée : le tissu, le trait, le papier, et la peau ou les cheveux d'une figurine.
import { distance, hexToRgb } from '../core/color.js';
import { quantize } from '../logo/quantize.js';
import { runAt } from './contour.js';
import { flooded, frameOf, grown, pieces } from './grille.js';

const COLORS = 9, MERGE = 34, LEAST = 0.004; // teintes au plus, écart en dessous duquel deux teintes n'en font qu'une, plus petite part gardée
const THIN = 0.12, STROKE = 110; // un trait disparaît presque quand on le rétrécit ; épaisseur rongée, en part de la largeur
const SHADE = 48, PALE = 0.3; // deux teintes si proches sont une même étoffe, à l'ombre et à la lumière ; encre qu'il faut à une couleur pâle pour être un trait sur le papier
const MIX = 14; // écart toléré entre une couleur et un mélange de tissu et d'encre
const LIVE = { away: 11, flat: 0.5 }; // écart moyen à la teinte retenue, et part de pixels pareils à leurs voisins, qui séparent une photo d'un dessin
const HEAD = { high: 0.24, least: 0.05, neck: 0.72, spread: 1.55 };

/** Tête d'une figurine : une masse étroite, un cou plus étroit encore, puis des épaules. Rend la hauteur du cou, ou `null`. */
export function neckOf(mask, w, h) {
  const [whole] = pieces(mask, w, h);
  if (!whole) return null;
  const [x0, y0, x1, y1] = whole.box, tall = y1 - y0, rows = [];
  let axis = null;
  for (let y = y0; y < y0 + tall * (HEAD.high + 0.12); y++) {
    if (axis === null) { let sum = 0, n = 0; for (let x = x0; x <= x1; x++) if (whole.mask[y * w + x]) { sum += x; n++; } if (n) axis = sum / n; }
    const run = axis === null ? null : runAt(whole.mask, w, y, axis, Math.round(tall * 0.03));
    if (run) { rows.push({ y, width: run[1] - run[0] + 1 }); axis = axis * 0.8 + ((run[0] + run[1]) / 2) * 0.2; }
  }
  let skull = 0;
  for (let i = 1; i < rows.length; i++) {
    const { y, width } = rows[i];
    if (y > y0 + tall * HEAD.high) return null;
    if (width >= rows[skull].width) { skull = i; continue; }
    if (rows[skull].width < tall * HEAD.least || width > rows[skull].width * HEAD.neck) continue;
    // Le cou : la ligne la plus étroite avant que les épaules s'ouvrent.
    const open = rows.findIndex((r, k) => k > i && r.width > rows[skull].width * HEAD.spread * 0.8 && r.width > width * HEAD.spread);
    if (open < 0) return null;
    return rows.slice(i, open + 1).reduce((low, r) => (r.width <= low.width ? r : low)).y;
  }
  return null;
}

/** La couleur est-elle un mélange de tissu et d'encre ? */
export function between(color, base, ink, least = 0.12) {
  const way = base.map((v, k) => ink[k] - v), t = color.reduce((s, v, k) => s + (v - base[k]) * way[k], 0) / (way.reduce((s, v) => s + v * v, 0) || 1);
  return t > least && t < 1.1 && distance(color, base.map((v, k) => v + way[k] * t)) < MIX;
}
/** Couleur moyenne du papier. */
function paperTone(data, ground) {
  const sum = [0, 0, 0]; let n = 0;
  for (let i = 0; i < ground.length; i += 7) if (ground[i]) { n++; for (let k = 0; k < 3; k++) sum[k] += data[4 * i + k]; }
  return n ? sum.map((v) => v / n) : null;
}
export const INK = [24, 20, 18]; // encre d'un trait de feutre ou de stylo

/**
 * Teintes de l'image, de la plus présente à la moins présente.
 * @param {Uint8ClampedArray} data pixels RVBA @param {Uint8Array} mask ce qui n'est pas le fond @param {Uint8Array} ground pixels de la couleur du fond
 * @returns {{ labels: Uint8Array, swatches: { hex: string, share: number, kind: 'tissu'|'trait'|'flou'|'papier'|'figure', on: boolean }[], neck: number|null }}
 *   `labels` : rang de la teinte de chaque pixel, plus un ; `on` : la teinte appartient à la tenue
 */
export function sorted(data, mask, ground, w, h) {
  const own = Uint8ClampedArray.from(data);
  mask.forEach((v, i) => { own[i * 4 + 3] = v ? 255 : 0; });
  const { labels, palette } = quantize(own, w, h, { colors: COLORS, merge: MERGE, minShare: LEAST }), neck = neckOf(mask, w, h);
  const count = new Array(palette.length + 1).fill(0), blank = count.slice(), head = count.slice(), core = count.slice(), left = count.slice();
  const [whole] = pieces(mask, w, h), [x0, y0, x1, y1] = whole?.box ?? [0, 0, 0, 0], tall = y1 - y0, axis = (x0 + x1) / 2;
  labels.forEach((l, i) => {
    if (!l) return;
    const x = i % w, y = (i - x) / w;
    count[l]++;
    if (ground[i]) blank[l]++;
    if (neck !== null && y < neck) head[l]++;
    if (neck !== null && y > neck + tall * 0.1 && y < neck + tall * 0.3 && Math.abs(x - axis) < tall * 0.07) core[l]++;
  });
  palette.forEach((_, k) => { grown(Uint8Array.from(labels, (l) => (l === k + 1 ? 1 : 0)), w, h, -Math.max(2, Math.round(w / STROKE))).forEach((v) => { left[k + 1] += v; }); });
  const all = count.reduce((s, n) => s + n, 0) || 1, heads = head.reduce((s, n) => s + n, 0) || 1, cores = core.reduce((s, n) => s + n, 0) || 1;
  const fine = palette.map((_, k) => left[k + 1] < count[k + 1] * THIN), inked = palette.map((hex, k) => fine[k] && distance(hexToRgb(hex), [0, 0, 0]) < 190);
  // Le bord flou d'un trait mélange l'encre et le papier : fin lui aussi, plus clair, et toujours collé au trait.
  const beside = grown(Uint8Array.from(labels, (l) => (l && inked[l - 1] ? 1 : 0)), w, h, 2), rim = count.map(() => 0);
  labels.forEach((l, i) => { if (l && beside[i]) rim[l]++; });
  // Un trait trop fin pour l'image se mêle au tissu qu'il traverse : sa couleur tombe entre les deux.
  const tones = palette.map(hexToRgb), inks = [INK, ...tones.filter((_, k) => inked[k])], paper = paperTone(data, ground), bases = (k) => [...tones.filter((_, m) => m !== k && !fine[m] && count[m + 1] > count[k + 1] * 2), ];
  const blended = (k) => fine[k] && inks.some((ink) => bases(k).some((base) => between(tones[k], base, ink)) || (paper && between(tones[k], paper, ink, PALE)));
  const kinds = palette.map((_, k) => {
    const n = k + 1;
    if (blank[n] > count[n] * 0.6) return 'papier';
    if (inked[k]) return 'trait';
    if (blended(k)) return rim[n] > count[n] * 0.7 ? 'flou' : 'trait';
    if (fine[k] && rim[n] > count[n] * 0.7) return 'flou';
    return neck !== null && head[n] > heads * 0.07 && core[n] < cores * 0.4 ? 'figure' : 'tissu';
  });
  // Un papier blanc à l'intérieur du trait est le tissu d'un dessin sans couleur ; dans un dessin colorié, il n'est que du papier.
  const dyed = kinds.reduce((s, kind, k) => s + (kind === 'tissu' ? count[k + 1] : 0), 0) / all, painted = dyed > 0.12;
  return { labels, neck, swatches: palette.map((hex, k) => ({ hex, share: count[k + 1] / all, kind: kinds[k], on: kinds[k] === 'tissu' || (kinds[k] === 'papier' && !painted) })) };
}

/** Part d'un morceau prise entre deux tissus, au-dessus et au-dessous : une rayure blanche l'est, le jour d'une encolure non. */
function betweenCloth({ mask, box: [x0, y0, x1, y1], area }, cloth, w, h) {
  let held = 0;
  for (let x = x0; x <= x1; x++) {
    let above = false, below = false, n = 0;
    for (let y = 0; y < y0 && !above; y++) above = cloth[y * w + x] === 1;
    for (let y = h - 1; y > y1 && !below; y--) below = cloth[y * w + x] === 1;
    for (let y = y0; y <= y1; y++) { const i = y * w + x; if (mask[i]) n++; else if (cloth[i] && !n) above = true; else if (cloth[i] && n) below = true; }
    if (above && below) held += n;
  }
  return held / area;
}

/** Jours minces sur lesquels la tenue s'est refermée : entre un bras et le buste, entre deux jambes, dans une encolure. Le fond y arrive du dehors. */
function slits({ labels, swatches, ground, cloth, mask }, w, h) {
  const walls = Uint8Array.from(labels, (l, i) => (l && !ground[i] && swatches[l - 1].kind !== 'figure' ? 1 : 0)), open = flooded(walls, w, h, frameOf(w, h));
  const parts = pieces(mask.map((v, i) => v & open[i]), w, h).filter((p) => betweenCloth(p, cloth, w, h) < 0.7);
  return parts.reduce((all, p) => all.map((v, i) => v | p.mask[i]), new Uint8Array(w * h));
}

const layer = (labels, swatches, keep) => Uint8Array.from(labels, (l) => (l && keep(swatches[l - 1]) ? 1 : 0));
/**
 * La tenue seule : ses teintes, les traits qui la touchent, sans trous d'épingle ni morceaux détachés.
 * @param {Uint8Array} [on] pixels gardés, ceux des teintes de la tenue sinon @param {Uint8Array|null} [ground] pixels de la couleur du fond
 * @returns {{ mask: Uint8Array, colored: Uint8Array }} `colored` : les pixels du masque dont la couleur est bien celle du tissu ou d'un trait
 */
export function worn(labels, swatches, w, h, on = layer(labels, swatches, (s) => s.on), ground = null) {
  const of = (keep) => layer(labels, swatches, keep), lines = of((s) => ['trait', 'flou'].includes(s.kind) && !s.on);
  // Un filet de couleur, comme le bord d'un bras dessiné, ne tient pas au vêtement : il casse quand on rétrécit.
  const reach = Math.max(1, Math.round(w / 200)), opened = (mask) => grown(grown(mask, w, h, -reach), w, h, reach + 1).map((v, i) => v & mask[i]), parts = pieces(opened(on), w, h);
  if (!parts.length) return { mask: on, colored: on };
  const cloth = parts.filter(({ area }) => area > parts[0].area * 0.008).reduce((sum, { mask }) => sum.map((v, i) => v | mask[i]), new Uint8Array(w * h)), total = cloth.reduce((s, v) => s + v, 0);
  // Du papier pris entre deux tissus est une rayure ou un empiècement blanc. Le jour entre une manche et le buste, étroit, donne sur le dehors.
  const wide = (parts[0].box[2] - parts[0].box[0]) * 0.35, shut = ({ mask }) => !grown(mask, w, h, 2).some((v, i) => v && !labels[i]);
  const paper = pieces(of((s) => s.kind === 'papier' && !s.on), w, h).filter((p) => p.area > 12 && p.area < total * 0.18 && (p.box[2] - p.box[0] > wide || shut(p)) && betweenCloth(p, cloth, w, h) > 0.7), full = paper.reduce((sum, { mask }) => sum.map((v, i) => v | mask[i]), cloth);
  // Le trait qui borde le tissu en fait partie ; entre deux morceaux, il les réunit. De proche en proche, le tissu regagne ses bords étroits.
  const bridge = grown(grown(full, w, h, reach * 2), w, h, -reach * 2);
  let joined = full.map((v, i) => v | (lines[i] & bridge[i]));
  for (let k = 0; k < 3; k++) joined = grown(joined, w, h, reach).map((v, i) => (joined[i] || (v && (on[i] || (lines[i] && !k))) ? 1 : 0));
  const [whole] = pieces(grown(grown(opened(joined), w, h, reach), w, h, -reach), w, h);
  // Un détail d'une autre teinte au milieu du tissu fait partie de la tenue ; un grand jour, non.
  const holes = pieces(whole.mask.map((v) => 1 - v), w, h).filter(({ area, box }) => area < whole.area * 0.03 && box[0] > 0 && box[1] > 0 && box[2] < w - 1 && box[3] < h - 1);
  const outside = ground && !swatches.some((s) => s.on && s.kind === 'papier') ? slits({ labels, swatches, ground, cloth: full, mask: whole.mask }, w, h) : null;
  const mask = whole.mask.map((v, i) => ((v || holes.some((o) => o.mask[i])) && !outside?.[i] ? 1 : 0));
  // Près du bord, un pixel clair est du papier ; au cœur du tissu, c'est un bouton ou un motif.
  const heart = grown(mask, w, h, -reach * 3);
  return { mask, colored: mask.map((v, i) => (v && (joined[i] || heart[i] || !whole.mask[i]) ? 1 : 0)) };
}

/** Une photo, ou un dessin ? Sur une photo, la lumière change la couleur d'un pixel à l'autre ; un dessin est fait d'aplats. */
export function isPhoto(data, labels, swatches, w) {
  const tones = swatches.map((s) => hexToRgb(s.hex)), jump = (i, j) => Math.max(...[0, 1, 2].map((k) => Math.abs(data[4 * i + k] - data[4 * j + k])));
  let away = 0, flat = 0, all = 0;
  labels.forEach((l, i) => { if (!l || i % w === w - 1 || i + w >= labels.length) return; all++; away += distance([data[4 * i], data[4 * i + 1], data[4 * i + 2]], tones[l - 1]); if (Math.max(jump(i, i + 1), jump(i, i + w)) <= 2) flat++; });
  return all > 0 && away / all > LIVE.away && flat / all < LIVE.flat;
}

/** Couleurs de la tenue, de la plus présente à la moins présente. L'ombre d'une étoffe n'est pas une autre couleur. */
export const mainColors = (swatches) => swatches.filter((s) => s.on).sort((a, b) => b.share - a.share).map((s) => s.hex)
  .reduce((all, hex) => (all.some((known) => distance(hexToRgb(known), hexToRgb(hex)) < SHADE) ? all : [...all, hex]), []);
