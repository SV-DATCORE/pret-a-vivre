// La passementerie : chaque motif sort de Blender (tools/couture/passementerie.py) et se coud ici sur une pièce, point par point.
// Une garniture souple suit le tissu : chacun de ses points connaît son triangle. Un rang de perles, de dents ou de paillettes suit de même, élément par élément.
import { clamp, smoothstep } from '../core/sdf.js';
import { clothOf, cross, crossing, edgeOf, facing, leanOf, pointAt, rimsOf, trail, unit, walk } from './couture.js';

const FINE = 1e-6; // pas des places d'une pièce rigide, en mètres : le même que dans passementerie.py
const NEAR = 8; // points du tissu qui portent ensemble un point du nœud
const LIFT = 0.0012; // une garniture se pose sur le tissu, pas dedans
// Volant : hauteur et profondeur, en parts de celui de Blender ; dépasse un peu l'ourlet, pour que le tissu dessous ne se voie pas.
const FRILL = { ourlet: { high: 1, deep: 1 }, encolure: { high: 0.82, deep: 0.9 }, poignets: { high: 0.72, deep: 0.75 } }, OVER = 0.004, UNDER = 0.002;
const PEARLS = { every: 0.0064, from: 0.0062 }, SCALES = { every: 0.0046, from: 0.0042, rows: 3, apart: 0.0046, tilt: 0.34 };
const TWINKLE = 0.2; // une paillette ne penche jamais tout à fait comme sa voisine : elles s'allument une à une
const TEETH = { every: 0.00125, bottom: 0.13, quarter: 0.24 }, TAPE = { every: 0.008, inner: 0.0011, outer: 0.0082 }, SLIDER = 0.010, BELOW_FRILL = 0.05; // sous un volant, la fermeture commence plus bas
const BOWS = { encolure: { motif: 'noeud', down: 0.022 }, dos: { motif: 'noeud-long', at: 1.10, high: 1.158, down: 0.03 } }; // `high` : taille d'une robe, plus haute
const SPREAD = 0.045, CELL = 0.01, SMOOTH = 2; // rayon où un nœud prend appui, et grille où l'on lit le relief qu'il recouvre

const opened = (part) => {
  const rigid = !(part.position instanceof Float32Array), position = rigid ? Float32Array.from(part.position, (v) => v * FINE) : part.position;
  const uv = part.uv ?? Float32Array.from({ length: (position.length / 3) * 2 }, (_, i) => position[3 * (i >> 1) + (i & 1)]);
  return { ...part, position, uv, normal: Float32Array.from(part.normal, (v) => v / 127), index: Uint32Array.from(part.index), ...(part.color && { color: Float32Array.from(part.color, (v) => v / 255) }) };
};
let motifs = null;
/** Déballe les motifs lus dans src/assets/passementerie. @param {Record<string, object>} tree */
export function enrollTrims(tree) {
  const all = Object.fromEntries(Object.entries(tree).map(([name, part]) => [name, opened(part)]));
  // Une paillette se couche sur la suivante, comme une écaille.
  const laid = (part) => ({ ...part, position: part.position.map((v, i, p) => (i % 3 === 2 ? v + p[i - 1] * SCALES.tilt : v)) });
  motifs = Object.freeze({ ...all, sequin: laid(all.sequin), 'sequin-simple': laid(all['sequin-simple']) });
}
export const hasTrims = () => Boolean(motifs);
/** @param {string} name @param {boolean} [light] sa version en quelques facettes, s'il en a une */
export const motifOf = (name, light = false) => (light && motifs[`${name}-simple`]) || motifs[name];

