// Lanières d'une robe suspendue : elles partent du bord du bustier et passent par-dessus le cintre.
import { BufferAttribute } from 'three';
import { describe, expect, it } from 'vitest';
import { createStraps, edgePoint } from '../src/scene/lanieres.js';
import { geo } from './outils.js';

// Un bustier réduit à un anneau de points, sur deux hauteurs.
const ring = [1.2, 1.44].flatMap((y) => Array.from({ length: 48 }, (_, i) => { const a = (i * Math.PI) / 24 + .03; return [.155 * Math.sin(a), y, .1 * Math.cos(a)]; }));
const bustier = new BufferAttribute(new Float32Array(ring.flat()), 3);

describe('lanières', () => {
  it('partent du bord supérieur, devant et derrière', () => {
    for (const side of [-1, 1]) for (const face of [-1, 1]) {
      const p = edgePoint(bustier, side, face);
      expect(p.y).toBeCloseTo(1.44, 5); expect(p.x * side).toBeGreaterThan(.11); expect(p.z * face).toBeGreaterThan(0);
    }
  });
  it('se cousent franchement devant et dans le dos de la vraie robe, jamais sur la couture de côté', () => {
    const position = new BufferAttribute(geo.garments.robe.position, 3);
    for (const side of [-1, 1]) for (const face of [-1, 1]) expect(edgePoint(position, side, face).z * face).toBeGreaterThan(.04);
  });
  it('passent au-dessus du cintre, une de chaque côté', () => {
    const { position } = createStraps(bustier, () => 1.55).attributes, ys = Array.from({ length: position.count }, (_, i) => position.getY(i));
    expect(Math.max(...ys)).toBeGreaterThan(1.55); expect(Math.max(...ys)).toBeLessThan(1.565); expect(Math.min(...ys)).toBeCloseTo(1.428, 3);
    const sides = Array.from({ length: position.count }, (_, i) => Math.sign(position.getX(i)));
    expect(sides.filter((s) => s > 0)).toHaveLength(position.count / 2);
    expect([...position.array].every(Number.isFinite)).toBe(true);
  });
  it('ne coud rien sur une pièce qui n’a pas de bord à cet endroit', () => {
    expect(createStraps(new BufferAttribute(new Float32Array([0, 1, 0]), 3), () => 1.5).attributes.position.count).toBe(0);
  });
});
