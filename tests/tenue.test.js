// La tenue : emplacements des logos, état de l'application, tissu et vêtement exporté.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { EXAMPLES } from '../src/config.js';
import { MeshPhysicalMaterial } from 'three';
import { applyWeave, cutPosition, fitPattern, WEAVES, weaveOf } from '../src/garment/tailoring.js';
import { weaveTexture } from '../src/garment/fabric.js';
import { MODELS, WAIST, bottomsOf, buttonColor, hemOf } from '../src/garment/models.js';
import { createBelt } from '../src/body/belt.js';
import { ARM_DIR, restPos } from '../src/body/skeleton.js';
import { tailorBottom } from '../src/body/mannequin.js';
import { contrast } from '../src/core/color.js';
import { parseGeometry } from '../src/core/geometry.js';
import { ATLAS, collarUV, REGION, sleeveUV, torsoUV, uvFor } from '../src/garment/atlas.js';
import { buildConstraints, createCloth } from '../src/garment/cloth.js';
import { fitWidth, fromLocal, MAX_LOGOS, offered, pieceAt, regionAt, resolveDesign, resolvePlacements, toLocal, wrapAngle, ZONES } from '../src/garment/design.js';
import { decalPatch, followBelow, garmentSurface, keepTriangles, simNormals } from '../src/export/surface.js';
import { actions, createStore, INITIAL } from '../src/state.js';
import { snapAngle, stretchTo } from '../src/studio/pick.js';

const file = readFileSync(new URL('../src/assets/geometrie.bin', import.meta.url));
const geo = parseGeometry(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
const chemise = INITIAL.design, maillot = EXAMPLES.find((e) => e.id === 'cometes').design;

describe('porté et proportions', () => {
  it.each([
    ['chemise', .578, 7, 5], ['tee', .234, 0, 0], ['polo', .229, 2, 2],
    ['maillot', .234, 0, 0], ['tunique', .428, 7, 5],
  ])('%s conserve les manches et bloque le pan sous la ceinture', (type, sleeve, all, visible) => {
    const source = geo.garments[type], p = source.position, [x,y] = restPos('armL');
    const design = { type, port: 'rentre', bottom: 'shorts', corps: '#ffffff' };
    const loose = { ...design, port: 'libre' };
    expect(fitPattern(source, loose).position).toBe(p);
    expect(source.buttons.length / 3).toBe(all);
    expect(bottomsOf(design)).toBe('trousers');
    expect(bottomsOf(loose)).toBe('shorts');
    expect(hemOf(loose)[0]).toBeLessThan(WAIST);
    expect(hemOf(design)[0]).toBeGreaterThan(WAIST + .075);
    expect(offered('col', type)).toBe(Boolean(MODELS[type].collar));
    expect(buttonColor(design)).toBe(type === 'polo' ? design.corps : '#caa66b');
    let length = 0;
    source.simIndex.forEach((i, k) => {
      if (source.uv[2*k+1] < .44) length = Math.max(length, (Math.abs(p[3*i])-x)*ARM_DIR[0] + (p[3*i+1]-y)*ARM_DIR[1]);
    });
    expect(length).toBeCloseTo(sleeve, 2);
    for (const coupe of ['ample', 'droite', 'cintree']) {
      const fitted = fitPattern(source, { ...design, coupe });
      expect(fitted.buttons.length / 3).toBe(visible);
      const tail = fitted.slack.filter((_, i) => p[3*i+1] < WAIST && Math.abs(p[3*i]) < .25);
      expect(tail.length).toBeGreaterThan(100);
      expect(Math.max(...tail)).toBe(0);
      expect(fitted.position.every(Number.isFinite)).toBe(true);
      expect(fitted.position).not.toBe(p);
    }
  });
  it('remonte un logo bas sans perdre la position choisie pour le porté sorti', () => {
    const at = torsoUV(REGION.front, 0, .91), saved = { coeur: { at, angle: 45 } };
    expect(resolvePlacements({ ...chemise, port: 'rentre' }, saved)[0].at[1]).toBeGreaterThan(at[1]);
    expect(resolvePlacements({ ...chemise, port: 'libre' }, saved)[0].at).toEqual(at);
  });
  it('réserve la ceinture au pantalon porté avec un haut rentré', () => {
    const belt = createBelt();
    expect(bottomsOf(maillot)).toBe('shorts');
    expect(bottomsOf({type:'tee'})).toBe('trousers');
    belt.update(resolveDesign(chemise));
    expect(belt.root.visible).toBe(true);
    belt.update(resolveDesign(maillot));
    expect(belt.root.visible).toBe(false);
    const strap = belt.root.getObjectByName('Laniere');
    expect(strap.geometry.attributes.uv).toBeDefined();
    expect(strap.material.map.image.width).toBe(256);
    expect(strap.material.normalMap.image.width).toBe(256);
  });

  it('entre la chemise dans le pantalon avec un devant calme et des plis sur les flancs', () => {
    const source = geo.garments.chemise;
    for (const coupe of ['cintree', 'droite', 'ample']) {
      const fitted = fitPattern(source, { type: 'chemise', port: 'rentre', coupe, corps: '#ffffff' });
      expect(fitted.fold).toHaveLength(source.position.length / 3);
      expect(fitted.fold.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)).toBe(true);
      let maxRimR = 0, frontSum = 0, frontN = 0, flankSum = 0, flankN = 0;
      for (let i = 0; i < fitted.position.length; i += 3) {
        const sx = source.position[i], sy = source.position[i + 1];
        if (Math.abs(sx) > .25) continue;
        const x = fitted.position[i], y = fitted.position[i + 1], z = fitted.position[i + 2];
        if (sy >= WAIST + .011 && sy <= WAIST + .019) {
          const r = (Math.abs(x / .174) ** 2.3 + Math.abs((z + .008) / .109) ** 2.3) ** (1 / 2.3);
          maxRimR = Math.max(maxRimR, r);
        }
        if (sy >= WAIST + .04 && sy <= WAIST + .10) {
          const f = fitted.fold[i / 3];
          if (Math.abs(x) < .03 && z > .05) { frontSum += f; frontN++; }
          if (Math.abs(x) > .12) { flankSum += f; flankN++; }
        }
      }
      expect(maxRimR).toBeGreaterThan(.85);
      expect(maxRimR).toBeLessThan(1.0);
      expect(flankSum / flankN).toBeGreaterThan(frontSum / frontN);
    }
  });
});

