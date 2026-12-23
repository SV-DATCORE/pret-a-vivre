// La tenue : emplacements des logos, état de l'application, tissu et vêtement exporté.
import { describe, expect, it, vi } from 'vitest';
import { MeshPhysicalMaterial } from 'three';
import { applyWeave, fitPattern, hollows, WEAVES, weaveOf } from '../src/garment/tailoring.js';
import { weaveTexture } from '../src/garment/fabric.js';
import { bottomsOf, buttonColor, hemOf, isMoulded, isWhole, MODELS, WAIST } from '../src/garment/models.js';
import { ARM_DIR, restPos } from '../src/body/skeleton.js';
import { beltPart } from '../src/body/belt.js';
import { createMannequin } from '../src/body/mannequin.js';
import { contrast } from '../src/core/color.js';
import { ATLAS, collarUV, REGION, sleeveUV, torsoUV } from '../src/garment/atlas.js';
import { createCloth } from '../src/garment/cloth.js';
import { batched, buildConstraints } from '../src/garment/liens.js';
import { fitWidth, fromLocal, MAX_LOGOS, offered, pieceAt, regionAt, resolveDesign, resolvePlacements, toLocal, wrapAngle, ZONES } from '../src/garment/design.js';
import { decalPatch, followBelow, garmentSurface, keepTriangles, simNormals } from '../src/export/surface.js';
import { actions, createStore } from '../src/state.js';
import { snapAngle, stretchTo } from '../src/studio/pick.js';
import { all, gap, garments, geo, outside } from './outils.js';
import { CHEMISE, DEPART, MAILLOT } from './tenues.js';

const TOPS = Object.keys(MODELS).filter((type) => !isWhole(type) && !isMoulded(type)), CUTS = ['droite', 'ample', 'cintree'];
const chemise = CHEMISE, maillot = MAILLOT;

