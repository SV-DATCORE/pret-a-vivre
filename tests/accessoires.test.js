// Pièces montées dans Blender : chaussures, ceinture, cuir, bas et leurs coutures dessinées.
import { describe, expect, it } from 'vitest';
import { createCloth, twillNormals } from '../src/body/bas.js';
import { BELT, beltMaterials, beltPart } from '../src/body/belt.js';
import { DRAFT, SEWING } from '../src/body/coutures.js';
import { grain, grainHeights, normalsOf, placesOf } from '../src/body/cuir.js';
import { BONE_INDEX, BONES } from '../src/body/skeleton.js';
import { FIGURE } from '../src/body/figure.js';
import { bodyWeights, figureWeights } from '../src/body/weights.js';
import { pairOf, shoeMaterials, SHOES, shoesOf } from '../src/body/souliers.js';
import { SHOE_PARTS } from '../src/export/pieces.js';
import { WAIST } from '../src/garment/models.js';
import { all, geo } from './outils.js';

const closed = ({ index, position }) => Math.max(...index) < position.length / 3 && index.length % 3 === 0;

describe('cuir', () => {
  it('relit les places entières en mètres et les normales à une longueur de 1', () => {
    expect([...placesOf({ position: Int16Array.of(100, 0, -100) }, { fine: .01, middle: [1, 2, 3] })]).toEqual([2, 2, 2]);
    expect([...normalsOf({ normal: Int8Array.of(0, 60, 80) })].map((v) => Number(v.toFixed(4)))).toEqual([0, .6, .8]);
  });
  it('dessine un grain qui se raccorde d’une tuile à l’autre', () => {
    const h = grainHeights(), side = Math.sqrt(h.length), step = (a, b) => Math.abs(h[a] - h[b]);
    expect(Math.min(...h)).toBeGreaterThanOrEqual(0); expect(Math.max(...h)).toBeLessThanOrEqual(1);
    const inside = Math.max(...Array.from({ length: side }, (_, y) => step(y * side + 100, y * side + 101))), edge = Math.max(...Array.from({ length: side }, (_, y) => step(y * side, y * side + side - 1)));
    expect(edge).toBeLessThan(inside * 1.6);
    expect(grain()).toBe(grain());
  });
});

describe('chaussures', () => {
  it('va avec chaque bas, et avec une robe', () => { expect(['trousers', 'shorts', null].map(shoesOf)).toEqual(['derby', 'tennis', 'escarpin']); });
  it.each(Object.keys(SHOES))('%s : le pied droit est le reflet du gauche', (kind) => {
    for (const part of Object.keys(SHOE_PARTS)) {
      const pair = pairOf(geo.shoes[kind][part]), points = all(pair.position), half = points.length / 2;
      expect(closed(pair)).toBe(true);
      points.slice(0, half).forEach(([x, y, z], i) => expect(points[half + i]).toEqual([-x, y, z]));
      const bones = (from) => new Set([...pair.skinIndex.subarray(from, from + 2 * points.length)].filter((_, i) => pair.skinWeight[from + i]).map((b) => BONES[b].name.at(-1)));
      expect([...bones(0)]).toEqual(['L']); expect([...bones(2 * points.length)]).toEqual(['R']);
      // Retournée, la surface regarde toujours vers l'extérieur.
      const [a, b, c] = [0, 1, 2].map((k) => points[pair.index[pair.index.length / 2 + k]]), u = b.map((v, k) => v - a[k]), v = c.map((w, k) => w - a[k]), n = pair.normal.subarray(3 * pair.index[pair.index.length / 2]);
      expect((u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2]).toBeGreaterThan(0);
    }
    expect(Math.abs(Math.min(...all(pairOf(geo.shoes[kind].sole).position).map((p) => p[1])))).toBeLessThan(.003);
    expect(Object.keys(shoeMaterials(kind))).toEqual(Object.keys(SHOE_PARTS));
  });
  it('l’escarpin laisse voir un pied qui prolonge la jambe', () => {
    const { foot, upper } = geo.shoes.escarpin, skin = all(geo.body.figure.position), points = all(pairOf(foot).position), left = points.slice(0, points.length / 2);
    const near = (p, cloud) => Math.min(...cloud.map((q) => Math.hypot(...q.map((v, i) => v - p[i]))));
    // À la cheville, il se confond avec la peau ; dans la chaussure, il reste sous le cuir.
    const ankle = skin.filter(([x, y]) => x > 0 && y > .1 && y < .16), top = left.filter(([, y]) => y > .118);
    expect(top.length).toBeGreaterThan(40);
    expect(Math.max(...top.map((p) => near(p, ankle)))).toBeLessThan(.009);
    const wide = (cloud) => Math.max(...cloud.filter(([, y, z]) => y < .03 && z > .08).map(([x]) => x)), long = (cloud) => Math.max(...cloud.map(([, , z]) => z)), leather = all(pairOf(upper).position);
    expect(wide(left)).toBeLessThan(wide(leather)); expect(long(left)).toBeLessThan(long(leather));
    // Il plie avec la jambe en haut, avec la chaussure en bas.
    const bones = (i) => [0, 1, 2, 3].filter((k) => foot.skinWeight[4 * i + k]).map((k) => BONES[foot.skinIndex[4 * i + k]].name);
    expect(new Set(left.flatMap((_, i) => bones(i)))).toEqual(new Set(['shinL', 'footL', 'toeL']));
    // Dans la chaussure, la peau tient au pied : le tibia ne l'entraîne pas à travers le cuir.
    for (const y of [.07, .085, .1]) expect(figureWeights(FIGURE)([.1, y, -.03])).toMatchObject({ shinL: 0, footL: 1 });
    // Où le pied recouvre la jambe, les deux suivent les mêmes os : aucune pose ne fait ressortir la peau.
    const legs = figureWeights(FIGURE), kept = (w) => Object.fromEntries(Object.entries(w).filter(([, v]) => v > 0));
    for (let y = .07; y < .18; y += .01) for (const [x, z] of [[.1, -.05], [.1, .03], [-.13, -.02]]) expect([y, kept(legs([x, y, z]))]).toEqual([y, kept(bodyWeights.bareFoot([x, y, z]))]);
  });
});

