// Les pièces posées sur le dessin : où elles tombent, le trait que suivent le fil et les ciseaux, et les coutures qui les séparent.
import { clamp, lerp, smoothstep } from '../core/sdf.js';
import { evened, traced } from '../dessin/contour.js';
import { grown, pieces } from '../dessin/grille.js';
import { REGION } from '../garment/atlas.js';

/** Plus grand dessin que la table reçoit, en mètres, et papier laissé autour de la tenue. */
export const FEUILLE = { w: 1.36, h: 1.66, air: 0.13 };
/** Dessus du verre, au-dessus de l'axe sur lequel la table s'incline. */
export const VERRE = 0.028;
const EDGE = 0.024; // tissu et trait dessiné ne s'écartent jamais davantage : entre les deux, les ciseaux suivent le dessin, en mètres
const GRAIN = 0.003, STEP = 0.008, SOFT = 3; // finesse du relevé, pas du trait, en mètres, et lissage de l'escalier des cases
/** Pièces qui se découpent ensemble : le devant cache le dos, on les taille d'un seul coup. */
export const ZONES = ['buste', 'mancheG', 'mancheD', 'jupe'];
const ZONE = { [REGION.front]: 0, [REGION.back]: 0, [REGION.sleeveL]: 1, [REGION.sleeveR]: 2, [REGION.skirt]: 3 };
export const zoneOf = (part) => ZONE[part] ?? 0;

/** Pièce du patron de chaque point de la feuille, sous son numéro (`REGION`). @returns {Uint8Array} */
export const partsOf = (uv, layout) => Uint8Array.from({ length: uv.length / 2 }, (_, i) => layout.find([uv[2 * i], uv[2 * i + 1]])?.id ?? REGION.front);

/**
 * Pose la tenue à plat au milieu de la table, grandeur nature, ou un peu réduite si le dessin étire trop la silhouette.
 * @param {{ at: Float32Array, k: number }} plat place de chaque point sur le dessin, en pixels de l'image lue, et mètres par pixel
 * @returns {{ flat: Float32Array, scale: number, sheet: { w: number, h: number }, from: number[] }} `flat` : mètres depuis le milieu, vers la droite et vers le haut du dessin ;
 *   `sheet` : taille du papier ; `from` : la partie de l'image qu'il montre, `[x, y, largeur, hauteur]` en pixels
 */
export function posee({ at, k }) {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < at.length; i += 2) { x0 = Math.min(x0, at[i]); x1 = Math.max(x1, at[i]); y0 = Math.min(y0, at[i + 1]); y1 = Math.max(y1, at[i + 1]); }
  const { w, h, air } = FEUILLE, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, wide = (x1 - x0) * k, high = (y1 - y0) * k, scale = Math.min(1, (w - 2 * air) / wide, (h - 2 * air) / high), m = k * scale;
  const sheet = { w: wide * scale + 2 * air, h: high * scale + 2 * air };
  return { flat: at.map((v, i) => (i % 2 ? cy - v : v - cx) * m), scale, sheet, from: [cx - sheet.w / m / 2, cy - sheet.h / m / 2, sheet.w / m, sheet.h / m] };
}

/** Sens d'une manche posée à plat, de l'épaule au poignet : sur la feuille, l'épaule est en haut. */
function downSleeve(own, at, uv) {
  const [low, high] = own.reduce(([a, b], i) => [Math.min(a, uv[2 * i + 1]), Math.max(b, uv[2 * i + 1])], [Infinity, -Infinity]), fifth = (high - low) / 5;
  const mean = (test) => { const some = own.filter((i) => test(uv[2 * i + 1])); return [0, 1].map((c) => some.reduce((s, i) => s + at[2 * i + c], 0) / some.length); };
  const [ax, ay] = mean((v) => v >= high - fifth), [bx, by] = mean((v) => v <= low + fifth), l = Math.hypot(bx - ax, by - ay) || 1;
  return [(bx - ax) / l, (by - ay) / l];
}
const HEM = 0.16, REST = 0.032, LANES = 28; // longueur sur laquelle le bas d'une pièce s'étire, écart rattrapé au plus, en mètres, et bandes relevées en travers
const SPREADS = [[REGION.front, REGION.back, REGION.skirt], [REGION.sleeveL], [REGION.sleeveR]];
/** Ce qui manque à chaque bande d'un bas de pièce pour finir sur le trait dessiné, en pixels ; les bandes sans réponse prennent celle d'à côté. */
function missing(lanes, on, [dx, dy], most) {
  const found = lanes.map(([x, y]) => {
    const start = on(x, y), way = start ? 1 : -1;
    for (let n = 0.5; n <= most; n += 0.5) if (on(x + dx * n * way, y + dy * n * way) !== start) return n * way;
    return null;
  });
  const known = found.map((v, i) => (v === null ? null : i)).filter((i) => i !== null);
  if (!known.length) return lanes.map(() => 0);
  const full = found.map((v, i) => v ?? found[known.reduce((best, k) => (Math.abs(k - i) < Math.abs(best - i) ? k : best))]);
  return full.map((_, i) => { const near = full.slice(Math.max(0, i - 2), i + 3); return near.reduce((a, b) => a + b, 0) / near.length; });
}
/**
 * Mène l'ourlet et les poignets jusqu'au bord du dessin : la tenue cousue est parfois un peu plus courte que son image.
 * @param {{ at: Float32Array, k: number }} plat @param {{ parts: Uint8Array, uv: Float32Array }} feuille @param {{ mask: Uint8Array, w: number }} dessin
 * @returns {Float32Array} les nouvelles places, en pixels de l'image lue
 */