describe('porté et proportions', () => {
  it('coud chaque haut dans toutes ses façons d’être porté', () => {
    for (const type of TOPS) expect(Object.keys(garments[type].drapes).sort()).toEqual(CUTS.flatMap((cut) => ['libre', 'rentre'].map((port) => `${cut}-${port}`)).filter((k) => k !== 'droite-libre').sort());
  });
  it('un bustier baleiné tient au buste : au-dessus de la taille, il ne flotte pas ; sa basque garde son jeu', () => {
    const boned = garments.bustier, { position, slack } = fitPattern(boned, { type: 'bustier' }), heights = all(position).map((q) => q[1]);
    expect(Math.max(...slack.filter((_, i) => heights[i] > WAIST + .04))).toBe(0);
    slack.forEach((free, i) => { if (heights[i] < WAIST) expect(free).toBe(boned.slack[i]); else expect(free).toBeLessThanOrEqual(boned.slack[i]); });
    expect(slack).not.toBe(boned.slack);
  });
  it.each([
    ['chemise', .518, 7, 6], ['tee', .176, 0, 0], ['polo', .162, 2, 2],
    ['maillot', .198, 0, 0], ['tunique', .359, 7, 6],
  ])('%s garde ses manches et tient son pan sous la ceinture', (type, sleeve, count, visible) => {
    const source = garments[type], p = source.position, [x, y] = restPos('armL');
    const design = { type, port: 'rentre', bottom: 'shorts', corps: '#ffffff' }, loose = { ...design, port: 'libre' };
    expect(fitPattern(source, loose).position).toBe(p);
    expect((source.buttons ?? []).length / 3).toBe(count);
    expect(bottomsOf(design)).toBe('trousers'); expect(bottomsOf(loose)).toBe('shorts');
    expect(offered('col', type)).toBe(Boolean(MODELS[type].collar));
    expect(buttonColor(design)).toBe(type === 'polo' ? design.corps : '#caa66b');
    // La manche se mesure le long du bras, depuis l'épaule.
    const reach = all(p).filter(([px]) => px > .3).map((q) => (q[0] - x) * ARM_DIR[0] + (q[1] - y) * ARM_DIR[1]);
    expect(Math.abs(Math.max(...reach) - sleeve)).toBeLessThan(.01);
    expect(Math.max(...reach)).toBeGreaterThan(MODELS[type].sleeve);
    for (const coupe of CUTS) {
      const fitted = fitPattern(source, { ...design, coupe }), trunk = (i) => Math.abs(p[3 * i]) < .25;
      expect((fitted.buttons ?? []).length / 3).toBe(visible);
      const tail = fitted.slack.filter((_, i) => fitted.position[3 * i + 1] < WAIST && trunk(i));
      expect(tail.length).toBeGreaterThan(100);
      expect(Math.max(...tail)).toBe(0);
      expect(fitted.position.every(Number.isFinite)).toBe(true); expect(fitted.position).not.toBe(p);
      // Tout le tour du pan descend sous la ceinture : rien ne ressort du pantalon.
      const turn = new Set(all(fitted.position).filter(([, h], i) => h < WAIST - .02 && trunk(i)).map(([a, , c]) => Math.floor((Math.atan2(a, c + .008) / Math.PI + 1) * 12) % 24));
      expect([coupe, turn.size]).toEqual([coupe, 24]);
    }
  });
  it.each(TOPS)('%s rentré blouse au-dessus de la ceinture sans passer devant', (type) => {
    const around = ([x, , z]) => Math.floor((Math.atan2(x, z + .008) / Math.PI + 1) * 18) % 36, out = ([x, , z]) => Math.hypot(x, z + .008);
    const leather = all(beltPart(geo.belt.cuir).position), rim = Array(36).fill(0), top = Math.max(...leather.map(([, y]) => y));
    leather.forEach((p) => { rim[around(p)] = Math.max(rim[around(p)], out(p)); });
    for (const coupe of CUTS) {
      const front = all(fitPattern(garments[type], { type, coupe, port: 'rentre' }).position).filter((p) => Math.abs(p[0]) < .2 && p[1] > WAIST && p[1] < top - .002 && out(p) > rim[around(p)]);
      expect([coupe, front.length]).toEqual([coupe, 0]);
    }
  });
  it.each(TOPS)('%s s’arrête où le registre le dit', (type) => {
    const [side] = hemOf({ type }), hem = all(garments[type].position).filter(([x]) => Math.abs(x) < .012), low = (sign) => Math.min(...hem.filter(([, , z]) => z * sign > 0).map(([, y]) => y));
    expect(Math.abs(low(1) - side)).toBeLessThan(.02); expect(low(-1)).toBeLessThan(side + .025);
    expect(hemOf({ type, port: 'rentre' })[0]).toBeGreaterThan(WAIST + .075);
  });
  it.each(TOPS)('%s épouse le corps sans y entrer', (type) => {
    const skin = outside(geo.body.figure);
    for (const coupe of CUTS) for (const port of ['libre', 'rentre']) {
      const deep = all(fitPattern(garments[type], { type, coupe, port }).position).map(skin).filter((d) => d !== null && d < -.002);
      expect([coupe, port, deep.length]).toEqual([coupe, port, 0]);
    }
  });
  it('remonte un logo bas sans perdre la position choisie pour le porté sorti', () => {
    const at = torsoUV(REGION.front, 0, .91), saved = { coeur: { at, angle: 45 } };
    expect(resolvePlacements({ ...chemise, port: 'rentre' }, saved)[0].at[1]).toBeGreaterThan(at[1]);
    expect(resolvePlacements({ ...chemise, port: 'libre' }, saved)[0].at).toEqual(at);
  });
  it('réserve la ceinture au pantalon porté avec un haut rentré', () => {
    const avatar = createMannequin(geo), worn = (design) => { avatar.setBottoms(bottomsOf(design), resolveDesign(design)); return Object.entries(avatar.meshes).filter(([name, mesh]) => mesh.visible && !['figure', 'hands'].includes(name)).map(([name]) => name.split('-')[0]); };
    expect(new Set(worn({ ...chemise, port: 'rentre' }))).toEqual(new Set(['trousers', 'derby', 'ceinture']));
    expect(new Set(worn(maillot))).toEqual(new Set(['shorts', 'tennis']));
    expect(new Set(worn({ ...chemise, type: 'robe', port: 'libre' }))).toEqual(new Set(['escarpin']));
  });
});

