// Détoure une tenue sur une photo au fond chargé, à partir d'endroits touchés du doigt : un clic par couleur suffit d'ordinaire.
// Chaque pixel reçoit une probabilité d'après sa couleur, puis la partage avec ses voisins tant qu'aucun bord ne les sépare (marche aléatoire à graines).
import { clamp } from '../core/sdf.js';
import { flooded, frameOf, grown, pieces } from './grille.js';

const COARSE = 200; // largeur de la première passe, en pixels ; la seconde affine les bords à la taille réelle
const RIM = 0.05; // part du tour de l'image qu'une tache doit toucher pour passer pour du décor
const AIM = 3, STRAY = 4; // rayon où l’on cherche un endroit franc autour du doigt, en pixels de la première passe ; ce que coûte chaque pixel d’écart
const NEAR = 10, FAR = 26, PATCH = 0.05; // écart de couleur d'un pas à l'autre et avec le point touché ; plus grande tache prise autour d'un doigt, en part de l'image
const INKS = 5, GROUNDS = 12, SPREAD = [13, 5, 5]; // teintes retenues pour la tenue et pour le reste ; tolérance en clarté et en couleur : un pli change la clarté, pas la teinte
const TRUST = 0.035, EDGE = 0.012, LEAK = 1e-3; // poids de la couleur face aux voisins ; dureté des bords ; lien minimal entre voisins
const ROUNDS = { coarse: 260, fine: 40 }, BORDER = 0.02, SPECK = 0.05, GRAIN = 2e-4, HOLE = 1e-3; // bord de l'image ; plus petit morceau gardé, en part du plus grand ; grain et jours sans importance, en parts de l'image

/** Clarté et deux axes de couleur, proches de ce que l'œil sépare. */
function toned(data, count) {
  const line = Float32Array.from({ length: 256 }, (_, v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }), out = new Float32Array(count * 3);
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 0.138);
  for (let i = 0; i < count; i++) {
    const r = line[data[4 * i]], g = line[data[4 * i + 1]], b = line[data[4 * i + 2]], x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089);
    out[3 * i] = 116 * y - 16; out[3 * i + 1] = 500 * (x - y); out[3 * i + 2] = 200 * (y - z);
  }
  return out;
}
/** Image réduite par moyenne. */
function reduced(tone, w, h, nw, nh) {
  const out = new Float32Array(nw * nh * 3), n = new Uint16Array(nw * nh);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = Math.min(nh - 1, Math.floor((y * nh) / h)) * nw + Math.min(nw - 1, Math.floor((x * nw) / w)), i = y * w + x; n[o]++; for (let k = 0; k < 3; k++) out[3 * o + k] += tone[3 * i + k]; }
  return out.map((v, i) => v / (n[Math.floor(i / 3)] || 1));
}
const apart = (tone, i, j) => Math.hypot(tone[3 * i] - tone[3 * j], tone[3 * i + 1] - tone[3 * j + 1], tone[3 * i + 2] - tone[3 * j + 2]);

