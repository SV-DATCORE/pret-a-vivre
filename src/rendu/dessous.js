// Le corps passe vraiment sous le tissu. À l'écran, le nuanceur du studio le recule le long du regard ; des rayons venus de partout le verraient percer.
import { BufferAttribute, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';

// Mètres : jusqu'où un corps qui perce dépasse, et jeu laissé dessous.
const PIERCED = 0.01, GAP = 0.005;
// Un point qui perce est en face du tissu, et tourné comme lui. Une main posée sur la hanche lui tourne le dos : elle reste dehors.
const FACING = 0.7, TURNED = 0.2;
const GRAIN = 1e5;

/** Triangles au bord du tissu (encolure, poignets, ourlet) : là, la peau sort pour de bon. Les coutures, points doublés au même endroit, ne comptent pas. */
export function rims({ index, attributes: { position } }) {
  const ids = new Map(), sides = new Map(), key = (i) => [position.getX(i), position.getY(i), position.getZ(i)].map((v) => Math.round(v * GRAIN)).join();
  const spot = Array.from({ length: position.count }, (_, i) => { const k = key(i); if (!ids.has(k)) ids.set(k, ids.size); return ids.get(k); });
  const corners = Array.from(index.array, (i) => spot[i]), side = (a, b) => (a < b ? `${a},${b}` : `${b},${a}`);
  const around = (t) => [0, 1, 2].map((k) => side(corners[3 * t + k], corners[3 * t + ((k + 1) % 3)]));
  const count = corners.length / 3, edge = new Set(), out = new Set();
  for (let t = 0; t < count; t++) for (const s of around(t)) sides.set(s, (sides.get(s) ?? 0) + 1);
  sides.forEach((n, s) => { if (n === 1) s.split(',').forEach((i) => edge.add(Number(i))); });
  for (let t = 0; t < count; t++) if ([0, 1, 2].some((k) => edge.has(corners[3 * t + k]))) out.add(t);
  return out;
}

/**
 * Rentre sous le tissu les points d'une pièce qui l'effleurent ou le percent.
 * @param {import('three').BufferGeometry} body pièce portée dessous
 * @param {import('three').BufferGeometry} cloth tissu, normales vers l'extérieur, dans le même repère
 * @returns {import('three').BufferGeometry} copie de la pièce ; l'originale ne change pas
 */
export function tuck(body, cloth) {
  const tree = new MeshBVH(cloth, { indirect: true }), open = rims(cloth), { position: from, normal: facing } = body.attributes, place = from.array.slice(), { normal } = cloth.attributes, { index } = cloth;
  const p = new Vector3(), n = new Vector3(), v = new Vector3(), found = {};
  for (let i = 0; i < from.count; i++) {
    const hit = tree.closestPointToPoint(p.fromBufferAttribute(from, i), found, 0, PIERCED / FACING);
    if (!hit || open.has(hit.faceIndex)) continue;
    n.set(0, 0, 0);
    for (let k = 0; k < 3; k++) n.add(v.fromBufferAttribute(normal, index.getX(3 * hit.faceIndex + k)));
    const height = v.subVectors(p, hit.point).dot(n.normalize()), pierces = height > -GAP && height < PIERCED && Math.abs(height) >= FACING * hit.distance;
    if (pierces && v.fromBufferAttribute(facing, i).dot(n) > TURNED) p.addScaledVector(n, -GAP - height).toArray(place, 3 * i);
  }
  return body.clone().setAttribute('position', new BufferAttribute(place, 3));
}
