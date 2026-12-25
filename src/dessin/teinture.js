// Teint le tissu avec le dessin : les couleurs de l'image sont reportées sur la feuille de patron, à l'endroit où elles se voient de face.
import { ARM_DIR, bonePos } from '../body/skeleton.js';
import { clamp, lerp, smoothstep } from '../core/sdf.js';
import { distance, hexToRgb } from '../core/color.js';
import { between, INK } from './couleurs.js';
import { halves, PIECE } from './coupe.js';
import { onDrawing, STATIONS, through } from './fiche.js';
import { grown } from './grille.js';

const S = bonePos('armL'), CAP = 0.034; // tête de manche : même valeur que dans fiche.js
const INSET = 0.965; // le bord du dessin reste juste hors du vêtement : ni contour ni papier sur les côtés

/** Prolonge les couleurs du bord le long de chaque ligne, jusqu'à `reach` pixels : une ceinture ou une rayure garde sa hauteur sur le côté. `core` : milieu du tissu, laissé tel quel. */
function alongRows({ w, h, rgb, on }, core, reach) {
  for (let y = 0; y < h; y++) {
    const row = on.slice(y * w, (y + 1) * w);
    for (let x = 0; x < w; x++) {
      if (row[x]) continue;
      let from = x;
      while (from < w && !row[from]) from++;
      // Trou de `x` à `from - 1` : chaque moitié prend la couleur de son bord.
      for (let k = x; k < from; k++) {
        const left = x > 0 ? k - x + 1 : Infinity, right = from < w ? from - k : Infinity;
        if (core[y * w + k] || Math.min(left, right) > reach) continue;
        const source = 3 * (y * w + (left <= right ? x - 1 : from)), at = y * w + k;
        for (let c = 0; c < 3; c++) rgb[3 * at + c] = rgb[source + c];
        on[at] = 1;
      }
      x = from;
    }
  }
}

/**
 * L'étoffe : les couleurs de la tenue, prolongées au-delà de son bord. Le trait de contour, lui, disparaît.
 * @param {Uint8ClampedArray} data image RVBA @param {Uint8Array} mask la tenue
 * @param {{ lines?: Uint8Array, keep?: boolean }} [ink] `lines` : pixels du trait ; `keep` : garder les traits intérieurs
 * @returns {{ data: Float32Array, w: number, h: number }} couleurs entre 0 et 255, trois par pixel
 */
export function etoffe(data, mask, w, h, { lines = null, keep = true } = {}) {
  const edge = Math.max(1, Math.round(w / 220)), inner = grown(mask, w, h, -edge), deep = lines && grown(mask, w, h, -Math.max(2, Math.round(w / 55))), wide = lines && grown(lines, w, h, Math.max(1, Math.round(w / 350))), broad = lines && grown(lines, w, h, Math.max(1, Math.round(w / 170)));
  let level = { w, h, rgb: new Float32Array(w * h * 3), on: new Float32Array(w * h) };
  for (let i = 0; i < w * h; i++) {
    // Le trait de contour s'en va avec son bord flou ; les traits intérieurs restent si on les garde.
    if (!inner[i] || (lines && (deep[i] ? wide[i] && !keep : broad[i]))) continue;
    level.on[i] = 1;
    for (let k = 0; k < 3; k++) level.rgb[3 * i + k] = data[4 * i + k];
  }
  alongRows(level, grown(mask, w, h, -Math.max(2, Math.round(w / 55))), Math.round(w / 14));
  // Pyramide : chaque étage résume le précédent, puis les trous se remplissent en redescendant.
  const levels = [level];
  while (level.w > 1 || level.h > 1) {
    const nw = Math.ceil(level.w / 2), nh = Math.ceil(level.h / 2), next = { w: nw, h: nh, rgb: new Float32Array(nw * nh * 3), on: new Float32Array(nw * nh) };
    for (let y = 0; y < level.h; y++) for (let x = 0; x < level.w; x++) { const i = y * level.w + x, o = (y >> 1) * nw + (x >> 1), a = level.on[i]; if (!a) continue; next.on[o] += a; for (let k = 0; k < 3; k++) next.rgb[3 * o + k] += level.rgb[3 * i + k] * a; }
    for (let o = 0; o < nw * nh; o++) if (next.on[o]) { for (let k = 0; k < 3; k++) next.rgb[3 * o + k] /= next.on[o]; next.on[o] = Math.min(1, next.on[o]); }
    levels.push(next); level = next;
  }
  for (let l = levels.length - 2; l >= 0; l--) {
    const { w: lw, h: lh, rgb, on } = levels[l], up = levels[l + 1];
    for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
      const i = y * lw + x;
      if (on[i]) continue;
      const c = sampled({ data: up.rgb, w: up.w, h: up.h }, (x - 0.5) / 2, (y - 0.5) / 2);
      for (let k = 0; k < 3; k++) rgb[3 * i + k] = c[k];
    }
  }
  return { data: levels[0].rgb, w, h };
}

