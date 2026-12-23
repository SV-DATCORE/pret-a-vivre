// Fait d'une photo de tissu un carreau qui se répète sans couture visible : lumière égalisée, motif coupé à son rapport, bords fondus l'un dans l'autre.
import { rgbToHex } from '../core/color.js';
import { clamp, smoothstep } from '../core/sdf.js';

/** Côté d'une découpe, en pixels : un carreau n'est jamais plus grand. */
export const CUT = 512;
const LAP = 0.12, LEAST = 0.45, COARSE = 4; // bande où deux bords se fondent et plus petit rapport cherché, en parts de la découpe ; pas de la première recherche, en pixels
const FEATHER = 0.018, LONGER = 0.12; // largeur du fondu ; préférence pour un long rapport : à égalité, le motif se répète moins souvent
const CELLS = 32, GAIN = [0.6, 1.7], DARK = 6;

const terms = (x, y) => [1, x, y, x * x, x * y, y * y];
/** Résout un petit système symétrique par pivot de Gauss. @param {number[][]} rows une ligne par inconnue, second membre au bout */
function solved(rows) {
  const n = rows.length, m = rows.map((r) => [...r]);
  for (let c = 0; c < n; c++) {
    const best = m.reduce((b, r, i) => (i >= c && Math.abs(r[c]) > Math.abs(m[b][c]) ? i : b), c); [m[c], m[best]] = [m[best], m[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const k = m[r][c] / m[c][c]; for (let j = c; j <= n; j++) m[r][j] -= k * m[c][j]; }
  }
  return m.map((r, i) => r[n] / r[i]);
}

/**
 * Retire la lumière inégale d'une photo : un côté plus clair, des coins sombres. Le motif, lui, varie trop vite pour être pris pour une ombre.
 * @param {Uint8ClampedArray} data image RVBA @param {number} n côté, en pixels @returns {Uint8ClampedArray}
 */
export function evened(data, n) {
  const cell = n / CELLS, rows = Array.from({ length: 6 }, (_, k) => Array.from({ length: 7 }, (_v, j) => (j === k ? 1e-6 : 0))), out = new Uint8ClampedArray(data.length); let total = 0;
  for (let cy = 0; cy < CELLS; cy++) for (let cx = 0; cx < CELLS; cx++) {
    let sum = 0, count = 0;
    for (let y = Math.floor(cy * cell); y < Math.floor((cy + 1) * cell); y += 2) for (let x = Math.floor(cx * cell); x < Math.floor((cx + 1) * cell); x += 2) { const i = 4 * (y * n + x); sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]; count++; }
    const light = Math.log(sum / count + DARK), t = terms((2 * cx + 1) / CELLS - 1, (2 * cy + 1) / CELLS - 1);
    total += light; t.forEach((a, k) => { t.forEach((b, j) => { rows[k][j] += a * b; }); rows[k][6] += a * light; });
  }
  const mean = total / CELLS ** 2, s = solved(rows);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = 4 * (y * n + x), gain = clamp(Math.exp(mean - terms((2 * x + 1) / n - 1, (2 * y + 1) / n - 1).reduce((v, t, k) => v + t * s[k], 0)), ...GAIN);
    for (let k = 0; k < 3; k++) out[i + k] = data[i + k] * gain;
    out[i + 3] = 255;
  }
  return out;
}

const turned = (data, w, h) => { const out = new Uint8ClampedArray(data.length); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 4; k++) out[4 * (x * h + y) + k] = data[4 * (y * w + x) + k]; return out; };

/** Largeur où le motif recommence : la bande de gauche s'y retrouve presque. @returns {number} en pixels */
function repeatOf(data, w, h, lap) {
  const off = (at, step) => {
    let sum = 0, count = 0;
    for (let y = 0; y < h; y += step) for (let x = 0; x < lap; x += step) { const a = 4 * (y * w + x), b = a + 4 * at; for (let k = 0; k < 3; k++) sum += (data[a + k] - data[b + k]) ** 2; count++; }
    return (sum / count + 1) * (1 + LONGER * (1 - at / w)) ** 2;
  };
  const best = (from, to, by, step) => { let at = to, least = Infinity; for (let v = to; v >= from; v -= by) { const e = off(v, step); if (e < least) { least = e; at = v; } } return at; };
  const low = Math.round(w * LEAST), high = w - lap, near = best(low, high, 2, COARSE);
  return best(Math.max(low, near - 3), Math.min(high, near + 3), 1, 1);
}

/** Coupe la largeur à son rapport et fond la fin dans le début, le long du chemin où les deux se ressemblent le plus. */
function lapped(data, w, h) {
  const lap = Math.round(w * LAP), at = repeatOf(data, w, h, lap), cost = new Float32Array(lap * h), out = new Uint8ClampedArray(4 * at * h), feather = Math.max(1.5, w * FEATHER);
  for (let y = 0; y < h; y++) for (let x = 0; x < lap; x++) {
    const a = 4 * (y * w + x), b = a + 4 * at, own = (data[a] - data[b]) ** 2 + (data[a + 1] - data[b + 1]) ** 2 + (data[a + 2] - data[b + 2]) ** 2, i = y * lap + x;
    // Le chemin reste à l'écart des deux bords : le fondu doit y être achevé.
    const edge = x < feather || x > lap - 1 - feather ? 1e9 : 0;
    cost[i] = own + edge + (y ? Math.min(cost[i - lap], x ? cost[i - lap - 1] : Infinity, x < lap - 1 ? cost[i - lap + 1] : Infinity) : 0);
  }
  const path = new Int32Array(h);
  for (let y = h - 1, x = -1; y >= 0; y--) {
    const from = x < 0 ? 0 : Math.max(0, x - 1), to = x < 0 ? lap - 1 : Math.min(lap - 1, x + 1); let pick = from;
    for (let v = from; v <= to; v++) if (cost[y * lap + v] < cost[y * lap + pick]) pick = v;
    x = pick; path[y] = x;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < at; x++) {
    const a = 4 * (y * w + x), to = 4 * (y * at + x), share = x < lap ? smoothstep(-feather, feather, x - path[y]) : 1;
    for (let k = 0; k < 4; k++) out[to + k] = share < 1 ? data[a + k] * share + data[a + 4 * at + k] * (1 - share) : data[a + k];
  }
  return { data: out, w: at, h };
}

/** Le carreau à répéter. @param {Uint8ClampedArray} data découpe carrée, RVBA @param {number} n son côté @returns {{ data: Uint8ClampedArray, w: number, h: number }} */
export function seamless(data, n) {
  const across = lapped(data, n, n), down = lapped(turned(across.data, across.w, across.h), across.h, across.w);
  return { data: turned(down.data, down.w, down.h), w: down.h, h: down.w };
}

const linear = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }, display = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
/** Teinte du tissu vu de loin, quand son motif ne se distingue plus. @param {Uint8ClampedArray} data @returns {string} `#rrggbb` */
export function toneOf(data) {
  const sum = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += linear(data[i + k]);
  return rgbToHex(sum.map((v) => display((4 * v) / data.length)));
}

/** Empreinte d'un carreau : la même photo, découpée pareil, donne le même nom. @returns {string} */
export function nameOf({ data, w }) {
  let a = 2166136261 ^ w, b = 5381;
  for (let i = 0; i < data.length; i++) { a = Math.imul(a ^ data[i], 16777619); b = (Math.imul(b, 33) + data[i]) | 0; }
  return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`.padEnd(8, '0');
}
