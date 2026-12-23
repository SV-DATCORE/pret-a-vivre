// Taille un vêtement dans une toile d'après la fiche de coupe : choisit la toile la plus proche, la met aux mesures du dessin, puis la coupe vraiment.
import { ARM_DIR, bonePos } from '../body/skeleton.js';
import { clamp, lerp, smoothstep } from '../core/sdf.js';
import { closed, cut, largest, opened, without } from './decoupe.js';
import { readAt } from './fiche.js';
import { BODY } from './reperes.js';

export const PIECE = { front: 0, back: 1, sleeveL: 2, sleeveR: 3, skirt: 4 }; // rang des pièces, comme dans tools/couture/toile.py
const DRAPE = 2e-5; // pas des écarts entre deux tombés, en mètres : même valeur dans tools/couture/fabrique.py
const ROW = 0.02, GAP = 0.004; // hauteur d'une tranche mesurée ; le tissu reste au moins à cette distance du corps
const DEPTH = 0.6; // la profondeur suit la largeur du dessin, mais moins : de face, elle ne se voit pas
const RATIO = [0.45, 1.8]; // au-delà, le tissu serait trop tassé ou trop étiré
const ARMHOLE = { low: 1.31, sink: 0.045 }; // bas de l'emmanchure d'une robe sans manches, et creux qu'elle fait vers le buste
const isSleeve = (piece) => piece === PIECE.sleeveL || piece === PIECE.sleeveR;
const S = bonePos('armL');

/** Points d'une toile dans un de ses tombés. */
export const draped = ({ position, drapes }, drape) => (drapes?.[drape] ? position.map((v, i) => v + drapes[drape][i] * DRAPE) : position);

/** Demi-largeurs d'une toile à chaque hauteur, vue de face, lissées. */
function widthsOf(toile, position) {
  const rows = new Map();
  toile.simIndex.forEach((s, i) => { if (isSleeve(toile.piece[i])) return; const r = Math.round(position[3 * s + 1] / ROW); rows.set(r, Math.max(rows.get(r) ?? 0, Math.abs(position[3 * s]))); });
  const [low, high] = [Math.min(...rows.keys()), Math.max(...rows.keys())], raw = Array.from({ length: high - low + 1 }, (_, k) => rows.get(low + k) ?? 0);
  const soft = raw.map((v, k) => { let sum = 0, n = 0; for (let d = -2; d <= 2; d++) if (raw[k + d]) { const g = 3 - Math.abs(d); sum += raw[k + d] * g; n += g; } return n ? sum / n : v; });
  return { bas: low * ROW, haut: high * ROW, at: (y) => readAt(soft, { bas: low * ROW, haut: high * ROW }, y) };
}

const wanted = (fiche, side, y) => readAt(fiche.profil[side], fiche.profil, y);
const mean = (fiche, y) => (wanted(fiche, 'gauche', y) + wanted(fiche, 'droite', y)) / 2;

/** La toile et le tombé qui demandent le moins de retouches. @param {Record<string, object>} toiles */
export function closest(fiche, toiles) {
  const heights = []; for (let y = fiche.ourlet + 0.02; y < 1.3; y += 0.04) heights.push(y);
  let best = null;
  for (const [name, toile] of Object.entries(toiles)) for (const drape of ['droite', ...Object.keys(toile.drapes ?? {})]) {
    const { at } = widthsOf(toile, draped(toile, drape)), away = heights.map((y) => Math.log(mean(fiche, y) / at(y)));
    // Une retouche régulière se voit moins qu'une retouche qui change d'une hauteur à l'autre.
    const middle = away.reduce((s, v) => s + v, 0) / away.length, score = away.reduce((s, v) => s + Math.abs(v - middle) + 0.35 * Math.abs(v), 0) / away.length;
    if (!best || score < best.score) best = { name, drape, score };
  }
  return best;
}