/**
 * Pixels d'encre au milieu du tissu, lus un par un : sur la grande image, un trait fin n'a pas encore fondu dans ce qu'il traverse.
 * @param {string[]} tones couleurs du tissu @param {string[]} inks couleurs des traits @param {Uint8Array} [seen] traits déjà vus sur la petite image
 */
export function inkOf(data, mask, tones, inks, seen) {
  const near = 26, plain = tones.map(hexToRgb), dark = [INK, ...inks.map(hexToRgb)];
  return Uint8Array.from(mask, (v, i) => {
    if (!v) return 0;
    const color = [data[4 * i], data[4 * i + 1], data[4 * i + 2]];
    // Le bord flou d'un pois mélange deux tissus : ce n'est pas un trait.
    if (plain.some((t) => distance(t, color) < near || plain.some((u) => u !== t && between(color, t, u, 0)))) return 0;
    return seen?.[i] || plain.some((t) => dark.some((ink) => between(color, t, ink, 0.3))) ? 1 : 0;
  });
}

/** Couleur d'une étoffe entre ses pixels. */
export function sampled({ data, w, h }, x, y) {
  const cx = clamp(x, 0, w - 1), cy = clamp(y, 0, h - 1), x0 = Math.floor(cx), y0 = Math.floor(cy), x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1), u = cx - x0, v = cy - y0;
  const [a, b, c, d] = [y0 * w + x0, y0 * w + x1, y1 * w + x0, y1 * w + x1].map((i) => 3 * i), at = (k) => (data[a + k] * (1 - u) + data[b + k] * u) * (1 - v) + (data[c + k] * (1 - u) + data[d + k] * u) * v;
  return [at(0), at(1), at(2)];
}

/** Endroit du dessin d'une manche : `t`, de l'épaule (0) au poignet (1) ; `across`, du dessous du bras (-1) au dehors (1). L'image montre le bras droit du mannequin à gauche. */
function onSleeve({ dessin: { bras } }) {
  if (!bras) return null;
  return (x, t, across, inset = INSET) => {
    const { tip, cuff, middle, half, side } = bras[x < 0 ? 'gauche' : 'droite'];
    const at = t * (STATIONS - 1), i = Math.min(STATIONS - 2, Math.floor(at)), m = lerp(middle[i], middle[i + 1], at - i), r = lerp(half[i], half[i + 1], at - i);
    const way = [cuff[0] - tip[0], cuff[1] - tip[1]], l = Math.hypot(...way) || 1, off = m + across * r * inset;
    return [tip[0] + way[0] * t + (side * way[1] * off) / l, tip[1] + way[1] * t - (side * way[0] * off) / l];
  };
}

const CUFF_STEP = 0.03, TUBE = 0.06; // finesse du relevé d'une manche ; en deçà de cette distance de l'épaule, elle n'entoure pas encore le bras : elle garde la largeur qui suit
/** Place de chaque point d'une manche cousue : à quelle part de sa longueur, lue sur le patron, et de quel côté du bras. */
function alongSleeve({ position, simIndex, piece, pattern }) {
  const beside = (i) => { const s = 3 * simIndex[i]; return (Math.abs(position[s]) - S[0]) * -ARM_DIR[1] + (position[s + 1] - S[1]) * ARM_DIR[0]; }, rank = (v) => Math.round(v / CUFF_STEP), rows = new Map();
  let long = 0.1;
  piece.forEach((p, i) => { if (p !== PIECE.sleeveL && p !== PIECE.sleeveR) return; const key = `${p} ${rank(pattern[2 * i + 1])}`, [low, high] = rows.get(key) ?? [Infinity, -Infinity], at = beside(i); long = Math.max(long, pattern[2 * i + 1]); rows.set(key, [Math.min(low, at), Math.max(high, at)]); });
  return (i) => {
    const far = pattern[2 * i + 1], own = rows.get(`${piece[i]} ${rank(far)}`), whole = far < TUBE ? rows.get(`${piece[i]} ${rank(Math.min(TUBE + CUFF_STEP, long))}`) ?? own : own;
    return [clamp((far + CAP) / (long + CAP)), clamp(1 - (2 * (own[1] - beside(i))) / Math.max(1e-3, whole[1] - whole[0]), -1, 1)];
  };
}