/** Endroits francs autour du doigt, du meilleur au moins bon : un doigt vise mal, et un bord mêle deux couleurs. */
function aimed(tone, w, h, x, y) {
  const cx = clamp(Math.round(x), 1, w - 2), cy = clamp(Math.round(y), 1, h - 2), all = [];
  for (let py = Math.max(1, cy - AIM); py <= Math.min(h - 2, cy + AIM); py++) for (let px = Math.max(1, cx - AIM); px <= Math.min(w - 2, cx + AIM); px++) {
    const i = py * w + px;
    all.push({ i, rough: Math.max(...[-1, 1, -w, w].map((d) => apart(tone, i, i + d))) + Math.hypot(px - cx, py - cy) * STRAY });
  }
  return all.sort((a, b) => a.rough - b.rough).map(({ i }) => i);
}
/** Tache de même couleur autour d'un endroit, limitée à `most` pixels. */
function patch(tone, w, h, seed, most) {
  const out = new Uint8Array(w * h), queue = [seed];
  out[seed] = 1;
  for (let k = 0; k < queue.length && k < most; k++) {
    const i = queue[k], px = i % w;
    for (const j of [px > 0 ? i - 1 : -1, px < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < out.length && !out[j] && apart(tone, i, j) < NEAR && apart(tone, seed, j) < FAR) { out[j] = 1; queue.push(j); }
  }
  return out;
}
/** Une tache qui file jusqu'au bord de l'image est du décor. */
const escapes = (mask, w, h) => frameOf(w, h).filter((i) => mask[i]).length > (w + h) * RIM;
/** Où commence la tenue pour un doigt posé dessus : si l'endroit visé est du décor, on prend l'autre côté du bord. */
function seedOf(tone, w, h, { x, y, on }) {
  const spots = aimed(tone, w, h, x, y), [first] = spots;
  if (!on || !escapes(patch(tone, w, h, first, Infinity), w, h)) return first;
  const other = spots.find((i) => apart(tone, i, first) > FAR && !escapes(patch(tone, w, h, i, Infinity), w, h));
  return other ?? first;
}

/** Teintes principales d'un groupe de pixels : k-moyennes, départs pris loin les uns des autres. */
function palette(tone, on, count) {
  const all = []; on.forEach((v, i) => { if (v) all.push(i); });
  const step = Math.max(1, Math.floor(all.length / 4000)), list = all.filter((_, k) => k % step === 0);
  if (!list.length) return [];
  const at = (i) => [tone[3 * i], tone[3 * i + 1], tone[3 * i + 2]], away = (a, b) => ((a[0] - b[0]) / 2) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  let centers = [at(list[0])];
  while (centers.length < count) { let far = null, most = 16; for (const i of list) { const c = at(i), d = Math.min(...centers.map((q) => away(c, q))); if (d > most) { most = d; far = c; } } if (!far) break; centers = [...centers, far]; }
  for (let round = 0; round < 6; round++) {
    const sums = centers.map(() => [0, 0, 0, 0]);
    for (const i of list) { const c = at(i), near = centers.reduce((best, q, k) => (away(c, q) < away(c, centers[best]) ? k : best), 0); sums[near][3]++; for (let k = 0; k < 3; k++) sums[near][k] += c[k]; }
    centers = centers.map((c, k) => (sums[k][3] ? [0, 1, 2].map((q) => sums[k][q] / sums[k][3]) : c));
  }
  return centers;
}
const cost = (tone, i, centers) => { let least = Infinity; for (const c of centers) { let d = 0; for (let k = 0; k < 3; k++) d += ((tone[3 * i + k] - c[k]) / SPREAD[k]) ** 2; if (d < least) least = d; } return least; };

/** Probabilité d'être la tenue, d'après la seule couleur. */
const likely = (tone, count, cloth, ground) => Float32Array.from({ length: count }, (_, i) => 1 / (1 + Math.exp(clamp((cost(tone, i, cloth) - cost(tone, i, ground)) / 2, -12, 12))));

/** Partage les probabilités entre voisins. `fixed` : 1 pour la tenue, 0 pour le reste, -1 ailleurs. */
function spread(tone, w, h, prior, fixed, start, rounds) {
  const x = Float32Array.from(start), n = w * h, right = new Float32Array(n), down = new Float32Array(n), link = (i, j) => Math.exp(-EDGE * apart(tone, i, j) ** 2) + LEAK;
  for (let i = 0; i < n; i++) { if (i % w < w - 1) right[i] = link(i, i + 1); if (i + w < n) down[i] = link(i, i + w); if (fixed[i] >= 0) x[i] = fixed[i]; }
  for (let k = 0; k < rounds; k++) for (let odd = 0; odd < 2; odd++) for (let y = 0; y < h; y++) for (let q = (y + odd) % 2; q < w; q += 2) {
    const i = y * w + q;
    if (fixed[i] >= 0) continue;
    const l = q > 0 ? right[i - 1] : 0, r = right[i], u = y > 0 ? down[i - w] : 0, d = down[i], sum = TRUST + l + r + u + d;
    const next = (TRUST * prior[i] + l * (l && x[i - 1]) + r * (r && x[i + 1]) + u * (u && x[i - w]) + d * (d && x[i + w])) / sum;
    x[i] += (next - x[i]) * 1.6;
  }
  return x;
}

/**
 * @param {Uint8ClampedArray} data pixels RVBA @param {{ x: number, y: number, on: boolean }[]} touches endroits touchés : sur la tenue (`on`) ou sur ce qu'il faut en retirer
 * @returns {{ mask: Uint8Array, ground: Uint8Array, plain: boolean }|null} même forme que `cutOut` ; `null` tant que la tenue n'a pas été touchée
 */
export function coupure(data, w, h, touches) {
  if (!touches.some((t) => t.on)) return null;
  const full = toned(data, w * h), nw = Math.min(w, COARSE), nh = Math.max(1, Math.round((h * nw) / w)), tone = reduced(full, w, h, nw, nh), n = nw * nh;
  // Changer d'avis efface le point d'avant : toucher deux fois au même endroit ne laisse que le dernier choix.
  const spots = touches.reduce((before, { x, y, on }) => { const at = seedOf(tone, nw, nh, { x: (x * nw) / w, y: (y * nh) / h, on }), around = patch(tone, nw, nh, at, n * PATCH); return [...before.filter((s) => s.on === on || !around[s.at]), { x, y, on, at, around }]; }, []);
  if (!spots.some((s) => s.on)) return null;
  const seeds = new Int8Array(n).fill(-1);
  spots.forEach(({ around, on }) => around.forEach((v, i) => { if (v) seeds[i] = Number(on); }));
  const cloth = palette(tone, seeds.map((v) => (v === 1 ? 1 : 0)), INKS * spots.filter((s) => s.on).length);
  // Le bord de l'image est presque toujours du décor ; s'il a la couleur de la tenue, on n'en dit rien.
  const rim = Math.max(1, Math.round(nw * BORDER)), border = Uint8Array.from(seeds, (v, i) => { const x = i % nw, y = Math.floor(i / nw); return (v < 0 && (x < rim || y < rim || x >= nw - rim || y >= nh - rim) && cost(tone, i, cloth) > 4) || v === 0 ? 1 : 0; });
  const fixed = Int8Array.from(seeds, (v, i) => (v >= 0 ? v : border[i] ? 0 : -1));
  let prob = likely(tone, n, cloth, palette(tone, border, GROUNDS));
  // Le premier tracé montre tout ce qui n'est pas la tenue, mannequin et meubles compris : le second s'en sert.
  for (let round = 0; round < 2; round++) { const out = Uint8Array.from(prob, (v, i) => (fixed[i] === 0 || (fixed[i] < 0 && cost(tone, i, cloth) > 9) ? 1 : 0)); const prior = likely(tone, n, cloth, palette(tone, out, GROUNDS)); prob = spread(tone, nw, nh, prior, fixed, prior, ROUNDS.coarse); }

  const large = Float32Array.from({ length: w * h }, (_, i) => prob[Math.min(nh - 1, Math.floor((Math.floor(i / w) * nh) / h)) * nw + Math.min(nw - 1, Math.floor(((i % w) * nw) / w))]);
  const rest = Uint8Array.from(prob, (v) => (v < 0.3 ? 1 : 0)), sure = Int8Array.from(large, (v) => (v > 0.97 ? 1 : v < 0.03 ? 0 : -1)), soft = spread(full, w, h, likely(full, w * h, cloth, palette(tone, rest, GROUNDS)), sure, large, ROUNDS.fine);
  const raw = grown(grown(Uint8Array.from(soft, (v) => (v > 0.5 ? 1 : 0)), w, h, 1), w, h, -1), asked = spots.filter((s) => s.on).map(({ x, y }) => Math.round(y) * w + Math.round(x));
  // On garde ce qui a été touché, et les grands morceaux tout proches : une manche séparée du buste par un bras.
  const parts = pieces(raw, w, h).filter((p, k) => k === 0 || p.area > w * h * GRAIN), holds = (p) => asked.some((i) => near(p, i, w) && p.mask[i]), main = parts.filter(holds), biggest = main[0]?.area ?? 0;
  const kept = parts.filter((p) => main.includes(p) || (p.area > biggest * SPECK && asked.some((i) => near(p, i, w))));
  if (!kept.length) return null;
  const cut = kept.reduce((all, p) => all.map((v, i) => v | p.mask[i]), new Uint8Array(w * h)), outside = flooded(cut, w, h, frameOf(w, h)), holes = pieces(outside.map((v, i) => (v || cut[i] ? 0 : 1)), w, h).filter((p) => p.area >= w * h * HOLE);
  const mask = cut.map((v, i) => (v || (!outside[i] && !holes.some((p) => p.mask[i])) ? 1 : 0));
  return { mask, ground: mask.map((v) => 1 - v), plain: false };
}
const near = ({ box: [x0, y0, x1, y1] }, i, w) => { const x = i % w, y = Math.floor(i / w); return x >= x0 && x <= x1 && y >= y0 && y <= y1; };