/** Un volant le long d'un bord. @param {boolean} hanging il pend du bord (encolure) ; sinon il y descend (ourlet, poignet) */
function frill(cloth, loop, { high, deep }, hanging) {
  const { position, normal, uv, index, long, high: tall, full } = motifs.volant, edge = edgeOf(cloth, loop), times = Math.max(1, Math.round(edge.long / long)), step = edge.long / times, n = position.length / 3;
  const out = { kind: 'souple', role: 'tissu', name: 'Volant', at: new Uint32Array(3 * n * times), share: new Float32Array(3 * n * times), off: new Float32Array(n * times), lean: new Float32Array(3 * n * times), uv: new Float32Array(2 * n * times), index: new Uint32Array(index.length * times) };
  for (let k = 0; k < times; k++) {
    for (let i = 0; i < n; i++) {
      const o = k * n + i, along = (k + position[3 * i] / long) * step, down = position[3 * i + 1] * high, start = edge.at(hanging ? edge.long - along : along);
      const { t, share, way } = hanging ? walk(cloth, start, start.way, down + UNDER) : walkBack(cloth, start, tall * high - OVER - down), up = hanging ? way.map((v) => -v) : way, side = cross(up, facing(cloth, t));
      const [nu, nv, nw] = [normal[3 * i], normal[3 * i + 1], normal[3 * i + 2]];
      for (let c = 0; c < 3; c++) { out.at[3 * o + c] = cloth.tris[t + c]; out.share[3 * o + c] = share[c]; }
      out.off[o] = position[3 * i + 2] * deep + LIFT;
      out.lean.set([...leanOf(cloth, t, side.map((v, c) => v * nu - up[c] * nv)), nw], 3 * o);
      out.uv[2 * o] = uv[2 * i] + k * long * full; out.uv[2 * o + 1] = uv[2 * i + 1];
    }
    out.index.set(index.map((v) => v + k * n), k * index.length);
  }
  return out;
}
/** Rentre dans le tissu, ou en sort quand la distance est négative ; la direction rendue rentre toujours. */
function walkBack(cloth, start, length) {
  if (length >= 0) return walk(cloth, start, start.way, length);
  const there = walk(cloth, start, start.way.map((v) => -v), -length);
  return { ...there, way: there.way.map((v) => -v) };
}

const rank = (name, motif, role, spots) => ({ kind: 'rang', name, motif, role, count: spots.length, at: Uint32Array.from(spots.flatMap((s) => s.at)), share: Float32Array.from(spots.flatMap((s) => s.share)), lean: Float32Array.from(spots.flatMap((s) => s.lean)), off: Float32Array.from(spots, () => LIFT) });
/** Place d'un élément : son triangle, et la direction de sa droite. */
const spotAt = (cloth, { t, share }, right) => ({ at: [0, 1, 2].map((k) => cloth.tris[t + k]), share, lean: leanOf(cloth, t, right) });

function pearls(cloth, loop) {
  const edge = edgeOf(cloth, loop), count = Math.round(edge.long / PEARLS.every);
  return rank('Perles', 'perle', 'nacre', Array.from({ length: count }, (_, i) => { const s = edge.at((i * edge.long) / count), there = walk(cloth, s, s.way, PEARLS.from); return spotAt(cloth, there, cross(there.way, facing(cloth, there.t))); }));
}
/** Trois rangs de paillettes en quinconce. Elles se recouvrent vers le bas, au col comme à l'ourlet. */
function scales(cloth, loop, hanging) {
  const edge = edgeOf(cloth, loop), count = Math.round(edge.long / SCALES.every), step = edge.long / count;
  const tip = Float32Array.from({ length: 2 * count * SCALES.rows }, (_, i) => TWINKLE * (2 * ((Math.sin(i * 12.9898) * 43758.5453) % 1) - Math.sign(Math.sin(i * 12.9898))));
  return { tip, ...rank('Paillettes', 'sequin', 'paillettes', Array.from({ length: count * SCALES.rows }, (_, i) => {
    const row = Math.floor(i / count), s = edge.at(((i % count) + (row % 2) * 0.5) * step), there = walk(cloth, s, s.way, SCALES.from + row * SCALES.apart), right = cross(there.way, facing(cloth, there.t));
    return spotAt(cloth, there, hanging ? right.map((v) => -v) : right);
  })) };
}
const RIM = { volant: (cloth, loop, field) => frill(cloth, loop, FRILL[field], field === 'encolure'), perles: pearls, paillettes: (cloth, loop, field) => scales(cloth, loop, field === 'encolure') };

