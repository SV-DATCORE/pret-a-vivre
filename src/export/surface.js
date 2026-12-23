// Géométrie figée du vêtement pour le modèle 3D : surface de repos, pièces utiles et écussons.
import { smoothstep } from '../core/sdf.js';
import { HAUT } from '../garment/atlas.js';
import { regionAt, toLocal } from '../garment/design.js';

const ARM_SIDE = 0.27, CROTCH = 0.09; // au-delà de ARM_SIDE c'est une manche ; en deçà de CROTCH l'ourlet suit les deux jambes

// Normales lissées de la surface simulée, dans la pose de repos.
export function simNormals(position, tris) {
  const n = new Float32Array(position.length), P = position;
  for (let t = 0; t < tris.length; t += 3) {
    const [a, b, c] = [tris[t] * 3, tris[t + 1] * 3, tris[t + 2] * 3];
    const u = [0, 1, 2].map((k) => P[b + k] - P[a + k]), v = [0, 1, 2].map((k) => P[c + k] - P[a + k]);
    const x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const i of [a, b, c]) for (let k = 0; k < 3; k++) n[i + k] += x[k];
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; for (let k = 0; k < 3; k++) n[i + k] /= l; }
  return n;
}

// Ne garde que les triangles choisis et les points qu'ils utilisent.
export function keepTriangles(part, keep) {
  const { index, ...attributes } = part, kept = [], map = new Map(), order = [];
  for (let t = 0; t < index.length; t += 3) if (keep([index[t], index[t + 1], index[t + 2]])) kept.push(index[t], index[t + 1], index[t + 2]);
  const next = Uint32Array.from(kept, (i) => { if (!map.has(i)) { map.set(i, order.length); order.push(i); } return map.get(i); });
  const count = part.position.length / 3;
  const packed = Object.fromEntries(Object.entries(attributes).filter(([, a]) => a).map(([name, a]) => {
    const size = a.length / count, out = new a.constructor(order.length * size);
    order.forEach((from, to) => out.set(a.subarray(from * size, (from + 1) * size), to * size));
    return [name, out];
  }));
  return { ...packed, index: next };
}

export function garmentSurface(geo) {
  const normals = simNormals(geo.position, geo.simTris), count = geo.simIndex.length;
  const position = new Float32Array(count * 3), normal = new Float32Array(count * 3), skinIndex = new Uint8Array(count * 4), skinWeight = new Uint8Array(count * 4);
  for (let i = 0; i < count; i++) {
    const s = geo.simIndex[i], o = geo.offset[i], f = o < 0 ? -1 : 1;
    for (let k = 0; k < 3; k++) { position[3 * i + k] = geo.position[3 * s + k] + normals[3 * s + k] * o; normal[3 * i + k] = normals[3 * s + k] * f; }
    skinIndex.set(geo.skinIndex.subarray(4 * s, 4 * s + 4), 4 * i); skinWeight.set(geo.skinWeight.subarray(4 * s, 4 * s + 4), 4 * i);
  }
  return { position, normal, uv: geo.uv.slice(), skinIndex, skinWeight, index: geo.index.slice() };
}

// Écusson : les triangles sous le logo, recopiés juste au-dessus du tissu avec leurs propres coordonnées d'image.
export function decalPatch(surface, outer, spot, { layout = HAUT, lift = 0.0012 } = {}) {
  const { uv } = surface, piece = regionAt(spot.at, layout), local = (i) => toLocal([uv[2 * i], uv[2 * i + 1]], spot, layout.size);
  const crosses = (points, k) => Math.max(...points.map((p) => p[k])) > -0.5 && Math.min(...points.map((p) => p[k])) < 0.5;
  const part = keepTriangles({ ...surface, index: surface.index.subarray(0, outer) }, (tri) => {
    if (regionAt([uv[2 * tri[0]], uv[2 * tri[0] + 1]], layout) !== piece) return false;
    const points = tri.map(local);
    return crosses(points, 0) && crosses(points, 1);
  });
  const placed = new Float32Array(part.uv.length);
  for (let i = 0; i < placed.length; i += 2) placed.set(toLocal([part.uv[i], part.uv[i + 1]], spot, layout.size).map((v) => v + 0.5), i);
  return { ...part, position: part.position.map((v, i) => v + part.normal[i] * lift), uv: placed };
}

const nearest = (guide, [x, y, z]) => {
  let best = 0, far = Infinity;
  for (let i = 0; i < guide.length; i += 3) { const d = (guide[i] - x) ** 2 + (guide[i + 1] - y) ** 2 + (guide[i + 2] - z) ** 2; if (d < far) { far = d; best = i / 3; } }
  return best;
};
const mixWeights = (parts) => {
  const sum = new Map();
  parts.forEach(({ index, weight, share }) => weight.forEach((w, k) => { if (w * share > 0) sum.set(index[k], (sum.get(index[k]) ?? 0) + w * share); }));
  const top = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4), total = top.reduce((s, [, w]) => s + w, 0);
  const out = top.map(([bone, w]) => [bone, Math.round((w / total) * 255)]);
  out[0][1] += 255 - out.reduce((s, [, w]) => s + w, 0);
  return out;
};
// L'ourlet suit le bas porté dessous : sans tissu simulé, la cuisse ne doit pas traverser le haut. `from` > `to` en hauteur.
export function followBelow(surface, guide, { from, to }) {
  const skinIndex = surface.skinIndex.slice(), skinWeight = surface.skinWeight.slice(), P = surface.position;
  const four = (a, i) => a.subarray(4 * i, 4 * i + 4);
  for (let i = 0; i < P.length / 3; i++) {
    const share = smoothstep(from, to, P[3 * i + 1]);
    if (share <= 0 || Math.abs(P[3 * i]) > ARM_SIDE) continue;
    // Entre les deux jambes, l'ourlet passe progressivement de l'une à l'autre.
    const [x, y, z] = P.subarray(3 * i, 3 * i + 3), left = smoothstep(-CROTCH, CROTCH, x);
    const leg = (side, part) => { const g = nearest(guide.position, [side * Math.max(side * x, CROTCH), y, z]); return { index: four(guide.skinIndex, g), weight: four(guide.skinWeight, g), share: share * part }; };
    const mixed = mixWeights([{ index: four(surface.skinIndex, i), weight: four(surface.skinWeight, i), share: 1 - share }, leg(1, left), leg(-1, 1 - left)]);
    for (let k = 0; k < 4; k++) { skinIndex[4 * i + k] = mixed[k]?.[0] ?? 0; skinWeight[4 * i + k] = mixed[k]?.[1] ?? 0; }
  }
  return { ...surface, skinIndex, skinWeight };
}
