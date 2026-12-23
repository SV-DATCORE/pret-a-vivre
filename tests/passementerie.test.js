// La passementerie : des garnitures cousues sur de vraies pièces, au bon bord, qui suivent leur tissu.
import { beforeAll, describe, expect, it } from 'vitest';
import { normalsOf } from '../src/garment/couches.js';
import { rimsOf } from '../src/garment/couture.js';
import { bonesOf, buried, enrollTrims, gathered, hasTrims, hiddenOf, layBow, layRank, laySoft, motifOf, openIn, pressed, sewTrims } from '../src/garment/passementerie.js';
import { all, at, gap, garments, read } from './outils.js';

const partOf = (type, extra = {}) => { const g = garments[type]; return { position: g.position, tris: g.simTris, normal: normalsOf(g.position, g.simTris), ...extra }; };
/** Pose une garniture souple ou un nœud sur son tissu. */
const laid = (piece, { position, normal }, sink = null) => { const n = piece.kind === 'pose' ? piece.shift.length : 3 * piece.off.length, p = new Float32Array(n), q = new Float32Array(n); if (piece.kind === 'pose') layBow(piece, position, null, p, q); else laySoft(piece, position, normal, sink, p, q); return { position: p, normal: q }; };
const ranked = (piece, { position, normal }) => { const m = new Float32Array(16 * piece.count); layRank(piece, position, normal, null, m); return m; };
const spots = (m) => Array.from({ length: m.length / 16 }, (_, i) => [...m.subarray(16 * i + 12, 16 * i + 15)]);
const nearest = (list) => (p) => list.reduce((m, q) => Math.min(m, gap(p, q)), Infinity);
const span = (list, k) => { const v = list.map((p) => p[k]); return [Math.min(...v), Math.max(...v)]; };

it('sans ses motifs, rien ne se coud', () => { expect(hasTrims()).toBe(false); expect(sewTrims(partOf('tee'), { ourlet: 'volant' })).toEqual([]); });