/** Hauteur de la ligne d'épaule à une distance du milieu, lue sur la couture entre le devant et le dos. */
function shoulderLine(toile, position) {
  const front = new Set(), seam = [];
  toile.simIndex.forEach((s, i) => { if (toile.piece[i] === PIECE.front) front.add(s); });
  toile.simIndex.forEach((s, i) => { if (toile.piece[i] === PIECE.back && front.has(s) && position[3 * s + 1] > 1.44) seam.push([Math.abs(position[3 * s]), position[3 * s + 1]]); });
  seam.sort((a, b) => a[0] - b[0]);
  return (x) => { const k = seam.findIndex(([at]) => at >= x); if (k <= 0) return (k < 0 ? seam.at(-1) : seam[0])[1]; const [a, b] = [seam[k - 1], seam[k]]; return lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0] || 1)); };
}

/** Met la toile aux largeurs et à la longueur du dessin, sans jamais entrer dans le corps. */
function shaped(toile, position, fiche, body) {
  const out = Float32Array.from(position), { at, bas } = widthsOf(toile, position), { manches, bustier } = fiche, sleeve = new Uint8Array(position.length / 3), torso = new Uint8Array(position.length / 3);
  toile.simIndex.forEach((s, i) => { if (isSleeve(toile.piece[i])) sleeve[s] = 1; else torso[s] = 1; });
  // Au-dessus de la poitrine, la carrure du mannequin commande ; seule l'emmanchure change alors la largeur.
  const [from, to] = bustier ? [BODY.armpit, BODY.armpit + 0.05] : manches ? [1.26, 1.42] : [1.3, 1.42];
  const short = Math.max(0, bas + 0.012 - fiche.ourlet), knee = 0.9; // une toile trop courte s'allonge sous les hanches
  for (let s = 0; s < torso.length; s++) {
    if (!torso[s]) continue;
    const [x, y, z] = position.subarray(3 * s, 3 * s + 3), low = y - short * smoothstep(knee, bas, y), side = x < 0 ? 'gauche' : 'droite';
    const ratio = lerp(clamp(wanted(fiche, side, low) / at(y), ...RATIO), 1, smoothstep(from, to, y)), middle = body.axis(low);
    let nx = x * ratio, nz = middle + (z - middle) * (1 + (ratio - 1) * DEPTH);
    const away = Math.hypot(nx, nz - middle), least = y < BODY.armpit + 0.02 ? body.reach(nx, low, nz) + Math.min(GAP, Math.max(0.002, Math.hypot(x, z - body.axis(y)) - body.reach(x, y, z))) : 0;
    if (away < least && away > 1e-4) { nx *= least / away; nz = middle + ((nz - middle) * least) / away; }
    out.set([nx, low, nz], 3 * s);
  }
  // La manche suit le bord de l'emmanchure, de moins en moins vers le coude.
  const seam = []; for (let s = 0; s < torso.length; s++) if (torso[s] && sleeve[s]) seam.push(s);
  for (let s = 0; s < sleeve.length; s++) {
    if (!sleeve[s] || torso[s]) continue;
    let near = -1, least = Infinity;
    for (const q of seam) { const d = (position[3 * s] - position[3 * q]) ** 2 + (position[3 * s + 1] - position[3 * q + 1]) ** 2 + (position[3 * s + 2] - position[3 * q + 2]) ** 2; if (d < least) { least = d; near = q; } }
    if (near < 0) continue;
    const share = 1 - smoothstep(0, 0.18, Math.sqrt(least));
    for (let k = 0; k < 3; k++) out[3 * s + k] += (out[3 * near + k] - position[3 * near + k]) * share;
  }
  return manches ? sleeved(out, torso, sleeve, manches) : out;
}

/** Repasse le tissu : chaque point rejoint le milieu de ses voisins, autant que `amount(p)` le permet. */
function ironed({ simTris }, position, amount, rounds = 8) {
  let out = Float32Array.from(position);
  const n = position.length / 3, much = Float32Array.from({ length: n }, (_, s) => amount(position.subarray(3 * s, 3 * s + 3)) * 0.6);
  for (let k = 0; k < rounds; k++) {
    const sum = new Float32Array(position.length), count = new Uint16Array(n);
    for (let t = 0; t < simTris.length; t++) { const a = simTris[t], b = simTris[t - (t % 3) + ((t + 1) % 3)]; for (const [i, j] of [[a, b], [b, a]]) { count[i]++; for (let q = 0; q < 3; q++) sum[3 * i + q] += out[3 * j + q]; } }
    out = out.map((v, i) => { const s = Math.floor(i / 3); return count[s] ? v + (sum[i] / count[s] - v) * much[s] : v; });
  }
  return out;
}

