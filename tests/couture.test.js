import { describe, expect, it } from 'vitest';
import { clothOf, crossing, edgeOf, facing, leanOf, plumb, pointAt, rimsOf, trail, walk } from '../src/garment/couture.js';

/** Tube de tissu : `sides` pans, de `low` à `high`, ouvert aux deux bouts. Faces tournées vers l'extérieur. */
function tube({ radius = 0.15, low = 0.5, high = 1.4, sides = 48, rows = 30, x = 0, axis = 'y' } = {}) {
  const position = [], tris = [];
  for (let r = 0; r <= rows; r++) for (let s = 0; s < sides; s++) {
    const a = (2 * Math.PI * s) / sides, y = low + ((high - low) * r) / rows;
    position.push(...(axis === 'y' ? [x + radius * Math.sin(a), y, radius * Math.cos(a)] : [y, 1.3 + radius * Math.sin(a), -radius * Math.cos(a)]));
  }
  for (let r = 0; r < rows; r++) for (let s = 0; s < sides; s++) {
    const a = r * sides + s, b = r * sides + ((s + 1) % sides), c = a + sides, d = b + sides;
    tris.push(a, b, d, a, d, c);
  }
  return { position: Float32Array.from(position), simTris: Uint32Array.from(tris) };
}
const joined = (...parts) => {
  let n = 0;
  const position = [], tris = [];
  for (const p of parts) { position.push(...p.position); tris.push(...p.simTris.map((i) => i + n)); n += p.position.length / 3; }
  return { position: Float32Array.from(position), simTris: Uint32Array.from(tris) };
};
const cloth = (part) => clothOf(part.position, part.simTris);

describe('marcher sur le tissu', () => {
  const part = tube(), on = cloth(part), { hems: [hem], neck } = rimsOf(part);
  it('regarde vers l’extérieur', () => {
    const n = facing(on, 0), p = pointAt(on, { t: 0, share: [1 / 3, 1 / 3, 1 / 3] });
    expect(n[0] * p[0] + n[2] * p[2]).toBeGreaterThan(0.14);
  });
  it('rentre dans le tissu depuis le bord, à la distance demandée', () => {
    const start = edgeOf(on, hem).at(0.123), there = walk(on, start, start.way, 0.2), [x, y, z] = pointAt(on, there);
    expect(start.way[1]).toBeCloseTo(1, 5);
    expect(y).toBeCloseTo(0.7, 4); expect(Math.hypot(x, z)).toBeCloseTo(0.15, 2); expect(there.left).toBe(0);
    there.share.forEach((s) => { expect(s).toBeGreaterThan(-1e-6); expect(s).toBeLessThan(1 + 1e-6); });
  });
  it('fait le tour d’un tube sans changer de hauteur', () => {
    const from = { t: 0, share: [0.4, 0.3, 0.3] }, [, y0] = pointAt(on, from), n = facing(on, 0), way = [n[2], 0, -n[0]];
    const there = walk(on, from, way, 0.4);
    expect(pointAt(on, there)[1]).toBeCloseTo(y0, 4);
  });
  it('passe le bord en prolongeant le tissu tout droit', () => {
    const start = edgeOf(on, hem).at(0.05), there = walk(on, start, start.way.map((v) => -v), 0.01);
    expect(pointAt(on, there)[1]).toBeCloseTo(0.49, 4); expect(there.left).toBeCloseTo(0.01, 5);
  });
  it('compte une direction sur les côtés du triangle', () => {
    const [bu, bv] = leanOf(on, 0, [0, 1, 0]), [a, b, c] = [0, 1, 2].map((k) => part.position.subarray(3 * part.simTris[k], 3 * part.simTris[k] + 3));
    expect([0, 1, 2].map((k) => bu * (b[k] - a[k]) + bv * (c[k] - a[k]))[1]).toBeCloseTo(1, 4);
  });
  it('fait le tour du bord et revient à son départ', () => {
    const edge = edgeOf(on, neck);
    expect(edge.long).toBeCloseTo(2 * Math.PI * 0.15, 2);
    expect(pointAt(on, edge.at(0))).toEqual(pointAt(on, edge.at(edge.long)));
    expect(edge.at(0.1).way[1]).toBeCloseTo(-1, 5);
  });
});

describe('les bords d’une pièce', () => {
  it('reconnaît l’ourlet, l’encolure et les deux manches', () => {
    const { hems, neck, arms } = rimsOf(joined(tube(), tube({ radius: 0.06, low: 0.3, high: 0.6, axis: 'x' }), tube({ radius: 0.06, low: -0.6, high: -0.3, axis: 'x' })));
    expect(hems).toHaveLength(1); expect(neck).not.toBeNull();
    expect(arms.map((a) => a.side).sort()).toEqual([-1, -1, 1, 1]);
  });
  it('donne un ourlet à chaque jambe', () => {
    const { hems } = rimsOf(joined(tube({ radius: 0.07, x: 0.1 }), tube({ radius: 0.07, x: -0.1 })));
    expect(hems).toHaveLength(2);
  });
  it('n’invente pas d’encolure à une pièce au bord unique', () => {
    const { hems, neck } = rimsOf(tube(), [Array.from({ length: 48 }, (_, i) => i)]);
    expect(hems).toHaveLength(1); expect(neck).toBeNull();
  });
});

describe('le milieu d’une pièce', () => {
  const part = tube(), on = cloth(part), { neck } = rimsOf(part);
  it('croise le bord devant et derrière', () => {
    expect(pointAt(on, crossing(on, neck, 0.01, 1))[2]).toBeGreaterThan(0.14);
    expect(pointAt(on, crossing(on, neck, 0.01, -1))[2]).toBeLessThan(-0.14);
    expect(crossing(on, neck, 0.9, 1)).toBeNull();
  });
  it('descend tout droit et s’arrête à la longueur demandée', () => {
    const line = trail(on, crossing(on, neck, 0.01, 1), 0.01, 0.3), spots = line.map((s) => pointAt(on, s));
    expect(line).toHaveLength(31);
    spots.forEach(([x], i) => { expect(x).toBeCloseTo(0.01, 4); expect(spots[i][1]).toBeCloseTo(1.4 - i * 0.01, 3); });
    expect(plumb(on)(line[4].t)[1]).toBeLessThan(-0.99);
  });
  it('s’arrête au bord du tissu', () => {
    const line = trail(on, crossing(on, neck, 0.01, 1), 0.05, 5);
    expect(pointAt(on, line.at(-1))[1]).toBeGreaterThanOrEqual(0.5 - 1e-6); expect(line.length).toBeLessThan(20);
  });
});