/** Une fermeture à glissière : son ruban de part et d'autre, ses dents, et le curseur en haut. */
function zipper(cloth, start, length) {
  const line = trail(cloth, start, TEETH.every, length), rightOf = ({ t, way }) => cross(way.map((v) => -v), facing(cloth, t));
  const teeth = line.map((s, i) => spotAt(cloth, s, i % 2 ? rightOf(s).map((v) => -v) : rightOf(s)));
  const every = Math.round(TAPE.every / TEETH.every), marks = line.filter((_, i) => i % every === 0 || i === line.length - 1);
  const tape = { kind: 'souple', role: 'ruban', name: 'Ruban de fermeture', at: [], share: [], off: [], lean: [], uv: [], index: [] };
  for (const side of [-1, 1]) marks.forEach((s, i) => {
    const right = rightOf(s), first = tape.off.length;
    for (const x of [TAPE.inner, TAPE.outer]) {
      const there = walk(cloth, s, right.map((v) => v * side), x);
      tape.at.push(...[0, 1, 2].map((k) => cloth.tris[there.t + k])); tape.share.push(...there.share); tape.off.push(LIFT); tape.lean.push(0, 0, 1); tape.uv.push(side * x, -i * TAPE.every);
    }
    if (i < marks.length - 1) tape.index.push(...(side > 0 ? [first, first + 3, first + 1, first, first + 2, first + 3] : [first, first + 1, first + 3, first, first + 3, first + 2]));
  });
  const top = line[Math.min(line.length - 1, Math.round(SLIDER / TEETH.every))];
  return [
    { ...tape, at: Uint32Array.from(tape.at), share: Float32Array.from(tape.share), off: Float32Array.from(tape.off), lean: Float32Array.from(tape.lean), uv: Float32Array.from(tape.uv), index: Uint32Array.from(tape.index) },
    rank('Dents de fermeture', 'dent', 'acier', teeth), rank('Curseur', 'curseur', 'acier', [spotAt(cloth, top, rightOf(top))]),
  ];
}

/**
 * Relief que recouvre un nœud, vu de face : le tissu le plus haut à cet endroit, adouci. Un ruban passe d'un pli à l'autre sans plonger entre eux.
 * @param {number[][]} spots points du tissu, `[droite, haut, dehors]` @param {number[][]} box coins de ce que le nœud recouvre
 */
function reliefUnder(spots, [[x0, y0], [x1, y1]]) {
  const w = Math.ceil((x1 - x0) / CELL) + 1, h = Math.ceil((y1 - y0) / CELL) + 1; let grid = new Float32Array(w * h).fill(-Infinity);
  const around = (list, i, j, r, f, first) => { let v = first; for (let b = Math.max(0, j - r); b <= Math.min(h - 1, j + r); b++) for (let a = Math.max(0, i - r); a <= Math.min(w - 1, i + r); a++) v = f(v, list[b * w + a]); return v; };
  const each = (list, f) => list.map((v, k) => f(v, k % w, Math.floor(k / w)));
  for (const [x, y, z] of spots) { const i = Math.round((x - x0) / CELL), j = Math.round((y - y0) / CELL); if (i >= 0 && j >= 0 && i < w && j < h) grid[j * w + i] = Math.max(grid[j * w + i], z); }
  const crest = grid; grid = each(grid, (_, i, j) => around(crest, i, j, SMOOTH, Math.max, -Infinity));
  // Au-delà du tissu, le nœud tient tout seul : il garde le relief d'à côté.
  for (let n = 0; n < w + h && grid.some((v) => v === -Infinity); n++) { const now = grid; grid = each(grid, (v, i, j) => { if (v > -Infinity) return v; let s = 0, c = 0; around(now, i, j, 1, (_, u) => { if (u > -Infinity) { s += u; c += 1; } return 0; }, 0); return c ? s / c : v; }); }
  for (let n = 0; n < SMOOTH; n++) { const now = grid; grid = each(grid, (_, i, j) => { let s = 0, c = 0; around(now, i, j, SMOOTH, (_, u) => { s += u; c += 1; return 0; }, 0); return s / c; }); }
  return (x, y) => {
    const u = clamp((x - x0) / CELL, 0, w - 1.001), v = clamp((y - y0) / CELL, 0, h - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, g = (p, q) => grid[(j + q) * w + i + p];
    return (g(0, 0) * (1 - a) + g(1, 0) * a) * (1 - b) + (g(0, 1) * (1 - a) + g(1, 1) * a) * b;
  };
}

/** Les `NEAR` points du tissu les plus proches d'un point du nœud, cherchés dans les cases voisines. @param {{ i: number, at: number[] }[]} spots */
function nearestIn(spots) {
  const bins = new Map(), key = (x, y) => Math.floor(x / SPREAD) * 4096 + Math.floor(y / SPREAD);
  spots.forEach((s) => { const k = key(...s.at), list = bins.get(k); if (list) list.push(s); else bins.set(k, [s]); });
  const pick = (list, x, y, z) => {
    const best = [];
    for (const { i, at: [a, b, c] } of list) {
      const d = Math.hypot(a - x, b - y, (c - z) * 0.6);
      if (best.length === NEAR && d >= best[NEAR - 1][1]) continue;
      let k = best.length < NEAR ? best.push(null) - 1 : NEAR - 1;
      while (k > 0 && best[k - 1][1] > d) { best[k] = best[k - 1]; k -= 1; }
      best[k] = [i, d];
    }
    return best;
  };
  return (x, y, z) => {
    const close = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) close.push(...(bins.get(key(x + a * SPREAD, y + b * SPREAD)) ?? []));
    return pick(close.length < NEAR ? spots : close, x, y, z);
  };
}

