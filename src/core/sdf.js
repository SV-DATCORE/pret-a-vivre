// Bornes, mélanges et champs de distance signés.
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
export const smax = (a, b, k) => -smin(-a, -b, k);

export const ellipsoid = (p, c, r) => {
  const x = (p[0] - c[0]) / r[0], y = (p[1] - c[1]) / r[1], z = (p[2] - c[2]) / r[2];
  const k0 = Math.hypot(x, y, z);
  const k1 = Math.hypot(x / r[0], y / r[1], z / r[2]);
  return k1 < 1e-9 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
};

// Capsule dont le rayon varie d'une extrémité à l'autre.
export const cone = (p, a, b, ra, rb) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const px = p[0] - a[0], py = p[1] - a[1], pz = p[2] - a[2];
  const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz));
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - lerp(ra, rb, t);
};

// Interpolation lisse d'une table [[y, ...valeurs], ...] triée par y croissant.
export const profile = (table) => (y) => {
  if (y <= table[0][0]) return table[0].slice(1);
  const last = table[table.length - 1];
  if (y >= last[0]) return last.slice(1);
  const i = table.findIndex((row) => row[0] > y) - 1;
  const p0 = table[Math.max(0, i - 1)], p1 = table[i], p2 = table[i + 1], p3 = table[Math.min(table.length - 1, i + 2)];
  const h = p2[0] - p1[0], t = (y - p1[0]) / h;
  return p1.slice(1).map((_, k) => {
    const j = k + 1;
    const m1 = ((p2[j] - p0[j]) / (p2[0] - p0[0] || 1)) * h, m2 = ((p3[j] - p1[j]) / (p3[0] - p1[0] || 1)) * h;
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p1[j] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[j] + (t3 - t2) * m2;
  });
};

// Colonne verticale à section super-elliptique : [largeur, profondeur, centre z] en fonction de y.
export const column = (prof, power = 2.3) => (p) => {
  const [w, d, cz] = prof(p[1]);
  const q = (Math.abs(p[0] / w) ** power + Math.abs((p[2] - cz) / d) ** power) ** (1 / power);
  const len = Math.hypot(p[0], p[2] - cz);
  return q < 1e-6 ? -Math.min(w, d) : len * (1 - 1 / q);
};