const SKIRT = 0.8; // la jupe élargie garde sinon les dents de sa trame au bord de sa silhouette
const LAID = 0.005; // jour laissé entre la peau et un tissu rabattu dessus
/**
 * Rabat le tissu sur la peau là où la toile montait plus haut que le vêtement dessiné : l'encolure, l'épaule et la tête de manche.
 * Une encolure coupée dans la toile bâillerait sinon autour du cou.
 */
function settled(toile, cloth, { manches, bustier }, skin) {
  const [from, to] = bustier ? [1.205, 1.25] : manches ? [1.38, 1.46] : [1.27, 1.4], position = ironed(toile, cloth, ([, y]) => smoothstep(from, to, y));
  const out = Float32Array.from(position), done = new Uint8Array(position.length / 3);
  toile.simIndex.forEach((s) => {
    if (done[s]) return;
    done[s] = 1;
    let p = Array.from(position.subarray(3 * s, 3 * s + 3));
    const amount = smoothstep(from, to, p[1]);
    // Deux passes : loin de la peau, la première ne vise pas encore le bon endroit. Sous le bras, une manche garde son aisance.
    if (amount > 0) for (let k = 0; k < 2; k++) {
      const near = skin(p), held = !near ? 0 : amount * (manches ? smoothstep(0, 0.5, near.normal[1]) : 1);
      // Repassé, le tissu a pu entrer un peu dans la peau : il en ressort toujours.
      if (near) { const move = near.away > LAID ? (near.away - LAID) * held : Math.min(0, near.away - LAID * 0.8); p = p.map((v, q) => v - near.normal[q] * move); }
    }
    out.set(p, 3 * s);
  });
  return out;
}

const ARM = 0.05; // rayon de la manche de la toile au milieu du bras, en mètres : le mannequin y tient avec 12 mm d'aisance
/** Donne aux manches l'ampleur du dessin, du haut du bras au poignet. */
function sleeved(position, torso, sleeve, { longueur, milieu, poignet }) {
  const out = Float32Array.from(position), end = Math.max(0.1, longueur);
  for (let s = 0; s < sleeve.length; s++) {
    if (!sleeve[s] || torso[s]) continue;
    const [x, y, z] = position.subarray(3 * s, 3 * s + 3), side = x < 0 ? -1 : 1, t = (Math.abs(x) - S[0]) * ARM_DIR[0] + (y - S[1]) * ARM_DIR[1], c = Math.max(0, t);
    const goal = lerp(milieu, poignet, clamp((t / end - 0.5) / 0.45)), grow = lerp(1, clamp(goal / lerp(ARM, 0.036, clamp(t / 0.55)), 1, 2.6), smoothstep(0.02, Math.min(0.2, end * 0.7), t));
    const foot = [side * (S[0] + ARM_DIR[0] * c), S[1] + ARM_DIR[1] * c, S[2]];
    out.set([x, y, z].map((v, k) => foot[k] + (v - foot[k]) * grow), 3 * s);
  }
  return out;
}

/**
 * Trait d'encolure sur le devant ou le dos : positif là où le tissu tombe. Les deux se rejoignent sur l'épaule.
 * @param {number} rim hauteur de l'épaule au bord de l'encolure
 */
function neckline({ forme, largeur, creux }, rim) {
  const nape = 0.022; // l'encolure du dos reste haute
  return ([x, y], front) => {
    const deep = Math.max(0.012, front ? rim - creux : nape), wide = Math.abs(x) / largeur, down = (rim - y) / deep;
    if (down <= 0) return (1 - wide) * largeur;
    if (front && forme === 'v') return (1 - down - wide) * largeur;
    // Un carré est un rond très tendu.
    const power = front && forme === 'carre' ? 7 : forme === 'bateau' ? 2.6 : 2;
    return (1 - (wide ** power + down ** power) ** (1 / power)) * largeur;
  };
}

