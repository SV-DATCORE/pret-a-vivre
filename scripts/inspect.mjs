// Contrôle du fichier généré : bords, orientation des faces, poids.
import { readFileSync } from 'node:fs';
const b = readFileSync('src/assets/geometrie.bin');
const n = b.readUInt32LE(0), head = JSON.parse(b.subarray(4, 4 + n)), base = 4 + n;
const T = { Float32Array, Uint32Array, Uint8Array };
const get = (r) => new T[r.type](b.buffer.slice(b.byteOffset + base + r.offset, b.byteOffset + base + r.offset + r.length * T[r.type].BYTES_PER_ELEMENT));
for (const [k, g] of Object.entries(head.garments)) {
  const pos = get(g.position), tri = get(g.simTris), P = (i) => [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]];
  const edges = new Map();
  for (let t = 0; t < tri.length; t += 3) for (let i = 0; i < 3; i++) { const a = tri[t + i], c = tri[t + (i + 1) % 3]; edges.set(`${a}_${c}`, (edges.get(`${a}_${c}`) || 0) + 1); }
  const open = [...edges.keys()].filter((e) => !edges.has(e.split('_').reverse().join('_')));
  const out = {}; open.forEach((e) => { const a = e.split('_')[0]; out[a] = (out[a] || 0) + 1; });
  const multi = Object.entries(out).filter(([, c]) => c > 1).map(([a]) => P(+a).map((v) => v.toFixed(3)));
  const lens = [...edges.keys()].map((e) => { const [a, c] = e.split('_').map(Number), p = P(a), q = P(c); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); }).sort((a, c) => a - c);
  let vol = 0; for (let t = 0; t < tri.length; t += 3) { const [a, c, d] = [P(tri[t]), P(tri[t + 1]), P(tri[t + 2])]; vol += (a[0] * (c[1] * d[2] - c[2] * d[1]) - a[1] * (c[0] * d[2] - c[2] * d[0]) + a[2] * (c[0] * d[1] - c[1] * d[0])) / 6; }
  console.log(k, { bords: open.length, dup: [...edges.values()].filter((c) => c > 1).length, multi: multi.slice(0, 8), min: lens[0], med: lens[lens.length >> 1], max: lens.at(-1), vol });
}