describe('ceinture', () => {
  it('fait le tour du pantalon, devant lui, à la bonne hauteur', () => {
    const strap = all(beltPart(geo.belt.cuir).position), pants = all(geo.bottoms.trousers.position).filter(([, y]) => Math.abs(y - WAIST) < .012);
    strap.forEach(([, y]) => expect(Math.abs(y - WAIST)).toBeLessThan(.03));
    const turn = ([x, , z]) => Math.floor((Math.atan2(x, z) / Math.PI + 1) * 16) % 32, far = ([x, , z]) => Math.hypot(x, z);
    for (let k = 0; k < 32; k++) {
      const out = Math.max(...strap.filter((p) => turn(p) === k).map(far)), cloth = Math.max(...pants.filter((p) => turn(p) === k).map(far));
      expect(out - cloth).toBeGreaterThan(.001); expect(out - cloth).toBeLessThan(.02);
    }
  });
  it('ne garde sous une veste que ce que l’ouverture laisse voir', () => {
    for (const part of Object.keys(BELT)) {
      const whole = beltPart(geo.belt[part]), { position, index } = beltPart(geo.belt[part], true);
      expect(index.length % 3).toBe(0); expect(index.length).toBeLessThanOrEqual(whole.index.length);
      for (const i of index) { expect(Math.abs(position[3 * i])).toBeLessThan(.085); expect(position[3 * i + 2]).toBeGreaterThan(0); }
    }
    expect(beltPart(geo.belt.boucle, true).index.length).toBeGreaterThan(0); expect(beltPart(geo.belt.cuir, true).index.length).toBeLessThan(geo.belt.cuir.index.length / 2);
  });
  it('suit le bassin d’un bloc', () => {
    for (const part of Object.keys(BELT)) {
      const { skinIndex, skinWeight, ...piece } = beltPart(geo.belt[part]);
      expect(closed(piece)).toBe(true);
      expect([skinIndex, skinWeight].map((list) => [...new Set(list.filter((_, i) => i % 4 === 0))])).toEqual([[BONE_INDEX.hips], [255]]);
    }
    expect(Object.keys(beltMaterials())).toEqual(Object.keys(BELT));
  });
});

describe('bas', () => {
  it('connaît pour chaque point ses coutures, son ourlet et sa face', () => {
    for (const [name, { position, trace, uv }] of Object.entries(geo.bottoms)) {
      expect([name, trace.length, uv.length / 2]).toEqual([name, position.length, position.length / 3]);
      const low = Math.min(...all(position).map((p) => p[1]));
      all(position).forEach(([, y, z], i) => {
        const [seam, hem, face] = trace.subarray(3 * i, 3 * i + 3);
        expect(seam).toBeGreaterThanOrEqual(0); expect(hem).toBeLessThanOrEqual(.0601);
        if (y > low + .12) expect(hem).toBeCloseTo(.06);
        if (y > .95 && y < 1 && Math.abs(z) > .07) expect(face).toBe(z > 0 ? 0 : 1);
      });
    }
  });
  it('place la poche et la braguette dans les bornes du patron', () => {
    const { uv } = geo.bottoms.trousers, xs = uv.filter((_, i) => i % 2 === 0);
    for (const [x] of [DRAFT.pocket.from, DRAFT.pocket.to, DRAFT.welt.at]) { expect(x).toBeGreaterThan(Math.min(...xs)); expect(x).toBeLessThan(Math.max(...xs)); }
    expect(DRAFT.pocket.from[1]).toBeGreaterThan(DRAFT.pocket.to[1]); expect(DRAFT.fly.turn).toBeGreaterThan(DRAFT.fly.end);
    expect(SEWING).not.toMatch(/undefined|NaN/);
  });
  it('dessine coutures et sergé dans le nuanceur, sans laisser de repère non remplacé', () => {
    const { cloth, trousersOn } = createCloth({ uTuck: { value: 0 }, uReveal: { value: 0 } });
    const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>' };
    cloth.onBeforeCompile(shader);
    expect(shader.uniforms.uTrousers).toBe(trousersOn);
    expect(shader.vertexShader).toContain('vTrace = trace');
    expect(shader.fragmentShader).toContain('sewingLines(');
    expect(shader.fragmentShader).not.toMatch(/#include <(color_fragment|normal_fragment_maps|roughnessmap_fragment)>/);
    expect(twillNormals().repeat.x).toBeGreaterThan(50);
  });
  it('s’arrête sur le haut de la chaussure', () => {
    const low = Math.min(...all(geo.bottoms.trousers.position).map((p) => p[1]));
    expect(low).toBeGreaterThan(.06); expect(low).toBeLessThan(Math.max(...all(pairOf(geo.shoes.derby.upper).position).map((p) => p[1])));
  });
});
