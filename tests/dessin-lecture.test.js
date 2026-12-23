import { describe, expect, it } from 'vitest';
import { corners, evened, runAt, traced } from '../src/dessin/contour.js';
import { cutOut, viewsOf } from '../src/dessin/detourage.js';
import { flooded, grown, overlap, pieces } from '../src/dessin/grille.js';
import { propose } from '../src/dessin/reperes.js';
import { drawn, EXPECTED, HIGH, maskOf, SCALE, SHAPES, STROKE, WIDE } from './dessins.js';

const shaded = (x, y) => [246 - x * 0.45 - y * 0.12, 240 - x * 0.42 - y * 0.12, 226 - x * 0.4 - y * 0.1];

describe('masques', () => {
  it('agrandir puis rétrécir ne change pas une forme pleine', () => {
    const mask = maskOf(SHAPES.tshirt);
    expect(overlap(grown(grown(mask, WIDE, HIGH, 3), WIDE, HIGH, -3), mask)).toBeGreaterThan(0.985);
    expect(grown(mask, WIDE, HIGH, 0)).toBe(mask);
  });
  it('remplit sans traverser un mur, et sépare les morceaux', () => {
    const walls = Uint8Array.from([0, 1, 0, 0, 1, 0, 0, 1, 0]);
    expect([...flooded(walls, 3, 3, [0])]).toEqual([1, 0, 0, 1, 0, 0, 1, 0, 0]);
    expect(pieces(walls.map((v) => 1 - v), 3, 3).map((p) => p.area)).toEqual([3, 3]);
    expect(overlap(new Uint8Array(4), new Uint8Array(4))).toBe(1);
  });
});

describe('détourage', () => {
  it.each(Object.keys(SHAPES))('détoure %s sur du papier photographié sous une lampe', (name) => {
    const { mask, plain } = cutOut(drawn(SHAPES[name], { paper: shaded }), WIDE, HIGH);
    expect(plain).toBe(true);
    expect(overlap(mask, maskOf(SHAPES[name], STROKE))).toBeGreaterThan(0.985);
  });
  it('garde l’intérieur blanc d’un dessin au trait, même si le trait s’interrompt un peu', () => {
    const { mask } = cutOut(drawn(SHAPES.epaules, { fill: null, gap: (x, y) => x < 40 && y > 80 && y < 81 }), WIDE, HIGH);
    expect(overlap(mask, maskOf(SHAPES.epaules, STROKE))).toBeGreaterThan(0.985);
  });
  it('se fie à la transparence quand l’image en a une', () => {
    const data = drawn(SHAPES.bustier), truth = maskOf(SHAPES.bustier);
    truth.forEach((v, i) => { data[i * 4 + 3] = v ? 255 : 0; });
    expect(overlap(cutOut(data, WIDE, HIGH).mask, truth)).toBe(1);
  });
  it('signale un fond trop chargé', () => {
    const noisy = (x, y) => [128 + 110 * Math.sin(x * 1.7 + y), 128 + 110 * Math.sin(y * 2.3), 128 + 110 * Math.cos(x * 0.9)];
    expect(cutOut(drawn(SHAPES.bustier, { paper: noisy }), WIDE, HIGH).plain).toBe(false);
    expect(cutOut(new Uint8ClampedArray(WIDE * HIGH * 4).fill(255), WIDE, HIGH).plain).toBe(false);
  });
  it('trouve le devant et le dos dessinés côte à côte', () => {
    const small = (dx) => SHAPES.epaules.map(([x, y]) => [x * 0.45 + dx, y * 0.45 + 30]), a = maskOf(small(3)), b = maskOf(small(52));
    const views = viewsOf(a.map((v, i) => v | b[i]), WIDE, HIGH);
    expect(views).toHaveLength(2);
    expect(views[0].box[0]).toBeLessThan(views[1].box[0]);
    expect(viewsOf(new Uint8Array(WIDE * HIGH), WIDE, HIGH)).toEqual([]);
  });
});

describe('contour', () => {
  it('fait le tour d’un carré et reconnaît ses coins et un creux', () => {
    const square = maskOf([[20, 20], [80, 20], [80, 80], [50, 50], [20, 80]]), path = evened(traced(square, WIDE, HIGH), 300);
    const all = corners(path, 10), sharp = all.filter((c) => c.open < 110), hollow = all.filter((c) => c.open > 240);
    expect(sharp.some((c) => Math.hypot(c.at[0] - 20 * SCALE, c.at[1] - 20 * SCALE) < 6)).toBe(true);
    expect(hollow.length).toBeGreaterThan(0);
    hollow.forEach((c) => { expect(Math.hypot(c.at[0] - 50 * SCALE, c.at[1] - 50 * SCALE)).toBeLessThan(24); expect(c.way[1]).toBeGreaterThan(0.8); });
    expect(traced(new Uint8Array(9), 3, 3)).toEqual([]);
    expect(traced(Uint8Array.from([0, 0, 0, 0, 1, 0, 0, 0, 0]), 3, 3)).toEqual([[1, 1]]);
  });
  it('lit un tronçon de ligne', () => {
    const mask = Uint8Array.from([0, 1, 1, 0, 1]);
    expect(runAt(mask, 5, 0, 1)).toEqual([1, 2]);
    expect(runAt(mask, 5, 0, 3, 1)).toEqual([1, 2]);
    expect(runAt(mask, 5, 0, 0)).toBeNull();
  });
});

describe('repères proposés', () => {
  it.each(Object.keys(SHAPES))('place les repères de %s', (name) => {
    const { pins, ...kind } = propose(maskOf(SHAPES[name]), WIDE, HIGH), { pins: wanted, ...sort } = EXPECTED[name];
    expect(kind).toEqual(sort);
    for (const [id, at] of Object.entries(wanted)) {
      const gap = Math.hypot(pins[id][0] / SCALE - at[0], pins[id][1] / SCALE - at[1]);
      expect(gap, `${id} : ${pins[id].map((v) => (v / SCALE).toFixed(1))} au lieu de ${at}`).toBeLessThan(4);
      if (id.endsWith('G')) { const twin = pins[`${id.slice(0, -1)}D`]; expect(Math.abs(twin[0] / SCALE - (100 - at[0])), id).toBeLessThan(4); }
    }
  });
  it('ne propose rien sur une image vide', () => { expect(propose(new Uint8Array(WIDE * HIGH), WIDE, HIGH)).toBeNull(); });
});
