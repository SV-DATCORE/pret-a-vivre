// Champs de distance signés et extraction de surface (naive surface nets).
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

export const roundBox = (p, c, h, r) => {
  const x = Math.abs(p[0] - c[0]) - h[0] + r, y = Math.abs(p[1] - c[1]) - h[1] + r, z = Math.abs(p[2] - c[2]) - h[2] + r;
  return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(Math.max(x, y, z), 0) - r;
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

const EDGES = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];

export function surfaceNets(sdf, lo, hi, cell) {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / cell) + 1);
  // Grille centrée : un volume symétrique donne un maillage symétrique.
  const min = lo.map((v, i) => (v + hi[i] - (n[i] - 1) * cell) / 2);
  const at = (i, j, k) => i + n[0] * (j + n[1] * k);
  const field = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++)
    field[at(i, j, k)] = sdf([min[0] + i * cell, min[1] + j * cell, min[2] + k * cell]);

  const cellVert = new Int32Array(field.length).fill(-1);
  const verts = [], tris = [];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const v = [];
    let mask = 0;
    for (let c = 0; c < 8; c++) {
      const s = field[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))];
      v.push(s);
      if (s < 0) mask |= 1 << c;
    }
    if (mask === 0 || mask === 255) continue;
    let x = 0, y = 0, z = 0, count = 0;
    for (const [a, b] of EDGES) {
      if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
      const t = v[a] / (v[a] - v[b]);
      x += lerp(a & 1, b & 1, t); y += lerp((a >> 1) & 1, (b >> 1) & 1, t); z += lerp(a >> 2, b >> 2, t);
      count++;
    }
    cellVert[at(i, j, k)] = verts.length;
    verts.push([min[0] + (i + x / count) * cell, min[1] + (j + y / count) * cell, min[2] + (k + z / count) * cell]);
  }
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) tris.push([a, c, b], [a, d, c]); else tris.push([a, b, c], [a, c, d]);
  };
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const s = field[at(i, j, k)] < 0;
    if (s !== field[at(i + 1, j, k)] < 0)
      quad(cellVert[at(i, j - 1, k - 1)], cellVert[at(i, j, k - 1)], cellVert[at(i, j, k)], cellVert[at(i, j - 1, k)], !s);
    if (s !== field[at(i, j + 1, k)] < 0)
      quad(cellVert[at(i - 1, j, k - 1)], cellVert[at(i - 1, j, k)], cellVert[at(i, j, k)], cellVert[at(i, j, k - 1)], !s);
    if (s !== field[at(i, j, k + 1)] < 0)
      quad(cellVert[at(i - 1, j - 1, k)], cellVert[at(i, j - 1, k)], cellVert[at(i, j, k)], cellVert[at(i - 1, j, k)], !s);
  }
  return { verts, tris };
}

export const gradient = (f, p, e = 5e-4) => {
  const g = [0, 1, 2].map((i) => {
    const a = [...p], b = [...p];
    a[i] += e; b[i] -= e;
    return f(a) - f(b);
  });
  const l = Math.hypot(...g) || 1;
  return { dir: g.map((v) => v / l), len: l / (2 * e) };
};

// Lissage tangentiel puis projection : des triangles réguliers qui restent sur la surface.
export function relax({ verts, tris }, sdf, rounds = 4) {
  const near = verts.map(() => new Set());
  for (const [a, b, c] of tris) { near[a].add(b).add(c); near[b].add(a).add(c); near[c].add(a).add(b); }
  let cur = verts;
  for (let r = 0; r < rounds; r++) {
    cur = cur.map((p, i) => {
      const ns = [...near[i]];
      if (!ns.length) return p;
      const m = [0, 1, 2].map((k) => ns.reduce((s, j) => s + cur[j][k], 0) / ns.length);
      const q = p.map((v, k) => lerp(v, m[k], 0.55));
      const g = gradient(sdf, q);
      const d = clamp(sdf(q) / Math.max(g.len, 0.3), -0.01, 0.01);
      return q.map((v, k) => v - g.dir[k] * d);
    });
  }
  return { verts: cur, tris };
}

// Découpe le maillage le long de f = 0 pour obtenir des bords et des coutures nets.
export function splitMesh({ verts, tris }, f, snap = 0.003) {
  const out = verts.map((p) => {
    const d = f(p);
    if (Math.abs(d) > snap) return p;
    const g = gradient(f, p);
    return p.map((v, k) => v - (g.dir[k] * d) / Math.max(g.len, 0.2));
  });
  const val = out.map((p) => { const d = f(p); return Math.abs(d) < 2e-4 ? 0 : d; });
  const cache = new Map(), result = [];
  const cut = (a, b) => {
    const key = a < b ? `${a}_${b}` : `${b}_${a}`;
    if (!cache.has(key)) {
      const t = val[a] / (val[a] - val[b]);
      cache.set(key, out.length);
      out.push(out[a].map((v, k) => lerp(v, out[b][k], t)));
      val.push(0);
    }
    return cache.get(key);
  };
  for (const tri of tris) {
    const s = tri.map((i) => Math.sign(val[i]));
    if (!(s.includes(1) && s.includes(-1))) { result.push(tri); continue; }
    if (s.includes(0)) {
      const i = s.indexOf(0), a = tri[i], b = tri[(i + 1) % 3], c = tri[(i + 2) % 3], m = cut(b, c);
      result.push([a, b, m], [a, m, c]);
      continue;
    }
    const i = [0, 1, 2].find((k) => s[k] !== s[(k + 1) % 3] && s[k] !== s[(k + 2) % 3]);
    const a = tri[i], b = tri[(i + 1) % 3], c = tri[(i + 2) % 3], ab = cut(a, b), ac = cut(a, c);
    result.push([a, ab, ac], [ab, b, c], [ab, c, ac]);
  }
  return { verts: out, tris: result };
}

export const centroid = (verts, t) => [0, 1, 2].map((k) => (verts[t[0]][k] + verts[t[1]][k] + verts[t[2]][k]) / 3);

export function compact({ verts, tris }) {
  const map = new Map(), out = [];
  const use = (i) => {
    if (!map.has(i)) { map.set(i, out.length); out.push(verts[i]); }
    return map.get(i);
  };
  const next = tris.map((t) => t.map(use)).filter(([a, b, c]) => a !== b && b !== c && a !== c);
  return { verts: out, tris: next };
}

export const keep = (mesh, test) => compact({ verts: mesh.verts, tris: mesh.tris.filter((t) => test(centroid(mesh.verts, t))) });

// Fusionne les arêtes minuscules : sans cela, la simulation du tissu devient instable.
export function weld({ verts, tris }, minLen) {
  const root = verts.map((_, i) => i);
  const find = (i) => (root[i] === i ? i : find(root[i]));
  for (const t of tris) for (let i = 0; i < 3; i++) {
    const a = find(t[i]), b = find(t[(i + 1) % 3]);
    if (a !== b && Math.hypot(...verts[a].map((v, k) => v - verts[b][k])) < minLen) root[Math.max(a, b)] = Math.min(a, b);
  }
  return compact({ verts, tris: tris.map((t) => t.map(find)) });
}