describe('coudre', () => {
  beforeAll(() => enrollTrims(read('src/assets/passementerie/pieces.bin')));

  it('les motifs sont légers, et ont leur version simple pour le fichier 3D', () => {
    for (const name of ['perle', 'sequin', 'dent']) expect(motifOf(name, true).index.length).toBeLessThan(motifOf(name).index.length);
    expect(motifOf('volant', true)).toBe(motifOf('volant'));
  });
  it('un volant suit tout l’ourlet, se pose dehors et dépasse un peu', () => {
    const part = partOf('robe', { moulded: true }), [frill] = sewTrims(part, { ourlet: 'volant' }), { position, normal } = laid(frill, part), points = all(position), low = span(all(part.position), 1)[0], [bottom, top] = span(points, 1);
    expect(bottom).toBeLessThan(low + 0.001); expect(bottom).toBeGreaterThan(low - 0.012); expect(top - bottom).toBeGreaterThan(0.03); expect(top - bottom).toBeLessThan(0.09);
    // Il fait tout le tour : chaque point de l'ourlet a du volant près de lui.
    const { hems: [hem] } = rimsOf({ position: part.position, simTris: part.tris }), near = nearest(points.filter((_, i) => i % 3 === 0));
    for (const i of hem.filter((_, k) => k % 9 === 0)) expect(near(at(part.position, i))).toBeLessThan(0.014);
    all(normal).forEach((n) => expect(Math.hypot(...n)).toBeCloseTo(1, 3)); expect(Math.min(...frill.off)).toBeGreaterThan(0);
  });
  it('un volant d’encolure pend du bord, un volant de poignet va aux deux manches', () => {
    const part = partOf('tee'), [collar] = sewTrims(part, { encolure: 'volant' }), { neck } = rimsOf({ position: part.position, simTris: part.tris }), [bottom] = span(all(laid(collar, part).position), 1), [low] = span(neck.map((i) => at(part.position, i)), 1);
    expect(bottom).toBeLessThan(low - 0.015); expect(bottom).toBeGreaterThan(low - 0.08);
    const cuffs = sewTrims(partOf('chemise'), { poignets: 'volant' }); expect(cuffs).toHaveLength(2); const [a, b] = cuffs.map((c) => span(all(laid(c, partOf('chemise')).position), 0)); expect(Math.sign(a[0])).toBe(-Math.sign(b[0]));
  });
  it('perles et paillettes courent le long du bord, à pas réguliers', () => {
    const part = partOf('robe', { moulded: true }), [pearls] = sewTrims(part, { ourlet: 'perles' }), points = spots(ranked(pearls, part)), steps = points.map((p, i) => gap(p, points[(i + 1) % points.length]));
    expect(pearls.count).toBeGreaterThan(150); steps.forEach((s) => { expect(s).toBeGreaterThan(0.0045); expect(s).toBeLessThan(0.0085); });
    const [scales] = sewTrims(part, { encolure: 'paillettes' }); expect(scales.count % 3).toBe(0); expect(scales.tip).toHaveLength(2 * scales.count); scales.tip.forEach((v) => expect(Math.abs(v)).toBeLessThan(0.41));
  });
  it('chaque élément d’un rang tient droit : trois axes unis et d’équerre', () => {
    const part = partOf('robe', { moulded: true }), m = ranked(sewTrims(part, { ourlet: 'perles' })[0], part);
    for (let i = 0; i < m.length; i += 16 * 11) { const [x, y, z] = [0, 4, 8].map((k) => [...m.subarray(i + k, i + k + 3)]), dot = (a, b) => a.reduce((s, v, k) => s + v * b[k], 0); for (const a of [x, y, z]) expect(Math.hypot(...a)).toBeCloseTo(1, 3); expect(dot(x, y)).toBeCloseTo(0, 4); expect(dot(y, z)).toBeCloseTo(0, 4); expect(dot(x, z)).toBeCloseTo(0, 4); }
  });
  it('une fermeture descend tout droit, devant ou au dos, son curseur en haut', () => {
    const part = partOf('robe', { moulded: true }), sewnAt = (side) => { const [tape, teeth, slider] = sewTrims(part, { fermeture: side }); return { tape, teeth: spots(ranked(teeth, part)), slider: spots(ranked(slider, part))[0] }; };
    for (const [side, way] of [['devant', 1], ['dos', -1]]) {
      const { tape, teeth, slider } = sewnAt(side), [low, high] = span(teeth, 1);
      expect(high - low).toBeGreaterThan(0.2); teeth.forEach(([x, , z]) => { expect(Math.abs(x)).toBeLessThan(0.006); expect(Math.sign(z)).toBe(way); }); expect(high - slider[1]).toBeLessThan(0.025);
      const [left, right] = span(all(laid(tape, part).position), 0); expect(left).toBeLessThan(-0.006); expect(right).toBeGreaterThan(0.006);
    }
  });
  it('sur une chemise, elle remplace la patte de boutonnage', () => {
    const g = garments.chemise, part = partOf('chemise', { row: g.buttons }), teeth = sewTrims(part, { fermeture: 'devant' })[1], points = spots(ranked(teeth, part)), xs = [...g.buttons].map((i) => at(g.position, i)[0]), ys = [...g.buttons].map((i) => at(g.position, i)[1]);
    const middle = xs.reduce((s, v) => s + v, 0) / xs.length; points.forEach(([x]) => expect(Math.abs(x - middle)).toBeLessThan(0.01)); expect(span(points, 1)[0]).toBeLessThan(Math.min(...ys) + 0.01); // elle va jusqu'au dernier bouton
  });
  it('sous un volant d’encolure, la fermeture commence plus bas', () => {
    const part = partOf('robe', { moulded: true }), high = (trims) => span(spots(ranked(sewTrims(part, trims).find((p) => p.name === 'Dents de fermeture'), part)), 1)[1];
    expect(high({ fermeture: 'dos' }) - high({ fermeture: 'dos', encolure: 'volant' })).toBeGreaterThan(0.04);
  });
  it.each([['encolure', 1], ['dos', -1]])('un nœud (%s) se pose sur la pièce, au milieu, sans s’y enfoncer', (id, way) => {
    const part = partOf('robe', { moulded: true }), [bow] = sewTrims(part, { noeud: id }), points = all(laid(bow, part).position), [left, right] = span(points, 0), middle = (left + right) / 2;
    expect(bow.kind).toBe('pose'); expect(Math.abs(middle)).toBeLessThan(0.02); expect(right - left).toBeGreaterThan(0.06); points.forEach(([, , z]) => expect(Math.sign(z)).toBe(way));
    for (let i = 0; i < bow.share.length; i += 8) expect(bow.share.slice(i, i + 8).reduce((s, v) => s + v, 0)).toBeCloseTo(1, 3);
  });

  it('suit le tissu qui bouge', () => {
    const part = partOf('tee'), moved = { ...part, position: part.position.map((v, k) => v + [0.1, -0.2, 0.3][k % 3]) };
    for (const piece of sewTrims(part, { ourlet: 'volant', noeud: 'encolure' })) { const a = all(laid(piece, part).position), b = all(laid(piece, moved).position); a.forEach((p, i) => { if (i % 40 === 0) [0.1, -0.2, 0.3].forEach((d, k) => expect(b[i][k] - p[k]).toBeCloseTo(d, 4)); }); }
  });
  it('un nœud tourne avec le corps', () => {
    const part = partOf('tee'), [bow] = sewTrims(part, { noeud: 'encolure' }), n = bow.shift.length, still = new Float32Array(n), turned = new Float32Array(n), a = new Float32Array(n), b = new Float32Array(n); layBow(bow, part.position, null, still, a); layBow(bow, part.position, [0, 0, -1, 0, 1, 0, 1, 0, 0], turned, b);
    for (let k = 0; k < n; k += 300) { expect(b[k]).toBeCloseTo(a[k + 2], 5); expect(b[k + 2]).toBeCloseTo(-a[k], 5); }
  });
});