describe('coupe et textile', () => {
  it('resserre ou élargit la taille sans déplacer le col ni les poignets', () => {
    for (const type of TOPS) {
      const girth = (coupe) => Math.max(...all(fitPattern(garments[type], { type, coupe }).position).filter(([x, y]) => Math.abs(x) < .24 && Math.abs(y - 1.19) < .02).map(([x]) => x));
      expect([type, girth('cintree') < girth('droite'), girth('droite') < girth('ample')]).toEqual([type, true, true]);
      const top = all(garments[type].position).map(([, y], i) => [y, i]).filter(([y]) => y > 1.5).map(([, i]) => i);
      for (const coupe of ['ample', 'cintree']) { const { position } = fitPattern(garments[type], { type, coupe }); top.forEach((i) => expect(gap(position.subarray(3 * i, 3 * i + 3), garments[type].position.subarray(3 * i, 3 * i + 3))).toBeLessThan(.02)); }
    }
  });
  it('met à l’ombre le fond d’un pli, jamais une surface plate', () => {
    // Un V vu de dessus : ses points du milieu sont en creux.
    const position = Float32Array.from([-1, 0, 0, 0, -.6, 0, 1, 0, 0, -1, 0, -1, 0, -.6, -1, 1, 0, -1]), tris = Uint32Array.from([0, 1, 3, 1, 4, 3, 1, 2, 4, 2, 5, 4]);
    const fold = hollows(position, tris), flat = hollows(position.map((v, i) => (i % 3 === 1 ? 0 : v)), tris);
    expect(fold[1]).toBeGreaterThan(.5); expect(fold[0]).toBe(0);
    expect(Math.max(...flat)).toBe(0);
  });

  it('sépare les jambes du short jusqu’à l’entrejambe', () => {
    const { position, index } = geo.bottoms.shorts;
    let bridges = 0;
    for (let i = 0; i < index.length; i += 3) {
      const tri = [index[i], index[i + 1], index[i + 2]];
      if (tri.every((v) => position[3 * v + 1] < .8) && tri.some((v) => position[3 * v] > 0) && tri.some((v) => position[3 * v] < 0)) bridges++;
    }
    expect(bridges).toBe(0);
  });

  it.each([chemise,maillot])('applique les trois matières au col et au corps du modèle $type', (design) => {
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
      expect(uniforms.uDetailScale.value).toBeCloseTo(ATLAS / sample.tile);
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
    expect(regionAt(sleeveUV(REGION.sleeveL, .2, .02))).toBe(REGION.sleeveL); expect(regionAt(sleeveUV(REGION.sleeveR, .2, .02))).toBe(REGION.sleeveR);
    // Les pièces les plus longues tiennent sur la feuille.
    for (const type of TOPS) for (const v of garments[type].uv) { expect(v).toBeGreaterThan(0); expect(v).toBeLessThan(1); }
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
    for (const design of [CHEMISE, MAILLOT]) { const d = resolveDesign(design); expect(contrast(d.encre, d.corps)).toBeGreaterThan(2.4); expect(d.corps).toMatch(/^#/); }
  });
});

describe('état', () => {
  it('ne modifie jamais l’objet précédent', () => {
    const frozen = (o) => { Object.values(o).forEach((v) => v && typeof v === 'object' && frozen(v)); return Object.freeze(o); }, s = frozen(structuredClone(DEPART));
    const a = actions.addLogo(s, [0.3, 0.7]), b = frozen(actions.adjustLogo(a, a.logoId, { width: 0.2, angle: 400 }));
    expect(b.placements[a.logoId]).toEqual({ at: [0.3, 0.7], sheet: 'hauts', width: 0.2, angle: 40 });
    expect(actions.removeLogo(b, a.logoId)).toMatchObject({ placements: {}, logoId: 'coeur' });
    expect(s.design.zones).toEqual(['coeur']);
  });
  it('pose, sélectionne et retire un emplacement', () => {
    const on = actions.toggleZone(DEPART, 'col');
    expect(on).toMatchObject({ logoId: 'col', design: { zones: ['coeur', 'col'] } });
    expect(actions.toggleZone(on, 'col').design.zones).toEqual(['coeur']);
    expect(actions.toggleZone(DEPART, 'poche')).toBe(DEPART);
    expect(actions.selectLogo(on, 'coeur').logoId).toBe('coeur');
    expect(actions.selectLogo(on, 'absent')).toBe(on);
    expect(actions.removeLogo(actions.removeLogo(on, 'col'), 'coeur').logoId).toBe(null);
    expect(actions.adjustLogo(DEPART, 'absent', {})).toBe(DEPART);
  });
  it('s’arrête au nombre maximal de logos', () => {
    const full = Array.from({ length: 12 }).reduce((s) => actions.addLogo(s, [0.2, 0.8]), DEPART);
    expect(full.design.zones).toHaveLength(MAX_LOGOS);
    expect(new Set(full.design.zones).size).toBe(MAX_LOGOS);
    expect(actions.toggleZone(full, 'dos')).toBe(full);
  });
  it('fait suivre les manches et refuse un fil inconnu', () => {
    expect(actions.setColor(DEPART, 'corps', 'sapin').design).toMatchObject({ corps: 'sapin', manches: 'sapin' });
    const split = actions.setColor(DEPART, 'manches', 'prune');
    expect(actions.setColor(split, 'corps', 'sapin').design.manches).toBe('prune');
    expect(actions.setColor(DEPART, 'corps', 'fluo')).toBe(DEPART);
    expect(actions.setColor(DEPART, 'poche', 'sapin')).toBe(DEPART);
  });
  it('nettoie le nom et le numéro', () => {
    expect(actions.setLettering(DEPART, { nom: 'l’été <b>1</b> trop long pour un dos' }).design.nom).toMatch(/^[\p{Lu}\p{N} .'-]{1,14}$/u);
    expect(actions.setLettering(DEPART, { numero: 'a1b234' }).design.numero).toBe('12');
    expect(actions.setLettering(DEPART, {}).design).toEqual(DEPART.design);
  });
  it('charge un exemple et prévient les abonnés', () => {
    const store = createStore(), seen = vi.fn(), off = store.subscribe(seen);
    store.dispatch('applyExample', 'aube');
    expect(store.get()).toMatchObject({ placements: {}, logoId: null, design: { zones: ['col', 'col2'] } });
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
    store.dispatch('applyExample', 'aube');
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
  const make = (slack = 0.2) => { const c = createCloth({ position, tris, slack: new Float32Array(N * N).fill(slack), groups: new Uint8Array(N * N).fill(1) }); c.goal.set(position); c.reset(); return c; };
  it('relie chaque arête une seule fois', () => {
    const { edges, bends, edgeLen } = buildConstraints(position, tris);
    expect(edges.length / 2).toBe(2 * N * (N - 1) + (N - 1) ** 2);
    expect(bends.length / 2).toBe(edges.length / 2 - 4 * (N - 1));
    expect(Math.min(...edgeLen)).toBeGreaterThan(0.019);
  });
  it('garde ses plis cousus : un creux isolé s’étale, un élan d’ensemble reste', () => {
    const free = { gravity: 0, follow: 0, bend: 0, stretch: 0, squash: 0 }, mid = N * 2 + 2;
    const dent = (hold) => {
      const cloth = make(1), fall = (i) => position[3 * i + 1] - cloth.pos[3 * i + 1];
      cloth.setParams({ ...free, hold });
      cloth.pos[3 * mid + 1] -= .004; cloth.step(1 / 60, []);
      return fall(mid) - fall(mid + 1);
    };
    expect(dent(.45)).toBeLessThan(dent(0) * .4);
    const moved = make(1);
    moved.setParams({ ...free, hold: .45 });
    for (let i = 0; i < moved.count; i++) moved.pos[3 * i] += .004;
    moved.step(1 / 60, []);
    const shift = Array.from({ length: moved.count }, (_, i) => moved.pos[3 * i] - position[3 * i]);
    expect(Math.min(...shift)).toBeGreaterThan(.004);
    expect(Math.max(...shift) - Math.min(...shift)).toBeLessThan(1e-5);
  });
  it('tombe sans dépasser sa laisse ni entrer dans le corps', () => {
    const cloth = make(0.05), ball = { group: 1, ax: 0.05, ay: 0.96, az: 0.05, bx: 0, by: 0.001, bz: 0, ll: 1e-6, ra: 0.03, rb: 0.03 };
    for (let i = 0; i < 120; i++) cloth.step(1 / 60, [ball, { ...ball, group: 2, ra: 9, rb: 9 }]);
    for (let i = 0; i < cloth.count; i++) {
      const p = [...cloth.pos.subarray(3 * i, 3 * i + 3)], home = position.subarray(3 * i, 3 * i + 3);
      expect(Math.hypot(...p.map((v, k) => v - home[k]))).toBeLessThanOrEqual(0.0501);
      expect(Math.hypot(p[0] - 0.05, p[1] - 0.96, p[2] - 0.05)).toBeGreaterThan(0.028);
      expect(Math.hypot(...cloth.normal.subarray(3 * i, 3 * i + 3))).toBeCloseTo(1, 4);
    }
  });
  it('plisse sans se retourner quand un bord est repoussé vers l’autre', () => {
    const cloth = make(1), { bends, bendLen } = buildConstraints(position, tris), last = N * (N - 1);
    // Le bord est ramené à 40 % de la longueur, comme un pan poussé par une cuisse qui se lève.
    for (let i = 0; i < 40; i++) {
      for (let x = 0; x < N; x++) { cloth.pos[3 * (last + x) + 2] = cloth.pos[3 * x + 2] + 0.04; cloth.pos[3 * (last + x) + 1] = cloth.pos[3 * x + 1]; }
      cloth.step(1 / 60, []);
    }
    const apart = Array.from(bendLen, (rest, i) => Math.hypot(...[0, 1, 2].map((k) => cloth.pos[3 * bends[2 * i] + k] - cloth.pos[3 * bends[2 * i + 1] + k])) / rest);
    expect(Math.min(...apart)).toBeGreaterThan(0.6);
  });
  it('se replace d’un coup', () => {
    const cloth = make();
    cloth.step(0.1, []); cloth.reset();
    expect([...cloth.pos]).toEqual([...position]);
  });
  it('bloque les points ancrés, adapte la physique et mesure la flexion des plis', () => {
    const slack = new Float32Array(N * N).fill(0.18);
    for (let x = 0; x < N; x++) { slack[x] = 0; slack[(N - 1) * N + x] = 0; }
    const cloth = createCloth({ position, tris, slack, groups: new Uint8Array(N * N).fill(1) });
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