/** Un nœud, posé à plat sur la pièce : il garde sa forme et suit le tissu qui le porte. @param {{ t: number, share: number[] }} place */
function bow(cloth, normal, place, name) {
  const motif = motifs[name], { position: P } = cloth, { position, uv, index } = motif, centre = pointAt(cloth, place), n = position.length / 3, around = [0, 0, 0];
  for (let i = 0; i < P.length; i += 3) { const d = Math.hypot(P[i] - centre[0], P[i + 1] - centre[1], P[i + 2] - centre[2]); if (d < 0.05) for (let k = 0; k < 3; k++) around[k] += normal[i + k] * (1 - d / 0.05); }
  const out = unit([around[0] * 0.4, around[1] * 0.5, around[2]]), right = unit(cross([0, 1, 0], out)), up = cross(out, right), axes = [right, up, out];
  const seen = []; for (let i = 0; i < P.length / 3; i++) {
    const d = [0, 1, 2].map((k) => P[3 * i + k] - centre[k]), front = [0, 1, 2].reduce((s, k) => s + normal[3 * i + k] * out[k], 0);
    if (front > 0.05) seen.push({ i, at: axes.map((a) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2]) });
  }
  const span = (k, f) => { let v = position[k]; for (let i = k; i < position.length; i += 3) v = f(v, position[i]); return v; }, box = [[span(0, Math.min) - 0.02, span(1, Math.min) - 0.02], [span(0, Math.max) + 0.02, span(1, Math.max) + 0.02]];
  const beside = seen.filter(({ at: [x, y, z] }) => z > -0.12 && x > box[0][0] - SPREAD && x < box[1][0] + SPREAD && y > box[0][1] - SPREAD && y < box[1][1] + SPREAD), relief = reliefUnder(beside.map((s) => s.at), box), nearest = nearestIn(beside);
  const made = { kind: 'pose', role: 'tissu', name: 'Nœud', at: new Uint32Array(NEAR * n), share: new Float32Array(NEAR * n), shift: new Float32Array(3 * n), normal: new Float32Array(3 * n), anchor: cloth.tris[place.t], uv, index };
  for (let i = 0; i < n; i++) {
    const [x, y, z] = position.subarray(3 * i, 3 * i + 3), high = relief(x, y), top = nearest(x, y, high), reach = Math.max(SPREAD, top.at(-1)[1] * 1.01);
    const parts = top.map(([, d]) => (1 - (d / reach) ** 2) ** 2), all = parts.reduce((s, v) => s + v, 0), local = [x, y, z + high + LIFT], mean = [0, 0, 0];
    top.forEach(([j], k) => { made.at[NEAR * i + k] = j; made.share[NEAR * i + k] = parts[k] / all; for (let c = 0; c < 3; c++) mean[c] += (P[3 * j + c] * parts[k]) / all; });
    for (let c = 0; c < 3; c++) {
      made.shift[3 * i + c] = centre[c] + axes.reduce((s, a, k) => s + a[c] * local[k], 0) - mean[c];
      made.normal[3 * i + c] = axes.reduce((s, a, k) => s + a[c] * motif.normal[3 * i + k], 0);
    }
  }
  return made;
}