describe('sous une autre pièce', () => {
  beforeAll(() => enrollTrims(read('src/assets/passementerie/pieces.bin')));
  const part = partOf('tee'), covered = Float32Array.from({ length: part.position.length / 3 }, (_, i) => (part.position[3 * i] > 0 ? 0.03 : -0.1));

  it('un volant s’aplatit là où il est couvert, et garde son relief ailleurs', () => {
    const [frill] = sewTrims(part, { ourlet: 'volant' }), depth = hiddenOf(frill, covered), flat = pressed(frill, depth); expect(pressed(frill, null)).toBe(frill.off);
    flat.forEach((v, i) => { if (depth[i] > 0) expect(v).toBeCloseTo(0.0012, 5); if (depth[i] < -0.09) expect(v).toBeCloseTo(frill.off[i], 6); });
  });
  it('les perles couvertes disparaissent une à une, le nœud d’un bloc', () => {
    const [pearls] = sewTrims(part, { ourlet: 'perles' }), open = openIn(hiddenOf(pearls, covered)); expect(open.length).toBeGreaterThan(pearls.count * 0.3); expect(open.length).toBeLessThan(pearls.count * 0.7);
    const [bow] = sewTrims(part, { noeud: 'encolure' }); expect(buried(hiddenOf(bow, new Float32Array(covered.length).fill(0.03)))).toBe(true); expect(buried(hiddenOf(bow, new Float32Array(covered.length).fill(-0.1)))).toBe(false);
  });
});

describe('dans un fichier 3D', () => {
  beforeAll(() => enrollTrims(read('src/assets/passementerie/pieces.bin')));
  const g = garments.robe, part = partOf('robe', { moulded: true });

  it('chaque point d’un volant porte les os du tissu qu’il touche, en parts qui font un tout', () => {
    const [frill] = sewTrims(part, { ourlet: 'volant' }), { skinIndex, skinWeight } = bonesOf(frill, g), n = frill.off.length; expect(skinIndex).toHaveLength(4 * n);
    for (let i = 0; i < n; i++) {
      expect(skinWeight[4 * i] + skinWeight[4 * i + 1] + skinWeight[4 * i + 2] + skinWeight[4 * i + 3]).toBe(255);
      if (i % 50) continue;
      const held = new Set([0, 1, 2].flatMap((k) => [0, 1, 2, 3].map((j) => g.skinIndex[4 * frill.at[3 * i + k] + j]))); for (let k = 0; k < 4; k++) if (skinWeight[4 * i + k]) expect(held.has(skinIndex[4 * i + k])).toBe(true);
    }
  });
  it('un nœud tourne d’une pièce, avec son point d’attache', () => { const [bow] = sewTrims(part, { noeud: 'dos' }), { skinIndex, skinWeight } = bonesOf(bow, g); for (let i = 4; i < skinIndex.length; i += 4) { expect(skinIndex[i]).toBe(skinIndex[0]); expect(skinWeight[i]).toBe(skinWeight[0]); } });
  it('réunit les éléments d’un rang en une seule pièce', () => {
    const motif = { position: Float32Array.from([1, 0, 0, 0, 1, 0, 0, 0, 1]), normal: Float32Array.from([1, 0, 0, 0, 1, 0, 0, 0, 1]), index: Uint32Array.from([0, 1, 2]), color: Float32Array.from([1, 0, 0, 0, 1, 0, 0, 0, 1]) }, still = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
    const one = gathered(motif, Float32Array.from([...still, 0, 0, 0, 1, ...still, 5, 6, 7, 1]), 2); expect([...one.position.subarray(9)]).toEqual([6, 6, 7, 5, 7, 7, 5, 6, 8]); expect([...one.index]).toEqual([0, 1, 2, 3, 4, 5]); expect(one.color).toHaveLength(18); expect(one.uv).toBeUndefined();
  });
});
