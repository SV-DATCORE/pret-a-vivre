import { describe, expect, it } from 'vitest';
import { closed, cut, largest, opened, without } from '../src/dessin/decoupe.js';
import { boundaryLoops } from '../src/forge/mesh.js';

// Deux panneaux de tissu cousus bord à bord : la couture passe en x = 0 et partage ses points.
function panels(n = 12, step = 0.02) {
  const position = [], pattern = [], piece = [], simIndex = [], index = [], known = new Map();
  for (const side of [0, 1]) {
    const first = piece.length;
    for (let r = 0; r <= n; r++) for (let c = 0; c <= n; c++) {
      const x = (side ? c : c - n) * step, y = r * step, key = `${x.toFixed(4)}_${y.toFixed(4)}`;
      if (!known.has(key)) { known.set(key, position.length / 3); position.push(x, y, 0); }
      pattern.push(c * step + side, y); piece.push(side); simIndex.push(known.get(key));
    }
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { const a = first + r * (n + 1) + c, d = a + n + 1; index.push(a, a + 1, d, a + 1, d + 1, d); }
  }
  return { position: Float32Array.from(position), pattern: Float32Array.from(pattern), piece: Uint8Array.from(piece), simIndex: Uint32Array.from(simIndex), index: Uint32Array.from(index) };
}
const areaOf = ({ position, simTris }) => { let sum = 0; for (let t = 0; t < simTris.length; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => position.subarray(3 * simTris[t + k], 3 * simTris[t + k] + 3)); sum += ((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2; } return sum; };

describe('ciseaux', () => {
  const round = ([x, y]) => 0.1 - Math.hypot(x, y - 0.12);
  it('découpe un rond à cheval sur une couture, à la bonne taille, sans ouvrir la couture', () => {
    const cloth = closed(cut(opened(panels()), round)), loops = boundaryLoops(cloth.simTris);
    expect(areaOf(cloth)).toBeCloseTo(0.48 * 0.24 - Math.PI * 0.01, 3);
    expect(loops).toHaveLength(2);
    const hole = loops.reduce((a, b) => (a.length < b.length ? a : b));
    for (const i of hole) expect(Math.hypot(cloth.position[3 * i], cloth.position[3 * i + 1] - 0.12)).toBeCloseTo(0.1, 3);
  });
  it('ne laisse pas d’éclats de tissu', () => {
    const { position, simTris } = closed(cut(opened(panels()), round));
    for (let t = 0; t < simTris.length; t += 3) for (let k = 0; k < 3; k++) { const a = 3 * simTris[t + k], b = 3 * simTris[t + ((k + 1) % 3)]; expect(Math.hypot(position[a] - position[b], position[a + 1] - position[b + 1])).toBeGreaterThan(0.002); }
  });
  it('garde la place à plat de chaque côté de la couture', () => {
    const { pattern, piece, position, simIndex } = closed(cut(opened(panels()), ([, y]) => y - 0.131));
    piece.forEach((p, i) => { const x = position[3 * simIndex[i]]; expect(Math.abs(pattern[2 * i] - (p ? x + 1 : x + 0.24))).toBeLessThan(0.006); expect(pattern[2 * i + 1]).toBeLessThan(0.1315); });
  });
  it('ne coupe que les pièces demandées, retire une pièce entière, et jette les chutes', () => {
    const cloth = opened(panels());
    expect(areaOf(closed(cut(cloth, ([, y]) => y - 0.12, (p) => p === 1)))).toBeCloseTo(0.24 * 0.24 * 1.5, 2);
    expect(areaOf(closed(without(cloth, (p) => p === 0)))).toBeCloseTo(0.24 * 0.24, 4);
    const strip = cut(cloth, ([x]) => 0.03 - Math.abs(x - 0.1));
    expect(boundaryLoops(closed(strip).simTris)).toHaveLength(2);
    expect(areaOf(closed(largest(strip)))).toBeCloseTo((0.24 + 0.07) * 0.24, 3);
    expect(largest(cloth)).toBe(cloth);
  });
});