/** Bord supérieur d'un bustier : cœur ou droit devant, droit dans le dos. */
function busted({ forme, creux }) {
  const side = Math.min(BODY.armpit - 0.012, 1.348), peak = Math.max(creux + (forme === 'coeur' ? 0.03 : 0), side), apex = 0.07;
  return ([x, y, z], middle) => {
    const ax = Math.abs(x), ahead = smoothstep(middle, middle + 0.05, z);
    const wave = ax < apex ? (forme === 'coeur' ? lerp(creux, peak, Math.sin((ax / apex) * (Math.PI / 2))) : peak) : lerp(peak, side, smoothstep(apex, 0.15, ax));
    return y - lerp(side - 0.012, wave, ahead);
  };
}

/** Coupe l'encolure, les emmanchures, les manches et l'ourlet. */
function trimmed(cloth, fiche, { rim, axis }) {
  const { bustier, manches, encolure, epaule, ourlet } = fiche, torso = (piece) => !isSleeve(piece);
  let out = manches ? cut(cloth, (_, [, t]) => t - manches.longueur, isSleeve) : without(cloth, isSleeve);
  if (bustier) { const edge = busted(encolure); out = cut(out, (p) => edge(p, axis(p[1])), torso); } else {
    const neck = neckline(encolure, rim(encolure.largeur) - 0.004), middle = (p, piece) => piece === PIECE.front || (piece === PIECE.skirt && p[2] > axis(p[1]));
    out = cut(out, (p, _, piece) => neck(p, middle(p, piece)), torso);
    // Sans manches, l'emmanchure va du bout de l'épaule dessiné au-dessous du bras.
    if (!manches) out = cut(out, ([x, y]) => { const up = clamp((y - ARMHOLE.low) / (rim(epaule) - ARMHOLE.low)); return y < ARMHOLE.low ? -1 : Math.abs(x) - lerp(0.17, epaule, Math.sqrt(up)) + ARMHOLE.sink * 0.25 * Math.sin(Math.PI * up); }, torso);
  }
  return largest(cut(out, ([, y]) => ourlet - y, torso));
}

/**
 * @param {object} fiche fiche de coupe (fiche.js)
 * @param {Record<string, object>} toiles robes de base cousues dans Blender (assets/toiles.bin)
 * @param {{ axis: Function, reach: Function, skin: Function }} body gabarit du corps
 * @param {{ name: string, drape: string }} [choice] toile imposée
 * @returns {object} pièce cousue, coupée et prête pour src/forge ; `toile` : nom de la toile, `tombe` : son tombé
 */
export function coupe(fiche, toiles, body, choice = closest(fiche, toiles)) {
  const toile = toiles[choice.name], smooth = ironed(toile, shaped(toile, draped(toile, choice.drape), fiche, body), ([, y]) => SKIRT * smoothstep(BODY.waist, BODY.waist - 0.08, y), 3), position = settled(toile, smooth, fiche, body.skin);
  const cloth = opened({ ...toile, position });
  return { ...closed(trimmed(cloth, fiche, { rim: shoulderLine(toile, position), axis: body.axis })), toile: choice.name, tombe: choice.drape };
}

/** Demi-largeur du vêtement fini de chaque côté, à une hauteur : `half(side, y)`. */
export function halves({ position, simIndex, piece }) {
  const rows = { gauche: new Map(), droite: new Map() };
  simIndex.forEach((s, i) => {
    if (isSleeve(piece[i])) return;
    const x = position[3 * s], side = rows[x < 0 ? 'gauche' : 'droite'], r = Math.round(position[3 * s + 1] / ROW);
    side.set(r, Math.max(side.get(r) ?? 0, Math.abs(x)));
  });
  const smooth = Object.fromEntries(Object.entries(rows).map(([side, map]) => {
    const keys = [...map.keys()], low = Math.min(...keys), high = Math.max(...keys);
    return [side, { list: Array.from({ length: high - low + 1 }, (_, k) => map.get(low + k) ?? map.get(low + k - 1) ?? map.get(low + k + 1) ?? 0.1), span: { bas: low * ROW, haut: high * ROW } }];
  }));
  return (side, y) => readAt(smooth[side].list, smooth[side].span, y);
}