describe('coupe et textile', () => {
  it('modifie la taille symétriquement sans déplacer le col ni les poignets', () => {
    const p = new Float32Array([.18,1.112,.12, -.18,1.112,.12, .07,1.42,.02, .45,1.12,.01]);
    const original = p.slice(), ample = cutPosition(p, 'ample'), slim = cutPosition(p, 'cintree');
    expect(cutPosition(p, 'droite')).toEqual(original);
    expect(slim[0]).toBeLessThan(original[0]);
    expect(ample[0]).toBeGreaterThan(original[0]);
    for (const result of [slim, ample]) {
      expect(result[0]).toBe(-result[3]);
      expect(result.slice(6)).toEqual(original.slice(6));
    }
    expect(p).toEqual(original);
  });

  it('sépare les jambes du short jusqu’à l’entrejambe', () => {
    const { position, index } = geo.bottoms.shorts;
    let bridges = 0;
    for (let i = 0; i < index.length; i += 3) {
      const tri = [index[i],index[i+1],index[i+2]];
      if (tri.some((v) => position[3*v+1] > .68)) continue;
      if (tri.some((v) => position[3*v] > 0) && tri.some((v) => position[3*v] < 0)) bridges++;
    }
    expect(bridges).toBe(0);
    expect(tailorBottom(geo.bottoms.shorts, 'shorts')).toBe(geo.bottoms.shorts);
    const pants = tailorBottom(geo.bottoms.trousers, 'trousers');
    expect(pants.position.some((v, i) => v !== geo.bottoms.trousers.position[i])).toBe(true);
    expect(pants.position.every(Number.isFinite)).toBe(true);
  });

  it.each([chemise,maillot])('applique les trois rendus au col et au corps du $type', (design) => {
    const material = new MeshPhysicalMaterial(), collarMaterial = new MeshPhysicalMaterial();
    const uniforms = { uDetailAmp: {}, uDetailScale: {}, uDetail: {}, uWeaveGrain: {}, uRoughVar: {}, uFoldAmp: {} };
    for (const [tissu, sample] of Object.entries(WEAVES[design.type])) {
      applyWeave({ material, collarMaterial, uniforms, detailFor: weaveTexture }, resolveDesign({ ...design, tissu }));
      expect(material.roughness).toBe(sample.rough);
      expect(material.specularIntensity).toBe(sample.spec);
      expect(material.specularIntensity).toBeLessThan(0.5);
      expect(collarMaterial.sheen).toBe(sample.sheen);
      expect(collarMaterial.sheenRoughness).toBe(sample.sheenRough);
      expect(uniforms.uDetailAmp.value).toBe(sample.bump);
      expect(uniforms.uDetailScale.value).toBe(sample.scale);
      expect(uniforms.uWeaveGrain.value).toBe(sample.grain);
      expect(uniforms.uRoughVar.value).toBe(sample.roughVar);
      expect(uniforms.uFoldAmp.value).toBe(sample.foldAmp);
      expect(uniforms.uDetail.value.image.width).toBe(256);
    }
    expect(weaveOf({ type: design.type })).toBe(WEAVES[design.type].uni);
  });

  it('génère une texture d’armure distincte et en cache pour chaque tissage', () => {
    const names = ['popeline', 'lin', 'satin', 'jersey', 'pique', 'mesh', 'serge'];
    const textures = names.map((name) => weaveTexture(name));
    textures.forEach((tex, i) => {
      expect(tex).toBe(weaveTexture(names[i]));
      expect(tex.image.width).toBe(256);
      expect(tex.image.height).toBe(256);
      expect(tex.image.data.length).toBe(256 * 256 * 4);
    });
    expect(textures[0].image.data).not.toEqual(textures[1].image.data);
    expect(textures[2].image.data).not.toEqual(textures[5].image.data);
  });
});

