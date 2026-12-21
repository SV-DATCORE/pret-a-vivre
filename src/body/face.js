// Visage et coiffures du modèle, en champs de distance. Un style de figurine : doux, souriant, jamais réaliste à moitié.
import { clamp, cone, ellipsoid, smax, smin, smoothstep } from '../core/sdf.js';

const mirror = (f) => (p) => f([Math.abs(p[0]), p[1], p[2]]);
// Même transformation pour le crâne, les traits, les yeux, les bijoux et la coiffure.
// La base du menton dégage le col, à stature constante.
const PIVOT = [0, 1.588, -0.012], SCALE = [.935, .99, .96], DROP = [0, -.005, 0];
export const toFace = (p) => p.map((v, i) => (v - PIVOT[i]) * SCALE[i] + PIVOT[i] + DROP[i]);
const zoom = (f) => (p) => f(p.map((v, i) => (v - DROP[i] - PIVOT[i]) / SCALE[i] + PIVOT[i])) * SCALE[0];
export const FACE_SCALE = SCALE[2];
export const neck = (p) => cone(p, [0, 1.43, -0.026], [0, 1.618, -0.016], 0.047, 0.038);

const skull = (p) => ellipsoid(p, [0, 1.712, -0.014], [0.0815, 0.092, 0.1]);
const ear = mirror((p) => smax(ellipsoid(p, [0.082, 1.668, -0.008], [0.0105, 0.024, 0.0155]), -ellipsoid(p, [0.0925, 1.67, -0.002], [0.0058, 0.015, 0.009]), 0.005));
const side = (p) => {
  const jaw = cone(p, [0.046, 1.636, 0.0], [0.011, 1.6, 0.052], 0.0215, 0.0165);
  return smin(jaw, ellipsoid(p, [0.034, 1.645, 0.054], [0.028, 0.025, 0.026]), 0.026);
};
// Les deux moitiés se fondent l'une dans l'autre : pas de pli au milieu du menton.
const features = (p) => {
  const face = ellipsoid(p, [0, 1.662, 0.02], [0.068, 0.077, 0.072]), chin = ellipsoid(p, [0, 1.598, 0.055], [0.019, 0.0155, 0.0165]);
  return smin(smin(face, smin(side(p), side([-p[0], p[1], p[2]]), 0.03), 0.03), chin, 0.026);
};
const nose = (p) => {
  const bridge = cone(p, [0, 1.688, 0.084], [0, 1.6585, 0.0968], 0.0032, 0.006), tip = ellipsoid(p, [0, 1.6525, 0.0995], [0.0092, 0.0082, 0.0098]);
  const wings = mirror((q) => ellipsoid(q, [0.0078, 1.6497, 0.0925], [0.0052, 0.0046, 0.0066]))(p);
  return smin(smin(bridge, tip, 0.01), wings, 0.0055);
};
const shape = (p) => {
  const socket = mirror((q) => ellipsoid(q, [0.0331, 1.6775, 0.1], [0.0225, 0.017, 0.0185]))(p);
  return smin(smin(smax(smin(skull(p), features(p), 0.045), -socket, 0.014), nose(p), 0.0085), ear(p), 0.007);
};
export const head = (p) => smin(zoom(shape)(p), neck(p), 0.02);

// Lèvres et sourcils : un léger relief posé sur la peau, dont il suit exactement la courbure.
const raise = (height) => (p) => { const d = shape(p), t = height(Math.abs(p[0]), p[1]); return p[2] < 0 ? 1 : Math.max(d - t, -(d + 0.0035), -t * 0.8 - 0.0004); };
const bump = (n) => Math.sqrt(Math.max(0, 1 - n * n));
const MOUTH = { y: 1.6212, half: 0.0255, smile: 9.5 };
export const lips = zoom(raise((x, y) => {
  const k = x / MOUTH.half, middle = MOUTH.y + MOUTH.smile * x * x - 0.0007 * Math.exp(-((x / 0.005) ** 2));
  const top = 0.0062 * Math.max(0, 1 - k * k) ** 0.75 - 0.0011 * Math.exp(-((x / 0.0035) ** 2)), low = 0.0074 * Math.max(0, 1 - (k * 1.06) ** 2) ** 0.8;
  const v = y - middle, h = v > 0 ? top : low;
  if (h < 0.0005) return -0.003;
  const n = Math.abs(v) / h;
  return n > 1 ? -0.003 : (v > 0 ? 0.0021 : 0.0031) * bump(n * 0.98) * smoothstep(0, 0.2, n) * clamp(h / 0.003) - 0.0002;
}));
export const brows = zoom(raise((x, y) => {
  const t = (x - 0.0145) / 0.037;
  if (t < 0 || t > 1) return -0.003;
  const middle = 1.7015 + 0.0072 * Math.sin(Math.PI * Math.min(1, t * 0.78 + 0.06)) - 0.0035 * Math.max(0, t - 0.65), half = 0.0034 * Math.min(1, t * 9 + 0.35) * (1 - 0.6 * t ** 2.2);
  const n = Math.abs(y - middle) / half;
  return n > 1 ? -0.003 : 0.0024 * bump(n * 0.95) * smoothstep(1, 0.86, t);
}));

