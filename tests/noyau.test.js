// Briques de base : couleurs, volumes, horloge et lecture de la géométrie.
import { describe, expect, it, vi } from 'vitest';
import { contrast, distance, hexToRgb, rgbToHex, shade } from '../src/core/color.js';
import { loadGeometry, parseGeometry } from '../src/core/geometry.js';
import { centroid, clamp, column, compact, cone, ellipsoid, gradient, keep, profile, relax, roundBox, smax, smin, smoothstep, splitMesh, surfaceNets, weld } from '../src/core/sdf.js';
import { createTimeline, damp, easing } from '../src/core/tween.js';

describe('couleurs', () => {
  it('lit les notations courte et longue, et revient au même code', () => {
    expect(hexToRgb('#fff')).toEqual([255, 255, 255]);
    expect(rgbToHex(hexToRgb('#e2382d'))).toBe('#e2382d');
    expect(rgbToHex([300, -4, 12.4])).toBe('#ff000c');
  });
  it('mesure le contraste dans les deux sens', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#ffffff', '#000000')).toBeCloseTo(21, 5);
    expect(contrast('#35aecb', '#35aecb')).toBe(1);
  });
  it('éclaircit, fonce et compare', () => {
    expect(shade('#808080', -1)).toBe('#000000');
    expect(shade('#808080', 1)).toBe('#ffffff');
    expect(distance([0, 0, 0], [0, 0, 0])).toBe(0);
    expect(distance([0, 0, 0], [0, 10, 0])).toBeGreaterThan(distance([0, 0, 0], [0, 0, 10]));
  });
});

describe('volumes', () => {
  const ball = (p) => Math.hypot(...p) - 0.1;
  it('mélange et borne les distances', () => {
    expect(smin(1, 5, 0.1)).toBeCloseTo(1);
    expect(smin(1, 1, 0.4)).toBeLessThan(1);
    expect(smax(1, 1, 0.4)).toBeGreaterThan(1);
    expect(clamp(5)).toBe(1);
    expect(smoothstep(1, 0, 0.25)).toBeCloseTo(smoothstep(0, 1, 0.75));
  });
  it('sait dire si un point est dedans ou dehors', () => {
    for (const f of [(p) => ellipsoid(p, [0, 0, 0], [1, 2, 1]), (p) => cone(p, [0, -1, 0], [0, 1, 0], 0.5, 0.3), (p) => roundBox(p, [0, 0, 0], [1, 1, 1], 0.1)]) {
      expect(f([0.05, 0, 0])).toBeLessThan(0);
      expect(f([4, 0, 0])).toBeGreaterThan(0);
    }
  });
  it('suit un profil de colonne', () => {
    const p = profile([[0, 1, 2, 0], [1, 3, 4, 0.5]]), col = column(p);
    expect(p(-1)[0]).toBeCloseTo(1);
    expect(p(2)[0]).toBeCloseTo(3);
    expect(col([0, 0.5, 0])).toBeLessThan(0);
    expect(col([9, 0.5, 0])).toBeGreaterThan(0);
  });
  it('maille une sphère fermée, proche de son rayon', () => {
    const mesh = relax(surfaceNets(ball, [-0.15, -0.15, -0.15], [0.15, 0.15, 0.15], 0.02), ball, 2), edges = new Map();
    mesh.verts.forEach((v) => expect(Math.abs(ball(v))).toBeLessThan(0.004));
    mesh.tris.forEach((t) => t.forEach((a, i) => { const b = t[(i + 1) % 3], k = a < b ? `${a}_${b}` : `${b}_${a}`; edges.set(k, (edges.get(k) ?? 0) + 1); }));
    expect([...edges.values()].every((n) => n === 2)).toBe(true);
    const { dir, len } = gradient(ball, [0.1, 0, 0]);
    expect(dir[0]).toBeCloseTo(1, 3); expect(len).toBeCloseTo(1, 3);
  });
  it('coupe, trie et soude un maillage sans point orphelin', () => {
    const mesh = surfaceNets(ball, [-0.15, -0.15, -0.15], [0.15, 0.15, 0.15], 0.02), cut = splitMesh(mesh, (p) => p[1] - 0.013);
    const top = keep(cut, (c) => c[1] > 0.013);
    expect(top.tris.length).toBeGreaterThan(0);
    expect(Math.min(...top.verts.map((v) => v[1]))).toBeGreaterThan(0.009);
    expect(centroid(top.verts, top.tris[0])).toHaveLength(3);
    const tidy = compact(weld(top, 0.004));
    expect(new Set(tidy.tris.flat()).size).toBe(tidy.verts.length);
  });
});

describe('horloge', () => {
  it('joue une transition jusqu’au bout, délai compris', async () => {
    const time = createTimeline(), seen = [];
    const done = time.run(1, (k) => seen.push(k), { ease: easing.linear, delay: 0.5 });
    time.update(0.25); expect(seen).toEqual([]);
    time.update(0.75); expect(seen.at(-1)).toBeCloseTo(0.5);
    expect(time.busy).toBe(true);
    time.update(5); expect(seen.at(-1)).toBe(1);
    await expect(done).resolves.toBe(true);
    expect(time.busy).toBe(false);
  });
  it('remplace ou annule une transition de même clé', async () => {
    const time = createTimeline(), a = time.run(1, () => {}, { key: 'x' }), b = time.run(1, () => {}, { key: 'x' });
    await expect(a).resolves.toBe(false);
    time.cancel('x');
    await expect(b).resolves.toBe(false);
  });
  it('termine aussitôt une transition sans durée', async () => {
    const time = createTimeline(), step = vi.fn(), done = time.run(0, step);
    time.update(0.01);
    expect(step).toHaveBeenCalledWith(1);
    await expect(done).resolves.toBe(true);
  });
  it('garde toutes les courbes entre leurs bornes', () => {
    Object.values(easing).forEach((f) => { expect(f(0)).toBeCloseTo(0); expect(f(1)).toBeCloseTo(1); });
    expect(damp(0, 1, 5, 10)).toBeCloseTo(1);
    // Même résultat en une fois ou en dix : la cadence d'affichage ne change rien.
    expect(Array.from({ length: 10 }).reduce((v) => damp(v, 1, 3, 0.01), 0)).toBeCloseTo(damp(0, 1, 3, 0.1), 10);
  });
});

describe('fichier de géométrie', () => {
  const file = () => {
    const head = new TextEncoder().encode(JSON.stringify({ a: { p: { type: 'Float32Array', offset: 0, length: 2 } }, n: 3 }).padEnd(80)), out = new ArrayBuffer(4 + head.length + 8);
    new DataView(out).setUint32(0, head.length, true); new Uint8Array(out, 4).set(head); new Float32Array(out, 4 + head.length).set([1.5, 2.5]);
    return out;
  };
  it('retrouve les tableaux et les valeurs simples', () => {
    const geo = parseGeometry(file());
    expect([...geo.a.p]).toEqual([1.5, 2.5]);
    expect(geo.n).toBe(3);
  });
  it('signale un fichier introuvable', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: false, status: 404 }));
    await expect(loadGeometry('x')).rejects.toThrow('404');
    vi.stubGlobal('fetch', async () => ({ ok: true, arrayBuffer: async () => file() }));
    await expect(loadGeometry('x')).resolves.toHaveProperty('n', 3);
    vi.unstubAllGlobals();
  });
});
