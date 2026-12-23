// Glisser la griffe : elle garde la même distance au doigt, même quand il touche une autre pièce de tissu.
import { Matrix4, Mesh, OrthographicCamera, PlaneGeometry } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { layoutOf } from '../src/garment/models.js';
import { resolvePlacements } from '../src/garment/design.js';
import { createPicker } from '../src/studio/pick.js';
import { CHEMISE } from './tenues.js';

const SIZE = { w: 400, h: 400 }, SCALE = 0.02; // un mètre du décor vaut 200 pixels, et 0,02 de la feuille de patron
const design = { ...CHEMISE, type: 'robe', port: 'libre' }, [start] = resolvePlacements(design);
// Un pan de tissu plat, dont les points du patron partent de `origin`.
function cloth(origin, y) {
  const mesh = new Mesh(new PlaneGeometry(2, 0.4)), { position, uv } = mesh.geometry.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, origin[0] + position.getX(i) * SCALE, origin[1] + position.getY(i) * SCALE);
  mesh.position.y = y; mesh.updateMatrixWorld(true);
  return mesh;
}
function setup() {
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 10); camera.position.z = 5; camera.updateMatrixWorld(true);
  const bodice = cloth(start.at, 0), skirt = cloth([0.5, 0.2], -0.4), dispatch = vi.fn();
  const garment = { cut: [bodice, skirt], mesh: bodice, layout: layoutOf('robe'), find: () => true, stretched: (spot) => spot, locate: ([u, v]) => new Matrix4().setPosition((u - start.at[0]) / SCALE, (v - start.at[1]) / SCALE, 0) };
  const store = { get: () => ({ design, placements: {}, logoId: 'coeur' }), dispatch };
  const picker = createPicker({ rig: { camera }, wardrobe: { dressed: true, garment }, rack: { hit: [] }, store, pins: { heads: () => [] }, size: () => SIZE });
  return { picker, dispatch, moved: () => { const { at } = dispatch.mock.calls.at(-1)[2]; return [(at[0] - start.at[0]) / SCALE * 200, -(at[1] - start.at[1]) / SCALE * 200]; } };
}

describe('glisser la griffe', () => {
  it('la prend là où le doigt la touche, en pixels d’écran', () => {
    const { picker } = setup(), held = picker.logo(200, 200);
    expect(held.id).toBe('coeur'); expect(held.grip[0]).toBeCloseTo(0, 3); expect(held.grip[1]).toBeCloseTo(0, 3);
  });
  it('la fait suivre sans saut quand le doigt est posé sur la jupe', () => {
    const { picker, moved } = setup(), grip = [-30, 60]; // 60 px sous la griffe : la jupe
    picker.drag({ id: 'coeur', grip }, 200 - 30 - 18, 200 + 60 + 12);
    expect(moved()[0]).toBeCloseTo(-18, 2); expect(moved()[1]).toBeCloseTo(12, 2);
  });
  it('la laisse en place quand elle sortirait du tissu', () => {
    const { picker, dispatch } = setup();
    picker.drag({ id: 'coeur', grip: [0, 0] }, 200, 20);
    expect(dispatch).not.toHaveBeenCalled();
  });
});
