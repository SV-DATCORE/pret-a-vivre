// Géométrie du rendu réaliste : toutes les pièces réunies, puis rangées dans l'ordre de l'arbre qui guide les rayons.
import { BufferAttribute, BufferGeometry, Matrix3, Vector3 } from 'three';

export const WIDTH = 4096, PRECISION = 4095;
const LEAF = 0xffff0000;

/** Direction unitaire repliée sur un octaèdre, tenue dans un seul nombre. */
export function foldNormal(x, y, z) {
  const k = 1 / (Math.abs(x) + Math.abs(y) + Math.abs(z) || 1);
  let a = x * k, b = y * k;
  if (z < 0) [a, b] = [(1 - Math.abs(b)) * (a < 0 ? -1 : 1), (1 - Math.abs(a)) * (b < 0 ? -1 : 1)];
  return Math.round((a * 0.5 + 0.5) * PRECISION) * (PRECISION + 1) + Math.round((b * 0.5 + 0.5) * PRECISION);
}

export function unfoldNormal(v) {
  const a = (Math.floor(v / (PRECISION + 1)) / PRECISION) * 2 - 1, b = ((v % (PRECISION + 1)) / PRECISION) * 2 - 1, z = 1 - Math.abs(a) - Math.abs(b), t = Math.max(-z, 0);
  return new Vector3(a + (a >= 0 ? -t : t), b + (b >= 0 ? -t : t), z).normalize();
}

/**
 * Réunit des pièces dans le repère du monde.
 * @param {{ geometry: BufferGeometry, matrix: import('three').Matrix4, materials: number[] }[]} parts `materials` : une matière par groupe, ou une seule
 * @returns {{ position: Float32Array, about: Float32Array, index: Uint32Array }} `about` : normale repliée, uv, matière
 */
export function join(parts) {
  const sizes = parts.map(({ geometry: g }) => ({ v: g.attributes.position.count, i: g.index ? g.index.count : g.attributes.position.count }));
  const position = new Float32Array(3 * sizes.reduce((n, s) => n + s.v, 0)), about = new Float32Array((position.length / 3) * 4), index = new Uint32Array(sizes.reduce((n, s) => n + s.i, 0));
  const p = new Vector3(), n = new Vector3(), turn = new Matrix3();
  let v0 = 0, i0 = 0;
  parts.forEach(({ geometry: g, matrix, materials }, k) => {
    const { position: from, normal, uv } = g.attributes;
    turn.getNormalMatrix(matrix);
    for (let i = 0; i < sizes[k].v; i++) {
      p.fromBufferAttribute(from, i).applyMatrix4(matrix).toArray(position, 3 * (v0 + i));
      n.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize();
      about.set([foldNormal(n.x, n.y, n.z), uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0, materials[0]], 4 * (v0 + i));
    }
    for (let i = 0; i < sizes[k].i; i++) index[i0 + i] = v0 + (g.index ? g.index.getX(i) : i);
    if (materials.length > 1) for (const { start, count, materialIndex } of g.groups) for (let i = start; i < Math.min(start + count, sizes[k].i); i++) about[4 * index[i0 + i] + 3] = materials[materialIndex];
    v0 += sizes[k].v; i0 += sizes[k].i;
  });
  return { position, about, index };
}

export const asGeometry = ({ position, index }) => new BufferGeometry().setAttribute('position', new BufferAttribute(position, 3)).setIndex(new BufferAttribute(index, 1));

const sheet = (texels) => ({ height: Math.max(1, Math.ceil(texels / WIDTH)), data: new Float32Array(4 * WIDTH * Math.max(1, Math.ceil(texels / WIDTH))) });

/** Trois points par triangle, dans l'ordre des feuilles : un rayon lit ses triangles d'un seul tenant. */
export function spread(position, about, index) {
  const corners = sheet(index.length), notes = sheet(index.length);
  for (let i = 0; i < index.length; i++) {
    const v = index[i];
    corners.data.set([position[3 * v], position[3 * v + 1], position[3 * v + 2], about[4 * v + 3]], 4 * i);
    notes.data.set(about.subarray(4 * v, 4 * v + 4), 4 * i);
  }
  return { corners, notes };
}

/**
 * Nœuds de l'arbre, deux points chacun : (bas, −nombre de triangles ou axe de coupe), (haut, premier triangle ou nœud de droite).
 * @param {Float32Array} bounds boîtes de three-mesh-bvh, huit nombres par nœud
 * @param {Uint32Array} contents contenu de three-mesh-bvh, deux nombres par nœud
 */
export function nodes(bounds, contents, count) {
  const out = sheet(2 * count);
  for (let i = 0; i < count; i++) {
    const [what, where] = [contents[2 * i], contents[2 * i + 1]], leaf = (what & LEAF) !== 0;
    out.data.set([bounds[8 * i], bounds[8 * i + 1], bounds[8 * i + 2], leaf ? -(what & 0xffff) : what, bounds[8 * i + 4], bounds[8 * i + 5], bounds[8 * i + 6], leaf ? where : i + where], 8 * i);
  }
  return out;
}
