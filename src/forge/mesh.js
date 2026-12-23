// Outils communs à toutes les pièces fabriquées : poids d'animation, normales et bords libres.
// Aucune dépendance à Node ni au navigateur : le même code sert au script de génération et au Worker.
import { packWeights } from '../body/weights.js';

/** Poids emballés. @param {Record<string, number>[]} weights un partage entre os par point */
export const skin = (weights) => {
  const all = weights.map(packWeights);
  return { skinIndex: new Uint8Array(all.flatMap((w) => w.idx)), skinWeight: new Uint8Array(all.flatMap((w) => w.wt)) };
};

export const points = (position) => Array.from({ length: position.length / 3 }, (_, i) => [...position.subarray(3 * i, 3 * i + 3)]);

/** Normales douces d'un maillage. @param {Float32Array} position @param {Uint32Array} tris */
export function normalsOf(position, tris) {
  const normal = new Float32Array(position.length);
  for (let t = 0; t < tris.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => tris[t + k] * 3), u = [0, 1, 2].map((k) => position[b + k] - position[a + k]), v = [0, 1, 2].map((k) => position[c + k] - position[a + k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const i of [a, b, c]) for (let k = 0; k < 3; k++) normal[i + k] += n[k];
  }
  for (let i = 0; i < normal.length; i += 3) {
    const l = Math.hypot(normal[i], normal[i + 1], normal[i + 2]) || 1;
    for (let k = 0; k < 3; k++) normal[i + k] /= l;
  }
  return normal;
}

/** Contours ouverts d'un tissu, sous forme de boucles ordonnées. @param {Uint32Array} tris trois points par triangle */
export function boundaryLoops(tris) {
  const open = new Map();
  for (let t = 0; t < tris.length; t += 3) for (let i = 0; i < 3; i++) open.set(`${tris[t + i]}_${tris[t + ((i + 1) % 3)]}`, [tris[t + i], tris[t + ((i + 1) % 3)]]);
  const next = new Map();
  for (const [a, b] of open.values()) if (!open.has(`${b}_${a}`)) next.set(a, b);
  const loops = [];
  while (next.size) {
    const loop = [];
    let v = next.keys().next().value;
    while (next.has(v)) { loop.push(v); const n = next.get(v); next.delete(v); v = n; }
    loops.push(loop);
  }
  return loops.filter((l) => l.length > 8);
}

/** Bord de l'encolure : le contour ouvert le plus haut. @param {Uint32Array} tris @param {Float32Array} position */
export function neckline(tris, position) {
  const height = (loop) => loop.reduce((s, i) => s + position[3 * i + 1], 0) / loop.length;
  return boundaryLoops(tris).reduce((high, loop) => (height(loop) > height(high) ? loop : high));
}