describe('patron', () => {
  it('range chaque emplacement sur sa pièce', () => {
    const where = Object.fromEntries(Object.entries(ZONES).map(([id, z]) => [id, regionAt(z.at)]));
    expect(where).toEqual({ coeur: REGION.front, torse: REGION.front, dos: REGION.back, manche: REGION.sleeveL, manche2: REGION.sleeveR, col: REGION.collar, col2: REGION.collar });
  });
  it('place le cœur à gauche de la personne et le col des deux côtés', () => {
    expect(ZONES.coeur.at[0]).toBeGreaterThan(ZONES.torse.at[0]);
    expect((ZONES.col.at[0] + ZONES.col2.at[0]) / 2).toBeCloseTo(0.5);
    expect(collarUV(0, 0)[1]).toBeGreaterThan(1);
  });
  it('garde l’échelle réelle du corps', () => {
    expect((torsoUV(0, 0.1, 1)[0] - torsoUV(0, 0, 1)[0]) * ATLAS).toBeCloseTo(0.1);
    expect(uvFor(REGION.front, [0.05, 1.2, 0.1])).toEqual(torsoUV(REGION.front, 0.05, 1.2));
    expect(regionAt(uvFor(REGION.sleeveL, [0.3, 1.27, 0.02]))).toBe(REGION.sleeveL);
    expect(regionAt(uvFor(REGION.sleeveR, [-0.3, 1.27, 0.02]))).toBe(REGION.sleeveR);
  });
});