/** Place de chaque point en travers de sa pièce : -1 au bord gauche de l'image, 0 au milieu, 1 au bord droit. */
function across({ pattern, piece, position, simIndex }) {
  const rows = new Map(), row = (i) => piece[i] * 1000 + Math.round(pattern[2 * i + 1] / 0.02), flank = (i) => Math.atan2(pattern[2 * i], -pattern[2 * i + 1]) / Math.PI * 4; // -2 à 2 autour de la jupe
  piece.forEach((p, i) => { if (p !== PIECE.skirt) rows.set(row(i), Math.max(rows.get(row(i)) ?? 0, Math.abs(pattern[2 * i]))); });
  return (i) => {
    const side = position[3 * simIndex[i]] < 0 ? -1 : 1;
    if (piece[i] !== PIECE.skirt) return side * Math.min(1, Math.abs(pattern[2 * i]) / (rows.get(row(i)) || 1));
    const at = Math.abs(flank(i));
    return Math.sign(flank(i) || 1) * (at > 1 ? 2 - at : at);
  };
}
// De face, le tissu porte exactement le dessin. Sur les flancs, qui fuient le regard, il se déroule à sa vraie longueur et revient sur ses pas entre RIM et CORE : sinon les motifs y couleraient.
const FLANK = [0.62, 0.74], RIM = 0.94, CORE = 0.3, NOTCHES = 16, ROW = 0.02, INKLESS = [0.6, 0.74], EDGEWAYS = [0.3, 0.55]; // INKLESS : passé cette part du devant, un trait d'encre s'étalerait, le flanc n'en garde pas ; EDGEWAYS : pareil au creux d'un pli vu par la tranche
const averaged = (lists) => (lists.length ? lists[0].map((_, k) => lists.reduce((sum, list) => sum + list[k], 0) / lists.length) : null);
/** Va et vient entre CORE et RIM. */
const folded = (v) => { if (v < CORE) return v; const t = ((v - CORE) / (RIM - CORE)) % 2; return CORE + (RIM - CORE) * (t > 1 ? 2 - t : t); };

/** Place, en part de la demi-largeur vue de face, de chaque point des flancs une fois le tissu déroulé à partir du devant. */
function unrolled({ pattern, piece, position, simIndex }, share, behind, wideAt) {
  const radius = (i) => (piece[i] === PIECE.skirt ? Math.hypot(pattern[2 * i], pattern[2 * i + 1]) : pattern[2 * i + 1]) / ROW, panel = (i) => [piece[i], position[3 * simIndex[i]] < 0, behind(i)].join(), panels = new Map();
  piece.forEach((_, i) => {
    const row = Math.round(radius(i)), notch = Math.min(NOTCHES, Math.round(Math.abs(share(i)) * NOTCHES)), at = 3 * simIndex[i], rows = panels.get(panel(i)) ?? panels.set(panel(i), new Map()).get(panel(i));
    const cell = (rows.get(row) ?? rows.set(row, Array.from({ length: NOTCHES + 1 }, () => [0, 0, 0])).get(row))[notch];
    cell[0] += Math.abs(position[at]); cell[1] += position[at + 2]; cell[2] += 1;
  });
  // Pour chaque rang, longueur de tissu depuis le milieu du corps jusqu'à chaque cran du flanc ; les rangs voisins se lissent entre eux.
  const first = Math.floor(FLANK[0] * NOTCHES), reach = (cells) => {
    const known = cells.map(([x, z, n], k) => ({ k, x: x / n, z: z / n, n })).filter(({ k, n }) => n && k >= first);
    if (known.length < 2) return null;
    let run = known[0].x;
    const knots = known.map((p, j) => { const q = known[j - 1]; run += q ? Math.hypot(p.x - q.x, p.z - q.z) : 0; return [p.k, run]; }), at = through(knots);
    return Array.from({ length: NOTCHES + 1 }, (_, k) => at(k));
  };
  const smooth = new Map([...panels].map(([name, rows]) => {
    const lengths = new Map([...rows].map(([row, cells]) => [row, reach(cells)]).filter(([, list]) => list));
    return [name, new Map([...rows.keys()].map((row) => [row, averaged([-4, -3, -2, -1, 0, 1, 2, 3, 4].map((d) => lengths.get(row + d)).filter(Boolean))]))];
  }));
  return (i, y) => {
    const rows = smooth.get(panel(i)), r = radius(i), low = Math.floor(r), [a, b] = [rows.get(low), rows.get(low + 1)], near = a ?? b, away = Math.abs(share(i)) * NOTCHES, k = Math.min(NOTCHES - 1, Math.floor(away));
    if (!near) return Math.abs(share(i));
    const at = (list) => lerp(list[k], list[k + 1], away - k);
    return folded((a && b ? lerp(at(a), at(b), r - low) : at(near)) / wideAt(i, y));
  };
}

