/*
 * Programme de broderie : transforme un logo en points de fil.
 * Unité : pixel de la grille (carrée, côté `size`). Chaque point : x0, y0, x1, y1, couleur, couche.
 */
const FIELDS = 6;
export const STITCH_FIELDS = FIELDS;

// Segments de remplissage d'une couleur, ligne par ligne, dans la direction `angle`.
function fillRows(labels, size, color, { angle, spacing, maxLen }) {
  const c = Math.cos(angle), s = Math.sin(angle), half = size / 2, reach = size * 0.75, rows = [];
  const inside = (x, y) => x >= 0 && y >= 0 && x < size && y < size && labels[(y | 0) * size + (x | 0)] === color;
  let row = 0;
  for (let v = -reach; v < reach; v += spacing, row++) {
    const runs = [];
    let start = null;
    for (let u = -reach; u <= reach; u += 0.5) {
      const hit = inside(half + u * c - v * s, half + u * s + v * c);
      if (hit && start === null) start = u;
      if (!hit && start !== null) { if (u - start > spacing * 0.6) runs.push([start, u]); start = null; }
    }
    if (!runs.length) continue;
    const segs = runs.flatMap(([a, b]) => {
      const len = b - a;
      if (len <= maxLen * 1.9) return [[a, b]]; // point satin : un seul fil d'un bord à l'autre
      const shift = ((row % 4) / 4) * maxLen, cuts = [a];
      for (let u = a + maxLen * 0.35 + shift; u < b - maxLen * 0.3; u += maxLen) cuts.push(u);
      cuts.push(b);
      return cuts.slice(1).map((u, i) => [cuts[i], u]);
    });
    const at = (u) => [half + u * c - v * s, half + u * s + v * c];
    const line = segs.map(([a, b]) => [...at(a), ...at(b)]);
    rows.push(...(row % 2 ? line.reverse().map(([x0, y0, x1, y1]) => [x1, y1, x0, y0]) : line));
  }
  return rows;
}

// Contours d'une couleur par « marching squares », enchaînés en lignes continues.
export function contours(labels, size, color) {
  const v = (x, y) => (x >= 0 && y >= 0 && x < size && y < size && labels[y * size + x] === color ? 1 : 0);
  const next = new Map(), key = (x, y) => x * 4096 + y;
  const link = (a, b) => next.set(key(...a), { from: a, to: b });
  for (let y = -1; y < size; y++) for (let x = -1; x < size; x++) {
    const m = v(x, y) | (v(x + 1, y) << 1) | (v(x + 1, y + 1) << 2) | (v(x, y + 1) << 3);
    const T = [2 * x + 1, 2 * y], R = [2 * x + 2, 2 * y + 1], B = [2 * x + 1, 2 * y + 2], L = [2 * x, 2 * y + 1];
    const t = { 1: [[T, L]], 2: [[R, T]], 3: [[R, L]], 4: [[B, R]], 5: [[T, L], [B, R]], 6: [[B, T]], 7: [[B, L]], 8: [[L, B]], 9: [[T, B]], 10: [[R, T], [L, B]], 11: [[R, B]], 12: [[L, R]], 13: [[T, R]], 14: [[L, T]] }[m];
    t?.forEach(([a, b]) => link(a, b));
  }
  const loops = [];
  while (next.size) {
    let node = next.values().next().value;
    const loop = [];
    while (node) { loop.push([node.from[0] / 2 + 0.5, node.from[1] / 2 + 0.5]); next.delete(key(...node.from)); node = next.get(key(...node.to)); }
    if (loop.length > 14) loops.push(loop);
  }
  return loops;
}

const smooth = (loop, rounds) => Array.from({ length: rounds }).reduce((pts) => pts.map((p, i) => {
  const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length];
  return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4];
}), loop);

// Point de bordure : de petits points le long du contour, légèrement rentrés.
function borderStitches(loop, length) {
  const pts = smooth(loop, 6), step = Math.max(3, Math.round(length)), out = [];
  for (let i = 0; i < pts.length; i += step) {
    const a = pts[i], b = pts[Math.min(i + step, pts.length) % pts.length];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 1) out.push([...a, ...b]);
  }
  return out;
}

export function stitchLogo({ labels, size, palette }, { spacing = 3.1, maxLen = 26 } = {}) {
  const data = [], blocks = [];
  palette.forEach((hex, k) => {
    const start = data.length / FIELDS;
    const angle = ((k % 2 ? -38 : 24) + k * 7) * (Math.PI / 180);
    fillRows(labels, size, k + 1, { angle, spacing, maxLen }).forEach((s) => data.push(...s, k, 0));
    contours(labels, size, k + 1).forEach((l) => borderStitches(l, 9).forEach((s) => data.push(...s, k, 1)));
    blocks.push({ hex, start, count: data.length / FIELDS - start });
  });
  const stitches = Float32Array.from(data);
  return { stitches, count: stitches.length / FIELDS, blocks, size };
}

// Estimation du nombre de points réels pour une largeur donnée (densité courante : 0,4 mm entre fils).
export function realStitchCount({ labels, size }, widthCm) {
  const filled = labels.reduce((n, l) => n + (l ? 1 : 0), 0) / (size * size);
  const areaMm2 = filled * (widthCm * 10) ** 2;
  return Math.round((areaMm2 / (0.4 * 3.5)) / 50) * 50;
}