export function bordee({ at, k }, { parts, uv }, { mask, w }) {
  const out = Float32Array.from(at), h = mask.length / w, on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && mask[Math.floor(y) * w + Math.floor(x)] === 1;
  for (const spread of SPREADS) {
    const own = Array.from(parts, (p, i) => (spread.includes(p) ? i : -1)).filter((i) => i >= 0);
    if (!own.length) continue;
    const dir = spread.length > 1 ? [0, 1] : downSleeve(own, at, uv), far = (i) => at[2 * i] * dir[0] + at[2 * i + 1] * dir[1], side = (i) => at[2 * i] * -dir[1] + at[2 * i + 1] * dir[0];
    const end = own.reduce((m, i) => Math.max(m, far(i)), -Infinity), last = own.filter((i) => end - far(i) < HEM / k / 4), [a, b] = last.reduce(([lo, hi], i) => [Math.min(lo, side(i)), Math.max(hi, side(i))], [Infinity, -Infinity]), lane = (b - a) / LANES || 1;
    const lack = missing(Array.from({ length: LANES }, (_, n) => { const s = a + (n + 0.5) * lane; return [dir[0] * end - dir[1] * s, dir[1] * end + dir[0] * s]; }), on, dir, REST / k);
    for (const i of own) {
      const share = 1 - smoothstep(0, HEM / k, end - far(i));
      if (!share) continue;
      const s = clamp((side(i) - a) / lane - 0.5, 0, LANES - 1), n = Math.min(LANES - 2, Math.floor(s)), pull = share * lerp(lack[n], lack[n + 1], s - n);
      out[2 * i] += dir[0] * pull; out[2 * i + 1] += dir[1] * pull;
    }
  }
  return out;
}

/** Cases couvertes par les triangles de chaque zone. */
function relevee({ flat, index, parts }, { w, h }) {
  const cols = Math.ceil(w / GRAIN), rows = Math.ceil(h / GRAIN), masks = ZONES.map(() => new Uint8Array(cols * rows));
  const X = (i) => (flat[2 * i] + w / 2) / GRAIN - 0.5, Y = (i) => (h / 2 - flat[2 * i + 1]) / GRAIN - 0.5;
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t], index[t + 1], index[t + 2]], [ax, ay, bx, by, cx, cy] = [X(a), Y(a), X(b), Y(b), X(c), Y(c)], mask = masks[zoneOf(parts[a])], det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    // Un triangle vu par la tranche n'a pas de surface : ses sommets marquent quand même leur case.
    for (const [x, y] of [[ax, ay], [bx, by], [cx, cy]]) mask[Math.min(rows - 1, Math.max(0, Math.round(y))) * cols + Math.min(cols - 1, Math.max(0, Math.round(x)))] = 1;
    if (Math.abs(det) < 1e-6) continue;
    for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy))); y <= Math.min(rows - 1, Math.max(ay, by, cy)); y++) for (let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); x <= Math.min(cols - 1, Math.max(ax, bx, cx)); x++) {
      const q = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / det, r = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / det;
      if (q >= -1e-6 && r >= -1e-6 && q + r <= 1 + 1e-6) mask[y * cols + x] = 1;
    }
  }
  return { masks, cols, rows };
}