describe('logos posés', () => {
  it('va du tissu au logo et retour, même incliné', () => {
    const spot = { at: ZONES.dos.at, width: 0.2, angle: 33 };
    for (const q of [[0, 0], [0.5, -0.5], [-0.3, 0.2]]) toLocal(fromLocal(q, spot), spot).forEach((v, i) => expect(v).toBeCloseTo(q[i]));
  });
  it('borne la taille selon la pièce de tissu', () => {
    expect(fitWidth(ZONES.torse.at, 9)).toBe(0.36);
    expect(fitWidth(ZONES.manche.at, 9)).toBe(0.14);
    expect(fitWidth(ZONES.col.at, 9)).toBe(0.06);
    expect(fitWidth(ZONES.col.at, 0)).toBe(0.015);
    expect(pieceAt(ZONES.col.at).label).toBe('Col');
  });
  it('ramène les angles et les aimante', () => {
    expect(wrapAngle(190)).toBe(-170); expect(wrapAngle(-540)).toBe(-180); expect(wrapAngle(12)).toBe(12);
    expect(snapAngle(3)).toBe(0); expect(snapAngle(48)).toBe(45); expect(snapAngle(20)).toBe(20);
  });
  it('suit l’épingle tirée : taille et angle', () => {
    const corner = [0.5, 0.5];
    expect(stretchTo([0.05, 0.05], corner)).toEqual({ width: expect.closeTo(0.1), angle: 0 });
    expect(stretchTo([0.1, 0.1], corner).width).toBeCloseTo(0.2);
    expect(Math.abs(stretchTo([0.05, -0.05], corner).angle)).toBe(90);
  });
  it('propose le col à la chemise seulement', () => {
    expect(offered('col', 'chemise')).toBe(true); expect(offered('col', 'maillot')).toBe(false);
    expect(offered('coeur', 'maillot')).toBe(true); expect(offered('poche', 'chemise')).toBe(false);
    const zones = ['coeur', 'col', 'inconnu'];
    expect(resolvePlacements({ ...chemise, zones }).map((p) => p.id)).toEqual(['coeur', 'col']);
    expect(resolvePlacements({ ...maillot, zones }).map((p) => p.id)).toEqual(['coeur']);
  });
  it('laisse la place au nom et au numéro dans le dos', () => {
    const [withName] = resolvePlacements({ ...maillot, zones: ['dos'] }), [plain] = resolvePlacements({ ...maillot, nom: '', numero: '', zones: ['dos'] });
    expect(withName.width).toBeLessThan(plain.width);
    expect(withName.at[1]).toBeGreaterThan(plain.at[1]);
  });
  it('choisit un flocage lisible', () => {
    for (const { design } of EXAMPLES) { const d = resolveDesign(design); expect(contrast(d.encre, d.corps)).toBeGreaterThan(2.4); expect(d.corps).toMatch(/^#/); }
  });
});

describe('état', () => {
  it('ne modifie jamais l’objet précédent', () => {
    const frozen = (o) => { Object.values(o).forEach((v) => v && typeof v === 'object' && frozen(v)); return Object.freeze(o); }, s = frozen(structuredClone(INITIAL));
    const a = actions.addLogo(s, [0.3, 0.7]), b = frozen(actions.adjustLogo(a, a.logoId, { width: 0.2, angle: 400 }));
    expect(b.placements[a.logoId]).toEqual({ at: [0.3, 0.7], width: 0.2, angle: 40 });
    expect(actions.removeLogo(b, a.logoId)).toMatchObject({ placements: {}, logoId: 'coeur' });
    expect(s.design.zones).toEqual(['coeur']);
  });
  it('pose, sélectionne et retire un emplacement', () => {
    const on = actions.toggleZone(INITIAL, 'col');
    expect(on).toMatchObject({ logoId: 'col', design: { zones: ['coeur', 'col'] } });
    expect(actions.toggleZone(on, 'col').design.zones).toEqual(['coeur']);
    expect(actions.toggleZone(INITIAL, 'poche')).toBe(INITIAL);
    expect(actions.selectLogo(on, 'coeur').logoId).toBe('coeur');
    expect(actions.selectLogo(on, 'absent')).toBe(on);
    expect(actions.removeLogo(actions.removeLogo(on, 'col'), 'coeur').logoId).toBe(null);
    expect(actions.adjustLogo(INITIAL, 'absent', {})).toBe(INITIAL);
  });
  it('s’arrête au nombre maximal de logos', () => {
    const full = Array.from({ length: 12 }).reduce((s) => actions.addLogo(s, [0.2, 0.8]), INITIAL);
    expect(full.design.zones).toHaveLength(MAX_LOGOS);
    expect(new Set(full.design.zones).size).toBe(MAX_LOGOS);
    expect(actions.toggleZone(full, 'dos')).toBe(full);
  });
  it('fait suivre les manches et refuse un fil inconnu', () => {
    expect(actions.setColor(INITIAL, 'corps', 'sapin').design).toMatchObject({ corps: 'sapin', manches: 'sapin' });
    const split = actions.setColor(INITIAL, 'manches', 'prune');
    expect(actions.setColor(split, 'corps', 'sapin').design.manches).toBe('prune');
    expect(actions.setColor(INITIAL, 'corps', 'fluo')).toBe(INITIAL);
    expect(actions.setColor(INITIAL, 'poche', 'sapin')).toBe(INITIAL);
  });
  it('nettoie le nom et le numéro', () => {
    expect(actions.setLettering(INITIAL, { nom: 'l’été <b>1</b> trop long pour un dos' }).design.nom).toMatch(/^[\p{Lu}\p{N} .'-]{1,14}$/u);
    expect(actions.setLettering(INITIAL, { numero: 'a1b234' }).design.numero).toBe('12');
    expect(actions.setLettering(INITIAL, {}).design).toEqual(INITIAL.design);
  });
  it('charge un exemple et prévient les abonnés', () => {
    const store = createStore(), seen = vi.fn(), off = store.subscribe(seen);
    store.dispatch('applyExample', 'mirabelle');
    expect(store.get()).toMatchObject({ placements: {}, logoId: null, design: { zones: ['col', 'col2', 'dos'] } });
    store.dispatch('applyExample', 'absent');
    store.dispatch('setDesign', { motif: 'bandes' });
    expect(seen).toHaveBeenCalledTimes(2);
    off(); store.dispatch('set', { step: 'tenue' });
    expect(seen).toHaveBeenCalledTimes(2);
    expect(store.get().step).toBe('tenue');
  });
  it('quitte l’onglet Flocage en passant sur un haut autre que le maillot', () => {
    const store = createStore();
    store.dispatch('setDesign', { type: 'maillot' });
    store.dispatch('set', { tab: 'flocage' });
    expect(store.get().tab).toBe('flocage');
    store.dispatch('applyExample', 'mirabelle');
    expect(store.get().tab).toBe('logo');
    store.dispatch('setDesign', { type: 'maillot' });
    store.dispatch('set', { tab: 'flocage' });
    store.dispatch('setDesign', { type: 'polo' });
    expect(store.get().tab).toBe('logo');
  });
});

describe('tissu', () => {
  const N = 6, position = Float32Array.from({ length: N * N * 3 }, (_, i) => { const v = Math.floor(i / 3); return [(v % N) * 0.02, 1, Math.floor(v / N) * 0.02][i % 3]; }), tris = [];
  for (let y = 0; y < N - 1; y++) for (let x = 0; x < N - 1; x++) { const a = y * N + x; tris.push(a, a + N, a + 1, a + 1, a + N, a + N + 1); }
  const make = (slack = 0.2) => { const c = createCloth({ position, tris, slack: new Float32Array(N * N).fill(slack), groups: new Uint8Array(N * N) }); c.goal.set(position); c.reset(); return c; };
  it('relie chaque arête une seule fois', () => {
    const { edges, bends, edgeLen } = buildConstraints(position, tris);
    expect(edges.length / 2).toBe(2 * N * (N - 1) + (N - 1) ** 2);
    expect(bends.length / 2).toBe(edges.length / 2 - 4 * (N - 1));
    expect(Math.min(...edgeLen)).toBeGreaterThan(0.019);
  });
  it('tombe sans dépasser sa laisse ni entrer dans le corps', () => {
    const cloth = make(0.05), ball = { group: 0, ax: 0.05, ay: 0.96, az: 0.05, bx: 0, by: 0.001, bz: 0, ll: 1e-6, ra: 0.03, rb: 0.03 };
    for (let i = 0; i < 120; i++) cloth.step(1 / 60, [ball, { ...ball, group: 1, ra: 9, rb: 9 }]);
    for (let i = 0; i < cloth.count; i++) {
      const p = [...cloth.pos.subarray(3 * i, 3 * i + 3)], home = position.subarray(3 * i, 3 * i + 3);
      expect(Math.hypot(...p.map((v, k) => v - home[k]))).toBeLessThanOrEqual(0.0501);
      expect(Math.hypot(p[0] - 0.05, p[1] - 0.96, p[2] - 0.05)).toBeGreaterThan(0.028);
      expect(Math.hypot(...cloth.normal.subarray(3 * i, 3 * i + 3))).toBeCloseTo(1, 4);
    }
  });
  it('se replace d’un coup', () => {
    const cloth = make();
    cloth.step(0.1, []); cloth.reset();
    expect([...cloth.pos]).toEqual([...position]);
  });
  it('bloque les points ancrés, adapte la physique et mesure la flexion des plis', () => {
    const slack = new Float32Array(N * N).fill(0.18);
    for (let x = 0; x < N; x++) { slack[x] = 0; slack[(N - 1) * N + x] = 0; }
    const cloth = createCloth({ position, tris, slack, groups: new Uint8Array(N * N) });
    cloth.goal.set(position);
    for (let x = 0; x < N; x++) cloth.goal[3 * ((N - 1) * N + x) + 2] *= 0.82;
    cloth.reset();
    cloth.setParams({ gravity: 1.4, bend: 0.06, follow: 0.005 });
    for (let i = 0; i < 40; i++) cloth.step(1 / 60, []);
    for (let x = 0; x < N; x++) {
      expect(cloth.pos[3 * x]).toBe(position[3 * x]);
      expect(cloth.pos[3 * x + 1]).toBe(position[3 * x + 1]);
      expect(cloth.pos[3 * x + 2]).toBe(position[3 * x + 2]);
    }
    const mid = Math.floor(N / 2) * N + Math.floor(N / 2);
    const freeDrop = position[3 * mid + 1] - cloth.pos[3 * mid + 1];
    expect(freeDrop).toBeGreaterThan(0.01);
    expect(cloth.crease.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)).toBe(true);
    expect(Math.max(...cloth.crease)).toBeGreaterThan(0);
  });
});

describe('modèle 3D exporté', () => {
  const { maillot: shirt, chemise: blouse } = geo.garments, surface = garmentSurface(shirt);
  it('oriente et complète la surface', () => {
    expect(surface.position).toHaveLength(shirt.simIndex.length * 3);
    const n = simNormals(shirt.position, shirt.simTris);
    expect(Math.hypot(n[0], n[1], n[2])).toBeCloseTo(1, 4);
  });
  it('ne garde que les points utiles', () => {
    const half = keepTriangles(surface, ([a]) => surface.position[3 * a] > 0);
    expect(half.index.length).toBeLessThan(surface.index.length);
    expect(Math.max(...half.index)).toBe(half.position.length / 3 - 1);
    expect(half.uv.length / 2).toBe(half.position.length / 3);
  });
  it('découpe un écusson sur sa pièce, coordonnées centrées', () => {
    for (const id of ['coeur', 'manche2', 'dos']) {
      const spot = { ...ZONES[id], angle: 20 }, patch = decalPatch(surface, surface.index.length, spot);
      expect(patch.index.length).toBeGreaterThan(6);
      expect(Math.min(...patch.uv)).toBeLessThan(0.1); expect(Math.max(...patch.uv)).toBeGreaterThan(0.9);
    }
  });
  it('fait passer l’ourlet d’une jambe à l’autre sans marche', () => {
    for (const [garment, bottoms, range] of [[shirt, geo.bottoms.shorts, { from: 0.99, to: 0.87 }], [blouse, geo.bottoms.trousers, { from: 0.99, to: 0.87 }]]) {
      const before = garmentSurface(garment), after = followBelow(before, bottoms, range), bones = (i) => { const w = new Float32Array(32); for (let k = 0; k < 4; k++) w[after.skinIndex[4 * i + k]] += after.skinWeight[4 * i + k] / 255; return w; };
      let jump = 0;
      for (let i = 0; i < after.skinWeight.length; i += 4) expect(after.skinWeight[i] + after.skinWeight[i + 1] + after.skinWeight[i + 2] + after.skinWeight[i + 3]).toBe(255);
      for (let t = 0; t < after.index.length; t += 3) {
        const [a, b] = [after.index[t], after.index[t + 1]];
        if (after.position[3 * a + 1] > 0.95 || Math.abs(after.position[3 * a]) > 0.09) continue;
        const [u, v] = [bones(a), bones(b)]; jump = Math.max(jump, u.reduce((s, w, k) => s + Math.abs(w - v[k]), 0) / 2);
      }
      expect(jump).toBeLessThan(0.3);
      expect(before.skinIndex).not.toBe(after.skinIndex);
    }
  });
});
