// Réduit une image à quelques couleurs de fil et isole le logo de son fond.
import { distance, rgbToHex } from '../core/color.js';

const pixel = (d, i) => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]];

// Fond uni : si les quatre coins ont la même couleur opaque, on l'efface depuis les bords.
export function removeBackground(data, w, h, tolerance = 42) {
  const corners = [0, w - 1, (h - 1) * w, h * w - 1];
  if (corners.some((i) => data[i * 4 + 3] < 250)) return data;
  const bg = pixel(data, 0);
  if (corners.some((i) => distance(pixel(data, i), bg) > tolerance)) return data;
  const out = Uint8ClampedArray.from(data), seen = new Uint8Array(w * h), stack = [];
  const push = (x, y) => {
    const i = y * w + x;
    if (x < 0 || y < 0 || x >= w || y >= h || seen[i]) return;
    seen[i] = 1;
    if (distance(pixel(data, i), bg) <= tolerance) { out[i * 4 + 3] = 0; stack.push(x, y); }
  };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (stack.length) { const y = stack.pop(), x = stack.pop(); push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1); }
  return out;
}

// k-moyennes sur les pixels visibles. Retourne { labels (0 = vide, k+1 = couleur), palette }.
export function quantize(data, w, h, { colors = 6, merge = 46, minShare = 0.012 } = {}) {
  const solid = [];
  for (let i = 0; i < w * h; i++) if (data[i * 4 + 3] > 127) solid.push(i);
  const labels = new Uint8Array(w * h);
  if (!solid.length) return { labels, palette: [] };
  const step = Math.max(1, Math.floor(solid.length / 6000));
  const sample = solid.filter((_, k) => k % step === 0).map((i) => pixel(data, i));
  let centers = [sample[0]];
  while (centers.length < colors) {
    const far = sample.reduce((best, p) => { const d = Math.min(...centers.map((c) => distance(c, p))); return d > best.d ? { d, p } : best; }, { d: 0, p: null });
    if (!far.p || far.d < merge) break;
    centers = [...centers, far.p];
  }
  const nearest = (p, list) => list.reduce((b, c, k) => { const d = distance(c, p); return d < b.d ? { d, k } : b; }, { d: Infinity, k: 0 }).k;
  for (let round = 0; round < 8; round++) {
    const sums = centers.map(() => [0, 0, 0, 0]);
    sample.forEach((p) => { const s = sums[nearest(p, centers)]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; });
    centers = sums.map((s, k) => (s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : centers[k]));
  }
  const count = (list) => { const c = list.map(() => 0); sample.forEach((p) => c[nearest(p, list)]++); return c; };
  const shares = count(centers);
  const kept = centers.map((c, k) => ({ c, n: shares[k] })).filter(({ n }) => n / sample.length >= minShare).sort((a, b) => b.n - a.n).map(({ c }) => c);
  const merged = kept.reduce((list, c) => (list.some((o) => distance(o, c) < merge * 0.8) ? list : [...list, c]), []);
  for (const i of solid) labels[i] = nearest(pixel(data, i), merged) + 1;
  return { labels, palette: merged.map(rgbToHex) };
}