// --- Coiffures ---------------------------------------------------------------
const grow = (f, by) => (p) => f(p) - by;
// Le visage et les oreilles restent dégagés : la chevelure s'arrête à cette fenêtre.
const opening = (p, top = 1.742) => smin(ellipsoid(p, [0, (top + 1.574) / 2, 0.078], [0.0745, (top - 1.574) / 2, 0.072]), mirror((q) => ellipsoid(q, [0.088, 1.655, 0.012], [0.03, 0.046, 0.036]))(p), 0.02);
const nape = (p, y) => y - p[1] + Math.max(0, p[2]) * 0.6;

const CURLS = Array.from({ length: 190 }, (_, i) => {
  const t = (i + 0.5) / 190, y = 1 - 2 * t, r = Math.sqrt(1 - y * y), a = i * 2.39996, jitter = ((i * 7919) % 97) / 97;
  return { at: [Math.cos(a) * r * 0.094, 1.742 + y * 0.084, -0.022 + Math.sin(a) * r * 0.1], r: 0.0158 + jitter * 0.006 };
}).filter(({ at }) => at[1] > 1.67 && !(at[2] > 0.03 && at[1] < 1.763));
const afro = (p) => {
  const core = ellipsoid(p, [0, 1.742, -0.022], [0.094, 0.084, 0.1]);
  const curls = CURLS.reduce((d, c) => Math.min(d, Math.hypot(p[0] - c.at[0], p[1] - c.at[1], p[2] - c.at[2]) - c.r), 1);
  return smax(smax(smin(core, curls, 0.004), -opening(p, 1.742), 0.008), nape(p, 1.652), 0.012);
};
// Mèches : des sillons fins qui rayonnent depuis un point d'attache.
const strands = (p, from, count, depth) => {
  const [x, y, z] = p.map((v, i) => v - from[i]);
  return depth * Math.sin(Math.atan2(x, Math.hypot(y, z) * Math.sign(z * 0.6 - y || 1)) * count) * smoothstep(0.015, 0.05, Math.hypot(x, y, z));
};
const chignon = (p) => {
  const tie = [0, 1.79, -0.066], cap = smax(smax(grow(skull, 0.0075)(p) + strands(p, tie, 44, 0.0008), -opening(p, 1.747), 0.011), nape(p, 1.642), 0.012);
  const q = [p[0], p[1] - 1.822, p[2] + 0.078], turn = Math.atan2(q[0], q[2]);
  const bun = ellipsoid(p, [0, 1.822, -0.078], [0.041, 0.036, 0.04]) + 0.0017 * Math.sin(turn * 2 + q[1] * 230);
  return smin(smin(cap, cone(p, [0, 1.784, -0.056], [0, 1.793, -0.062], 0.026, 0.026), 0.008), bun, 0.004);
};
const carre = (p) => {
  const crown = [0.02, 1.806, -0.01], shell = smin(grow(skull, 0.0155)(p), ellipsoid(p, [0, 1.648, -0.018], [0.0985, 0.075, 0.092]), 0.03);
  const part = 0.0045 * Math.exp(-(((p[0] - 0.03) / 0.005) ** 2)) * smoothstep(1.745, 1.79, p[1]) * smoothstep(-0.04, 0.02, p[2]);
  const face = smin(ellipsoid(p, [0.006, 1.648, 0.096], [0.068, 0.106, 0.078]), ellipsoid(p, [0, 1.6, 0.09], [0.062, 0.07, 0.074]), 0.02);
  const curl = 0.004 * smoothstep(1.64, 1.59, p[1]) * Math.cos((p[1] - 1.585) * 60);
  return smax(smax(shell + part - curl + strands(p, crown, 40, 0.0011), -face, 0.009), 1.592 + 0.035 * smoothstep(0.03, -0.05, p[2]) * clamp(1 - Math.abs(p[0]) / 0.09) - p[1], 0.014);
};
const court = (p) => {
  const fade = 0.0022 + 0.0085 * smoothstep(1.7, 1.765, p[1]), cap = smax(smax(skull(p) - fade, -opening(p, 1.752), 0.008), nape(p, 1.65), 0.012);
  // Le dessus, coiffé vers l'arrière en vagues souples.
  const flow = p[0] * 135 + Math.sin(p[2] * 46 + 1) * 1.3, wave = 0.0021 * Math.sin(flow) + 0.0008 * Math.sin(flow * 2.7);
  const top = smin(ellipsoid(p, [0.002, 1.789, -0.006], [0.062, 0.03, 0.078]), cone(p, [-0.026, 1.792, 0.05], [0.03, 1.798, 0.046], 0.018, 0.021), 0.024);
  return smin(cap, smax(top + wave, -opening(p, 1.752), 0.008), 0.016);
};
export const HAIR = Object.fromEntries(Object.entries({ boucles: afro, chignon, carre, court }).map(([name, f]) => [name, zoom(f)]));
