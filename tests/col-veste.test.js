// Le revers d'une veste tombe avec le devant qui le porte.
import { BufferAttribute, BufferGeometry, MeshBasicMaterial, SkinnedMesh } from 'three';
import { describe, expect, it } from 'vitest';
import { createSilhouette, PLAIN } from '../src/body/silhouettes.js';
import { createLapel, follow, heldBy, lapelOn, lifted } from '../src/garment/col-veste.js';
import { all, geo, read } from './outils.js';

const row = (count, gap, y = 0) => Float32Array.from({ length: 3 * count }, (_, i) => (i % 3 === 0 ? (i / 3) * gap : i % 3 === 1 ? y : 0));

describe('revers', () => {
  it('chaque point est porté par ses plus proches voisins, dont les parts font un tout', () => {
    const { at, share } = heldBy(row(5, 0.015, 0.003), row(9, 0.02));
    expect([...at.subarray(0, 4)].sort()).toEqual([0, 1, 2, 3]);
    for (let i = 0; i < 5; i++) expect(share.subarray(4 * i, 4 * i + 4).reduce((s, v) => s + v, 0)).toBeCloseTo(1, 6);
    expect(share[0]).toBeGreaterThan(0.6);
  });
  it('suit un tissu qui descend d’un bloc, exactement', () => {
    const held = heldBy(row(5, 0.015, 0.003), row(9, 0.02)), out = follow(held, (p) => (p % 3 === 1 ? -0.01 : 0));
    all(out).forEach(([x, y, z]) => { expect(y).toBeCloseTo(-0.01, 7); expect(Math.hypot(x, z)).toBe(0); });
  });
  it('se décolle de deux millimètres le long de ses normales', () => {
    expect([...lifted(Float32Array.of(1, 2, 3), [0, 0, 1])].map((v) => +v.toFixed(4))).toEqual([1, 2, 3.002]);
  });
  it('à l’écran, l’écart de la scène est ramené dans le repère du mannequin tourné', () => {
    const position = row(5, 0.015, 0.003), cloth = row(9, 0.02), collar = new SkinnedMesh(new BufferGeometry().setAttribute('position', new BufferAttribute(position, 3)), new MeshBasicMaterial()), lapel = createLapel(collar);
    const goal = cloth.slice(), pos = cloth.map((v, k) => v + (k % 3 === 0 ? 0.01 : 0));
    lapel.fall({ pos, goal }); expect(lapel.world.every((v) => v === 0)).toBe(true); // rien ne le porte encore
    lapel.hold(cloth); collar.rotation.y = Math.PI / 2; collar.updateMatrixWorld(true); lapel.fall({ pos, goal });
    expect(lapel.world[0]).toBeCloseTo(0.01, 6);
    const [x, , z] = collar.geometry.attributes.fall.array; expect(x).toBeCloseTo(0, 6); expect(Math.abs(z)).toBeCloseTo(0.01, 6);
  });
  it('sur un torse large, le revers garde sa place sur la veste', () => {
    const jacket = read('src/assets/vestiaire/blazer.bin'), { collar, position } = jacket, shape = createSilhouette('costaud', geo, read('src/assets/silhouettes/costaud.bin'));
    expect(lapelOn(collar, jacket, PLAIN)).toBe(collar);
    const worn = lapelOn(collar, jacket, shape), moved = shape.clothe(jacket), { at } = heldBy(collar.position, position);
    const gap = (P, C) => Array.from({ length: P.length / 3 }, (_, i) => Math.hypot(...[0, 1, 2].map((k) => P[3 * i + k] - C[3 * at[4 * i] + k]))), before = gap(collar.position, position), after = gap(worn.position, moved);
    expect(Math.max(...after.map((v, i) => Math.abs(v - before[i])))).toBeLessThan(0.006);
    expect(lapelOn(collar, jacket, shape).position).toBe(worn.position); // gardé : on ne le refait pas à chaque couleur
  });
  it('sur le blazer, porteurs et revers se touchent', () => {
    const { position, collar } = read('src/assets/vestiaire/blazer.bin'), { at } = heldBy(collar.position, position), P = all(collar.position), C = all(position);
    const far = P.map((p, i) => Math.hypot(...p.map((v, k) => v - C[at[4 * i]][k])));
    expect(Math.max(...far)).toBeLessThan(0.06);
  });
});