/** Où descend une fermeture, et jusqu'où. Une patte boutonnée lui cède sa place. */
function zipLine(cloth, neck, side, { row, moulded }) {
  const { position } = cloth, X = (i) => position[3 * i], Y = (i) => position[3 * i + 1], lined = side > 0 && row.length > 0, xs = lined ? [...row].map(X) : [0], x = xs.reduce((s, v) => s + v, 0) / xs.length;
  const start = crossing(cloth, neck, x, side) ?? crossing(cloth, neck, 0, side);
  if (!start) return null;
  const top = pointAt(cloth, start)[1], length = lined ? top - Math.min(...[...row].map(Y)) + 0.02 : side < 0 || moulded ? top - 1.033 + TEETH.bottom : TEETH.quarter;
  return [start, length];
}

/**
 * Coud les garnitures d'une pièce.
 * @param {{ position: Float32Array, tris: Uint32Array, normal: Float32Array, row?: Uint32Array, moulded?: boolean, skirt?: boolean }} part tissu à sa place au repos ; `row` : ses boutons, trois points chacun
 * @param {Record<string, string>} trims voir garnitures.js
 * @returns {object[]} garnitures, chacune attachée aux points du tissu : `souple`, `rang` ou `pose`
 */
export function sewTrims({ position, tris, normal, row = [], moulded = false, skirt = false }, trims) {
  if (!motifs) return [];
  const cloth = clothOf(position, tris), { hems, neck, arms } = rimsOf({ position, simTris: tris }), out = [];
  if (trims.ourlet) hems.forEach((loop) => out.push(RIM[trims.ourlet](cloth, loop, 'ourlet')));
  if (trims.encolure && neck) out.push(RIM[trims.encolure](cloth, neck, 'encolure'));
  if (trims.poignets) arms.forEach(({ loop }) => out.push(RIM[trims.poignets](cloth, loop, 'poignets')));
  if (trims.fermeture && neck) { const line = zipLine(cloth, neck, trims.fermeture === 'dos' ? -1 : 1, { row, moulded }); if (line) { const [start, length] = line, down = trims.encolure === 'volant' ? BELOW_FRILL : 0; out.push(...zipper(cloth, down ? trail(cloth, start, down, down).at(-1) : start, length - down)); } }
  if (trims.noeud && neck) {
    const { motif, down, at: low, high } = BOWS[trims.noeud], at = moulded ? high : low, start = crossing(cloth, neck, 0, trims.noeud === 'dos' ? -1 : 1), drop = start && (at && !skirt ? Math.max(down, pointAt(cloth, start)[1] - at) : down);
    if (start) out.push(bow(cloth, normal, trail(cloth, start, 0.005, drop).at(-1), motif));
  }
  return out;
}

const weigh = (at, share, o, list, k) => share[o] * list[3 * at[o] + k] + share[o + 1] * list[3 * at[o + 1] + k] + share[o + 2] * list[3 * at[o + 2] + k];
/**
 * Repère d'un point cousu : sa place, sa normale, et les deux côtés de son triangle. Écrit dans `F` : place, normale, côté 1, côté 2.
 * `sink` : de combien chaque point du tissu rentre sous une autre pièce.
 */
function frame(piece, i, P, N, sink, F) {
  const { at, share, off } = piece, o = 3 * i, [a, b, c] = [3 * at[o], 3 * at[o + 1], 3 * at[o + 2]];
  let nx = weigh(at, share, o, N, 0), ny = weigh(at, share, o, N, 1), nz = weigh(at, share, o, N, 2); const l = 1 / (Math.hypot(nx, ny, nz) || 1);
  nx *= l; ny *= l; nz *= l;
  const d = off[i] - (sink ? share[o] * sink[at[o]] + share[o + 1] * sink[at[o + 1]] + share[o + 2] * sink[at[o + 2]] : 0);
  F[0] = weigh(at, share, o, P, 0) + nx * d; F[1] = weigh(at, share, o, P, 1) + ny * d; F[2] = weigh(at, share, o, P, 2) + nz * d;
  F[3] = nx; F[4] = ny; F[5] = nz;
  for (let k = 0; k < 3; k++) { F[6 + k] = P[b + k] - P[a + k]; F[9 + k] = P[c + k] - P[a + k]; }
}