/** À quel point le tissu fait face au regard, de 0 (vu par la tranche) à 1, sans compter sa pente. */
function facingOf({ position, simTris }) {
  const sum = new Float32Array(position.length);
  for (let t = 0; t < simTris.length; t += 3) {
    const [a, b, c] = [3 * simTris[t], 3 * simTris[t + 1], 3 * simTris[t + 2]], u = [0, 1, 2].map((k) => position[b + k] - position[a + k]), v = [0, 1, 2].map((k) => position[c + k] - position[a + k]);
    const nx = u[1] * v[2] - u[2] * v[1], nz = u[0] * v[1] - u[1] * v[0];
    for (const i of [a, b, c]) { sum[i] += nx; sum[i + 2] += nz; }
  }
  return Float32Array.from({ length: position.length / 3 }, (_, i) => Math.abs(sum[3 * i + 2]) / (Math.hypot(sum[3 * i], sum[3 * i + 2]) || 1));
}

/**
 * Place de chaque point du vêtement sur le dessin de face, et sur celui de dos s'il existe.
 * @returns {{ front: Float32Array, back: Float32Array, turned: Float32Array, flank: Float32Array, laid: Float32Array }} pixels ; `turned` : positif sur le dos du vêtement ; `flank` : 1 sur les côtés ;
 *   `laid` : la tenue posée à plat sur le dessin de face, dos sous le devant, sans rien dérouler
 */
export function spotsOf(part, fiche, behind = null) {
  const { position, simIndex, piece, pattern } = part, count = piece.length, half = halves(part), torso = onDrawing(fiche, half), sleeve = onSleeve(fiche), share = across(part);
  const rear = behind && onDrawing(behind, (side, y) => half(side === 'gauche' ? 'droite' : 'gauche', y)), rearSleeve = behind && onSleeve(behind), facing = facingOf(part), cuffed = alongSleeve(part);
  const front = new Float32Array(2 * count), back = new Float32Array(2 * count), turned = new Float32Array(count), flank = new Float32Array(count), laid = new Float32Array(2 * count);
  const side = (i) => (piece[i] === PIECE.front ? -1 : piece[i] === PIECE.back ? 1 : piece[i] === PIECE.skirt ? Math.abs(Math.atan2(pattern[2 * i], -pattern[2 * i + 1])) / Math.PI * 4 - 1 : (S[2] - position[3 * simIndex[i] + 2]) * 40);
  const girth = (i, y) => Math.max(half(position[3 * simIndex[i]] < 0 ? 'gauche' : 'droite', Math.min(y, fiche.profil.haut)), 1e-3), roll = unrolled(part, share, (i) => side(i) > 0, girth);
  for (let i = 0; i < count; i++) {
    const s = 3 * simIndex[i], [x, y] = position.subarray(s, s + 2), p = piece[i], arm = p === PIECE.sleeveL || p === PIECE.sleeveR;
    if (arm && sleeve) {
      const place = cuffed(i), seen = sleeve(x, ...place);
      front.set(seen, 2 * i); laid.set(sleeve(x, ...place, 1), 2 * i); back.set(rearSleeve ? rearSleeve(-x, ...place) : seen, 2 * i);
    } else {
      // Les épaules, presque plates, suivent simplement la vue de face.
      const wide = girth(i, y), away = smoothstep(...FLANK, Math.abs(share(i))), round = away > 0 ? lerp(x, Math.sign(share(i)) * roll(i, y) * wide, away) : x, at = lerp(round, x, smoothstep(fiche.profil.haut - 0.06, fiche.profil.haut + 0.04, y)) * INSET;
      front.set(torso(at, y), 2 * i); laid.set(torso(x, y), 2 * i); back.set(rear ? rear(-at, y) : torso(at, y), 2 * i);
      flank[i] = Math.max(smoothstep(...INKLESS, Math.min(Math.abs(share(i)), Math.abs(x) / wide)), 1 - smoothstep(...EDGEWAYS, facing[simIndex[i]]));
    }
    // La jupe est d'un seul tenant : son dos commence sur les côtés.
    turned[i] = side(i);
  }
  return { front, back, turned, flank, laid };
}

