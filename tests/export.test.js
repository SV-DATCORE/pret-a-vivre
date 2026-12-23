import { BufferAttribute, BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { tidyForGltf, withTangents } from '../src/export/model.js';

const geometry = () => {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(9), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 0, 3, 4, 0]), 3));
  g.setAttribute('skinIndex', new BufferAttribute(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]), 4));
  g.setAttribute('skinWeight', new BufferAttribute(new Uint8Array([255, 0, 0, 0, 128, 127, 0, 0, 0, 0, 0, 255]), 4, true));
  return g;
};

describe('withTangents', () => {
  it('Un triangle sans surface sur le patron reçoit quand même une tangente, d’équerre avec sa normale', () => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 0, 1, 1]), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 1, 0, 0]), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5]), 2));
    g.setIndex([0, 1, 2, 3, 4, 5]);
    const { tangent, normal } = withTangents(g).attributes;
    for (let i = 0; i < 6; i++) {
      const [t, n] = [tangent, normal].map((a) => [a.getX(i), a.getY(i), a.getZ(i)]);
      expect(Math.hypot(...t)).toBeCloseTo(1, 5);
      expect(t[0] * n[0] + t[1] * n[1] + t[2] * n[2]).toBeCloseTo(0, 5);
      expect(Math.abs(tangent.getW(i))).toBe(1);
    }
  });
});

describe('tidyForGltf', () => {
  it('ramène chaque normale à une longueur de 1', () => {
    const n = tidyForGltf(geometry()).attributes.normal.array;
    expect(Array.from(n.slice(0, 3))).toEqual([0, 0, 1]);
    expect(n[6]).toBeCloseTo(0.6); expect(n[7]).toBeCloseTo(0.8);
  });
  it('fait pointer une normale nulle vers le haut', () => {
    expect(Array.from(tidyForGltf(geometry()).attributes.normal.array.slice(3, 6))).toEqual([0, 1, 0]);
  });
  it('ne cite plus un os dont le poids est nul', () => {
    expect(Array.from(tidyForGltf(geometry()).attributes.skinIndex.array)).toEqual([1, 0, 0, 0, 5, 6, 0, 0, 0, 0, 0, 12]);
  });
  it('laisse la géométrie d’origine intacte', () => {
    const g = geometry();
    tidyForGltf(g);
    expect(g.attributes.normal.array[2]).toBe(2);
    expect(g.attributes.skinIndex.array[1]).toBe(2);
  });
});