export const lengthOf = (line, closed = false) => line.reduce((sum, p, i) => { const q = i ? line[i - 1] : closed ? line.at(-1) : p; return sum + Math.hypot(p[0] - q[0], p[1] - q[1]); }, 0);
/** Contour fermé d'un masque, à pas égaux, en mètres. Il part de l'ourlet, à gauche, et monte. */
function trait(mask, { cols, rows }, { w, h }) {
  const whole = grown(grown(mask, cols, rows, 2), cols, rows, -2), [body] = pieces(whole, cols, rows);
  if (!body) return [];
  const path = traced(body.mask, cols, rows), count = Math.max(24, Math.round((lengthOf(path, true) * GRAIN) / STEP));
  const line = evened(path, count, SOFT).map(([x, y]) => [(x + 0.5) * GRAIN - w / 2, h / 2 - (y + 0.5) * GRAIN]), low = line.reduce((best, [a, b], i) => (a + 1.5 * b < line[best][0] + 1.5 * line[best][1] ? i : best), 0);
  return [...line.slice(low), ...line.slice(0, low)];
}
/** Plus longue suite de points qui vérifient `test`, en tournant. */
function run(line, test) {
  const on = line.map(test), n = line.length;
  if (on.every(Boolean)) return line;
  let best = [];
  for (let i = 0; i < n; i++) { if (!on[i] || on[(i + n - 1) % n]) continue; const own = []; for (let k = 0; k < n && on[(i + k) % n]; k++) own.push(line[(i + k) % n]); if (own.length > best.length) best = own; }
  return best;
}

/** Le tissu posé, étendu jusqu'au trait dessiné quand il est tout près. */
function withDrawn(cloth, { cols, rows }, { mask, w, from: [x, y, wide, high] }) {
  const near = grown(cloth, cols, rows, Math.round(EDGE / GRAIN)), h = mask.length / w;
  return cloth.map((v, i) => {
    if (v || !near[i]) return v;
    const c = i % cols, px = Math.floor(x + ((c + 0.5) / cols) * wide), py = Math.floor(y + (((i - c) / cols + 0.5) / rows) * high);
    return px >= 0 && px < w && py >= 0 && py < h ? mask[py * w + px] : 0;
  });
}
/**
 * Le trait de coupe et les coutures de la tenue posée.
 * @param {{ flat: Float32Array, index: ArrayLike<number>, parts: Uint8Array }} tenue @param {{ w: number, h: number }} sheet
 * @param {{ mask: Uint8Array, w: number, from: number[] }} [dessin] la tenue telle qu'elle est dessinée, et la partie de l'image posée sur le papier (`posee`)
 * @returns {{ outline: number[][], seams: { zone: string, line: number[][] }[], length: number }} points `[droite, haut]`, en mètres ; `length` : chemin des ciseaux
 */
export function coupee(tenue, sheet, dessin = null) {
  const { masks, cols, rows } = relevee(tenue, sheet), grid = { cols, rows }, [trunk, ...others] = masks, cloth = trunk.map((_, i) => (masks.some((m) => m[i]) ? 1 : 0)), union = dessin ? withDrawn(cloth, grid, dessin) : cloth, outline = trait(union, grid, sheet), edge = trait(trunk, grid, sheet);
  // Une manche ou une jupe se sépare du buste là où leurs deux bords se touchent.
  const seams = others.map((mask, k) => {
    if (!mask.includes(1)) return null;
    const near = grown(mask, cols, rows, 3), core = grown(union, cols, rows, -2), at = ([a, b]) => Math.min(rows - 1, Math.max(0, Math.round((sheet.h / 2 - b) / GRAIN - 0.5))) * cols + Math.min(cols - 1, Math.max(0, Math.round((a + sheet.w / 2) / GRAIN - 0.5)));
    return { zone: ZONES[k + 1], line: run(edge, (p) => near[at(p)] === 1 && core[at(p)] === 1) };
  }).filter((seam) => seam && seam.line.length > 3);
  return { outline, seams, length: lengthOf(outline, true) };
}

/** Point et direction à une part `t` du chemin, points à pas égaux. @param {number[][]} line @param {number} t @param {boolean} [closed] */
export function along(line, t, closed = false) {
  const n = line.length, last = closed ? n : n - 1, s = Math.min(last - 1e-6, Math.max(0, t * last)), i = Math.floor(s), f = s - i, at = (k) => line[closed ? (k + n) % n : Math.min(n - 1, Math.max(0, k))], [p, q] = [at(i), at(i + 1)];
  // La direction se prend d'un peu plus loin : les ciseaux ne tremblent pas à chaque point.
  const [a, b] = [at(i - 3), at(i + 4)], way = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...way) || 1;
  return { at: [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f], way: [way[0] / l, way[1] / l] };
}