const SPILL = 1.6; // la couleur déborde de chaque triangle, en pixels : aucun liseré aux coutures
/**
 * Peint la feuille de patron.
 * @param {{ uv: Float32Array, index: Uint32Array }} part
 * @param {ReturnType<typeof spotsOf>} spots
 * @param {{ front: object, back: object|number[], side?: object, rear?: object, ground: number[] }} dyes étoffe de face ; étoffe ou couleur unie de dos ; les mêmes sans encre, pour les
 *   flancs ; couleur hors des pièces
 * @returns {Uint8ClampedArray} feuille RVBA de `size` pixels de côté
 */
export function dyed({ uv, index }, { front, back, turned, flank }, dyes, size) {
  const out = new Uint8ClampedArray(size * size * 4), plain = Array.isArray(dyes.back);
  for (let i = 0; i < out.length; i += 4) { out[i] = dyes.ground[0]; out[i + 1] = dyes.ground[1]; out[i + 2] = dyes.ground[2]; out[i + 3] = 255; }
  const X = (i) => uv[2 * i] * size - 0.5, Y = (i) => (1 - uv[2 * i + 1]) * size - 0.5;
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t], index[t + 1], index[t + 2]], [ax, ay, bx, by, cx, cy] = [X(a), Y(a), X(b), Y(b), X(c), Y(c)], det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(det) < 1e-6) continue;
    const spill = [Math.hypot(cx - bx, cy - by), Math.hypot(cx - ax, cy - ay), Math.hypot(bx - ax, by - ay)].map((l) => (-SPILL * l) / Math.abs(det));
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - SPILL)), x1 = Math.min(size - 1, Math.ceil(Math.max(ax, bx, cx) + SPILL)), y0 = Math.max(0, Math.floor(Math.min(ay, by, cy) - SPILL)), y1 = Math.min(size - 1, Math.ceil(Math.max(ay, by, cy) + SPILL));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const q = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / det, r = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / det, p = 1 - q - r;
      if (p < spill[0] || q < spill[1] || r < spill[2]) continue;
      const o = (y * size + x) * 4;
      // Le débord ne recouvre jamais un vrai triangle déjà peint : l'opacité garde la trace du plein.
      const full = p >= 0 && q >= 0 && r >= 0;
      if (!full && out[o + 3] === 254) continue;
      const rear = p * turned[a] + q * turned[b] + r * turned[c] > 0, from = rear ? back : front, dye = rear ? dyes.back : dyes.front, clean = rear ? dyes.rear : dyes.side;
      const at = [p * from[2 * a] + q * from[2 * b] + r * from[2 * c], p * from[2 * a + 1] + q * from[2 * b + 1] + r * from[2 * c + 1]], side = clean ? clamp(p * flank[a] + q * flank[b] + r * flank[c]) : 0;
      let color = rear && plain ? dye : sampled(side < 1 ? dye : clean, ...at);
      if (side > 0 && side < 1 && !(rear && plain)) { const pure = sampled(clean, ...at); color = color.map((v, k) => lerp(v, pure[k], side)); }
      out[o] = color[0]; out[o + 1] = color[1]; out[o + 2] = color[2]; if (full) out[o + 3] = 254;
    }
  }
  for (let i = 3; i < out.length; i += 4) out[i] = 255;
  return out;
}