const F = new Float64Array(12);
/** Pose une garniture souple sur le tissu du moment. @param {Float32Array} position @param {Float32Array} normal remplis ici */
export function laySoft(piece, P, N, sink, position, normal) {
  const { lean } = piece, n = piece.off.length;
  for (let i = 0; i < n; i++) {
    frame(piece, i, P, N, sink, F);
    const u = lean[3 * i], v = lean[3 * i + 1], w = lean[3 * i + 2], x = F[6] * u + F[9] * v + F[3] * w, y = F[7] * u + F[10] * v + F[4] * w, z = F[8] * u + F[11] * v + F[5] * w, l = 1 / (Math.hypot(x, y, z) || 1);
    position[3 * i] = F[0]; position[3 * i + 1] = F[1]; position[3 * i + 2] = F[2]; normal[3 * i] = x * l; normal[3 * i + 1] = y * l; normal[3 * i + 2] = z * l;
  }
}
/** Pose un rang : une matrice par élément, la droite le long du rang et le dehors selon le tissu. @param {Float32Array} matrices seize nombres par élément */
export function layRank(piece, P, N, sink, matrices) {
  const { lean, tip } = piece;
  for (let i = 0; i < piece.count; i++) {
    frame(piece, i, P, N, sink, F);
    const u = lean[2 * i], v = lean[2 * i + 1]; let x = F[6] * u + F[9] * v, y = F[7] * u + F[10] * v, z = F[8] * u + F[11] * v;
    const d = x * F[3] + y * F[4] + z * F[5]; x -= F[3] * d; y -= F[4] * d; z -= F[5] * d;
    const l = 1 / (Math.hypot(x, y, z) || 1), m = 16 * i; x *= l; y *= l; z *= l;
    matrices[m] = x; matrices[m + 1] = y; matrices[m + 2] = z; matrices[m + 3] = 0;
    matrices[m + 4] = F[4] * z - F[5] * y; matrices[m + 5] = F[5] * x - F[3] * z; matrices[m + 6] = F[3] * y - F[4] * x; matrices[m + 7] = 0;
    const p = tip ? tip[2 * i] : 0, q = tip ? tip[2 * i + 1] : 0; // le dehors bascule un peu
    for (let k = 0; k < 3; k++) matrices[m + 8 + k] = F[3 + k] + p * matrices[m + k] + q * matrices[m + 4 + k];
    if (tip) for (let k = 0; k < 3; k++) { matrices[m + k] -= p * F[3 + k]; matrices[m + 4 + k] -= q * F[3 + k]; }
    matrices[m + 11] = 0;
    matrices[m + 12] = F[0]; matrices[m + 13] = F[1]; matrices[m + 14] = F[2]; matrices[m + 15] = 1;
  }
}
const STILL = Object.freeze([1, 0, 0, 0, 1, 0, 0, 0, 1]);
/** Pose un nœud : porté par la moyenne du tissu dessous, tourné avec le corps. @param {ArrayLike<number>} [turn] rotation du corps à cet endroit, trois colonnes */
export function layBow({ at, share, shift, normal: own }, P, turn, position, normal) {
  const [a, b, c, d, e, f, g, h, i] = turn ?? STILL;
  for (let k = 0; k < shift.length; k += 3) {
    let x = 0, y = 0, z = 0;
    for (let j = 0, o = (k / 3) * NEAR; j < NEAR; j++, o++) { const s = share[o]; if (s) { x += s * P[3 * at[o]]; y += s * P[3 * at[o] + 1]; z += s * P[3 * at[o] + 2]; } }
    const [sx, sy, sz, nx, ny, nz] = [shift[k], shift[k + 1], shift[k + 2], own[k], own[k + 1], own[k + 2]];
    position[k] = x + a * sx + d * sy + g * sz; position[k + 1] = y + b * sx + e * sy + h * sz; position[k + 2] = z + c * sx + f * sy + i * sz;
    normal[k] = a * nx + d * ny + g * nz; normal[k + 1] = b * nx + e * ny + h * nz; normal[k + 2] = c * nx + f * ny + i * nz;
  }
}

const PRESS = [-0.025, -0.005]; // sous une autre pièce, et déjà un peu avant son bord, un volant s'aplatit sur le tissu
/** Relief d'une garniture souple, aplati là où une autre pièce la couvre. @param {Float32Array|null} depth voir `hiddenOf` @returns {Float32Array} */
export const pressed = ({ off }, depth) => (depth ? off.map((v, i) => LIFT + (v - LIFT) * (1 - smoothstep(PRESS[0], PRESS[1], depth[i]))) : off);

