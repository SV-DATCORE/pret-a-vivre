// La tenue figée pour le rendu réaliste : passage à la pose et réduction des armures de tissu.
import { Matrix4 } from 'three';
import { describe, expect, it } from 'vitest';
import { beltPart } from '../src/body/belt.js';
import { toGeometry } from '../src/body/mannequin.js';
import { pairOf } from '../src/body/souliers.js';
import { BONES } from '../src/body/skeleton.js';
import { bareUnder, coverOf } from '../src/garment/cover.js';
import { resolveDesign } from '../src/garment/design.js';
import { weaveNormals, weaveTexture } from '../src/garment/fabric.js';
import { inPose, shrunk } from '../src/garment/fige.js';
import { dressBody } from '../src/export/pieces.js';
import { bottomsOf } from '../src/garment/models.js';
import { CHEMISE } from './tenues.js';
import { all, geo } from './outils.js';

const still = BONES.map(() => new Matrix4());

describe('pièces amenées à la pose', () => {
  it('laisse une pièce en place quand aucun os ne bouge', () => {
    const part = beltPart(geo.belt.cuir), posed = inPose(part, still);
    part.position.forEach((v, i) => expect(Math.abs(posed.position[i] - v)).toBeLessThan(1e-5));
    expect(posed.index).toBe(part.index);
  });
  it('suit les os, normales comprises, sans toucher à la pièce de départ', () => {
    const part = beltPart(geo.belt.cuir), before = part.position.slice(), turn = new Matrix4().makeRotationY(Math.PI / 2).setPosition(1, 0, 0);
    const posed = inPose(part, still.map(() => turn)), [x, y, z] = part.position, [nx, ny, nz] = part.normal;
    [z + 1, y, -x].forEach((v, k) => expect(posed.position[k]).toBeCloseTo(v, 4));
    [nz, ny, -nx].forEach((v, k) => expect(posed.normal[k]).toBeCloseTo(v, 2));
    expect(part.position).toEqual(before);
  });
  it('calcule les normales d’une pièce qui n’en a pas', () => {
    const flat = { position: Float32Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0), index: Uint32Array.of(0, 1, 2), skinIndex: new Uint8Array(12), skinWeight: Uint8Array.from({ length: 12 }, (_, i) => (i % 4 ? 0 : 255)) };
    expect([...inPose(flat, still).normal]).toEqual([0, 0, 1, 0, 0, 1, 0, 0, 1]);
  });
});

it('tire une carte de normales de l’armure sans toucher à l’original', () => {
  const original = weaveTexture('serge'), before = original.image.data.slice(), normals = weaveNormals('serge');
  expect(original.image.data).toEqual(before);
  expect(normals.image.data).not.toEqual(before);
  expect(normals.image.data[3]).toBe(255);
});

it('réduit une armure en gardant son relief moyen', () => {
  const tile = { width: 8, data: Uint8Array.from({ length: 8 * 8 * 4 }, (_, i) => (i % 4 === 0 ? 255 : 0)) }, small = shrunk(tile, 2);
  expect(small).toHaveLength(8);
  small.forEach((v, i) => expect(v).toBeCloseTo(i % 2 ? -1 : 1, 5));
});

describe('mannequin habillé des fichiers et du rendu', () => {
  const worn = (patch) => {
    const design = resolveDesign({ ...CHEMISE, ...patch }), pieces = {};
    dressBody(geo, bottomsOf(design), design, { name: 'Mannequin' }, (name, part) => { pieces[name] = part; });
    return { design, pieces };
  };
  it('dans un fichier 3D, la jambe s’arrête un peu sous l’ourlet et s’amincit dessous', () => {
    const design = resolveDesign({ ...CHEMISE, type: 'robe', port: 'libre' }), take = (options) => { let body; dressBody(geo, bottomsOf(design), design, { name: 'Mannequin' }, (name, part) => { if (name === 'Mannequin') body = part; }, options); return body; };
    const hem = coverOf(design).hem[0], legs = (part) => all(part.position).filter(([x, y]) => Math.abs(x) < 0.2 && y < 0.95 && y > hem + 0.03), stiff = take({ stiff: true }), soft = take();
    expect(stiff.index.length).toBeLessThan(soft.index.length); const used = [...new Set(stiff.index)].map((i) => stiff.position[3 * i + 1]).filter((y) => y < 0.95); expect(Math.max(...used)).toBeLessThan(hem + 0.09);
    expect(legs(stiff).length).toBeLessThanOrEqual(legs(soft).length);
    // Au-dessus de l'ourlet la peau est en retrait ; à la cheville elle n'a pas bougé.
    const wide = (part, y) => Math.max(...all(part.position).filter((p) => Math.abs(p[1] - y) < 0.008 && p[0] > 0).map((p) => p[2])); expect(wide(soft, hem + 0.045) - wide(stiff, hem + 0.045)).toBeGreaterThan(0.008); expect(wide(stiff, 0.2)).toBeCloseTo(wide(soft, 0.2), 5);
  });
  it('garde la couleur portée par chaque point : un bouton de corne reste brun', () => {
    const part = { position: new Float32Array(9), normal: new Float32Array(9), color: Float32Array.from([0.2, 0.1, 0, 0.2, 0.1, 0, 0.2, 0.1, 0]), skinIndex: new Uint8Array(12), skinWeight: new Uint8Array(12), index: Uint32Array.from([0, 1, 2]) };
    expect([...toGeometry(part).attributes.color.array]).toEqual([...part.color]); expect(toGeometry({ ...part, color: undefined }).attributes.color).toBeUndefined();
  });
  it('réunit les bonnes pièces pour chaque tenue', () => {
    const shoes = ['Chaussures', 'Garnitures', 'Semelles'], names = (patch) => Object.keys(worn(patch).pieces).sort();
    expect(names({ type: 'robe', port: 'libre' })).toEqual(['Mannequin', 'Mains', 'Pieds', ...shoes].sort());
    expect(names({ type: 'maillot', port: 'libre', bottom: 'shorts' })).toEqual(expect.arrayContaining(['Mannequin', 'Mains', 'Short', 'Chaussettes', ...shoes]));
    expect(names({ type: 'chemise', port: 'rentre' })).toEqual(expect.arrayContaining(['Mannequin', 'Mains', 'Pantalon', ...shoes]));
    expect(names({ type: 'chemise', port: 'rentre' }).length).toBe(names({ type: 'chemise', port: 'libre' }).length + Object.keys(geo.belt).length);
  });
  it('retire la peau que le vêtement cache', () => {
    for (const patch of [{ type: 'robe', port: 'libre' }, { type: 'chemise', port: 'rentre' }]) {
      const { design, pieces } = worn(patch), bare = bareUnder(coverOf(design)), points = all(pieces.Mannequin.position), { index } = pieces.Mannequin;
      expect(index.length).toBeLessThan(geo.body.figure.index.length);
      for (let t = 0; t < index.length; t += 3) expect([0, 1, 2].some((k) => bare(points[index[t + k]]))).toBe(true);
    }
  });
  it('garde les deux chaussures entières', () => { expect(worn({ type: 'robe', port: 'libre' }).pieces.Chaussures.index).toHaveLength(pairOf(geo.shoes.escarpin.upper).index.length); });
});