/** Ce qu'un tissu cache de chaque point cousu. @param {Float32Array} hidden voir `layered` @returns {Float32Array} */
export function hiddenOf({ kind, at, share, off, count }, hidden) {
  const width = kind === 'pose' ? NEAR : 3, n = kind === 'pose' ? at.length / NEAR : count ?? off.length;
  return Float32Array.from({ length: n }, (_, i) => { let s = 0; for (let k = 0; k < width; k++) s += share[width * i + k] * hidden[at[width * i + k]]; return s; });
}
/**
 * Os de chaque point cousu : ceux du tissu qu'il touche, mêlés à proportion, les quatre plus forts. Un nœud, lui, tourne d'une pièce avec son point d'attache.
 * @param {{ skinIndex: ArrayLike<number>, skinWeight: ArrayLike<number> }} cloth poids en parts de 255 @returns {{ skinIndex: Uint8Array, skinWeight: Uint8Array }} poids de somme 255
 */
export function bonesOf({ kind, at, share, off, count, anchor }, { skinIndex, skinWeight }) {
  const n = kind === 'pose' ? at.length / NEAR : count ?? off.length, out = { skinIndex: new Uint8Array(4 * n), skinWeight: new Uint8Array(4 * n) };
  for (let i = 0; i < n; i++) {
    const held = kind === 'pose' ? [[anchor, 1]] : [0, 1, 2].map((k) => [at[3 * i + k], Math.max(0, share[3 * i + k])]), sum = new Map();
    for (const [j, part] of held) for (let k = 4 * j; k < 4 * j + 4; k++) if (part && skinWeight[k]) sum.set(skinIndex[k], (sum.get(skinIndex[k]) ?? 0) + part * skinWeight[k]);
    const most = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4), whole = most.reduce((s, [, w]) => s + w, 0);
    let left = 255;
    most.forEach(([bone, w], k) => { const own = Math.min(left, Math.round((255 * w) / whole)); out.skinIndex[4 * i + k] = bone; out.skinWeight[4 * i + k] = own; left -= own; });
    out.skinWeight[4 * i] += left; // l'arrondi revient à l'os le plus fort
  }
  return out;
}
const HIDDEN = 0.0015; // rentré de plus que cela sous une autre pièce, un élément ne se voit plus, en mètres
/** Éléments d'un rang qui se voient encore. @param {Float32Array} depth voir `hiddenOf` @returns {number[]} */
export const openIn = (depth) => Array.from(depth, (d, i) => (d <= HIDDEN ? i : -1)).filter((i) => i >= 0);
/** Un nœud presque tout couvert ne se voit plus. */
export const buried = (depth) => depth.reduce((n, d) => n + (d > HIDDEN ? 1 : 0), 0) > depth.length * 0.5;

/** Les éléments d'un rang réunis en une seule pièce. @param {{ position: Float32Array, normal: Float32Array, uv?: Float32Array, color?: Float32Array, index: Uint32Array }} motif @param {Float32Array} matrices @param {number} count */
export function gathered(motif, matrices, count) {
  const n = motif.position.length / 3, position = new Float32Array(3 * n * count), normal = new Float32Array(3 * n * count), index = new Uint32Array(motif.index.length * count);
  const times = (list) => { const all = new Float32Array(list.length * count); for (let i = 0; i < count; i++) all.set(list, i * list.length); return all; };
  for (let i = 0; i < count; i++) {
    const m = matrices.subarray(16 * i, 16 * i + 16);
    for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) {
      const [x, y, z] = [3 * v, 3 * v + 1, 3 * v + 2], o = 3 * (i * n + v) + k;
      position[o] = m[k] * motif.position[x] + m[4 + k] * motif.position[y] + m[8 + k] * motif.position[z] + m[12 + k];
      normal[o] = m[k] * motif.normal[x] + m[4 + k] * motif.normal[y] + m[8 + k] * motif.normal[z];
    }
    for (let v = 0; v < motif.index.length; v++) index[i * motif.index.length + v] = motif.index[v] + i * n;
  }
  return { position, normal, index, ...(motif.uv && { uv: times(motif.uv) }), ...(motif.color && { color: times(motif.color) }) };
}
