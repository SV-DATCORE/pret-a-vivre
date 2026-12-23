// Silhouettes : leurs fichiers, et la façon dont le corps et les vêtements les suivent.
import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Matrix4, Vector3 } from 'three';
import { createMannequin, toGeometry } from '../src/body/mannequin.js';
import { gridOf, meshNormals, relaxed, soleShare } from '../src/body/deplacement.js';
import { beltPart } from '../src/body/belt.js';
import { cataloguePose, stancePose } from '../src/body/poses.js';
import { BASE, createSilhouette, PLAIN, SILHOUETTES } from '../src/body/silhouettes.js';
import { BONES, restPos } from '../src/body/skeleton.js';
import { resting, volumes } from '../src/body/volumes.js';
import { coverOf } from '../src/garment/cover.js';
import { fitPattern } from '../src/garment/tailoring.js';
import { layoutOf, MODELS } from '../src/garment/models.js';
import { dressCollar, findFace } from '../src/garment/garment.js';
import { stretchAt } from '../src/garment/etirement.js';
import { dressBody } from '../src/export/pieces.js';
import { fromLocal, resolveDesign, resolvePlacements } from '../src/garment/design.js';
import { PASSAGES } from '../src/collection.js';
import { createStore } from '../src/state.js';
import { createRecast } from '../src/studio/silhouettes.js';
import { createHistory } from '../src/vue/historique.js';
import { all, gap, garments, geo, outside, read } from './outils.js';

const files = Object.fromEntries(SILHOUETTES.slice(1).map(({ id }) => [id, read(`src/assets/silhouettes/${id}.bin`)]));
const shapes = Object.fromEntries(Object.entries(files).map(([id, file]) => [id, createSilhouette(id, geo, file)]));
const IDS = Object.keys(shapes), skins = Object.fromEntries(IDS.map((id) => [id, shapes[id].worn(geo.body.figure)]));
const most = (list) => list.reduce((a, b) => Math.max(a, b), -Infinity), least = (list) => list.reduce((a, b) => Math.min(a, b), Infinity);

describe('Fichiers des silhouettes', () => {
  it('Une silhouette par fichier, femmes et hommes', () => {
    expect(readdirSync(new URL('../src/assets/silhouettes', import.meta.url)).filter((f) => f.endsWith('.bin')).sort()).toEqual(IDS.map((id) => `${id}.bin`).sort());
    expect(SILHOUETTES.filter((s) => s.kind === 'homme').length).toBeGreaterThanOrEqual(4);
    expect(SILHOUETTES.filter((s) => s.kind === 'femme').length).toBeGreaterThanOrEqual(4);
  });
  it('Les mesures affichées sont celles du corps', () => {
    for (const { id, measures } of SILHOUETTES.slice(1)) {
      expect(files[id].measures).toEqual(measures);
      expect(Math.abs(100 * most(all(skins[id].position).map((p) => p[1])) - measures.stature)).toBeLessThan(1);
    }
  });
  it('Des corps vraiment différents les uns des autres', () => {
    const of = (id) => SILHOUETTES.find((s) => s.id === id).measures;
    expect(of('ronde').taille).toBeGreaterThan(of('naturelle').taille + 15);
    expect(of('sablier').hanches - of('sablier').taille).toBeGreaterThan(35);
    expect(of('costaud').taille).toBeGreaterThan(of('classique').taille + 15);
    expect(of('muscle').poitrine - of('muscle').taille).toBeGreaterThan(25);
  });
  it('Un fichier fait pour un autre corps est refusé', () => {
    expect(() => createSilhouette('ronde', geo, { ...files.ronde, points: 12 })).toThrow(/npm run silhouettes/);
  });
});

describe('Choix', () => {
  it('Une case de vignette par silhouette, dans le même ordre', () => {
    const script = readFileSync(new URL('../scripts/silhouettes.mjs', import.meta.url), 'utf8');
    expect(script.match(/const ORDER = \[([^\]]+)\]/)[1].match(/\w+/g)).toEqual(SILHOUETTES.map((s) => s.id));
  });
  it('L’état retient la silhouette, et on peut l’annuler', () => {
    let time = 0;
    const store = createStore(), history = createHistory({ store, now: () => time });
    expect(store.get().silhouette).toBe(BASE);
    time = 5000; store.dispatch('set', { silhouette: 'ronde' });
    expect(history.undo()).toBe(true);
    expect(store.get().silhouette).toBe(BASE);
  });
});

describe('Changement de corps', () => {
  afterEach(() => vi.restoreAllMocks());
  // Un atelier réduit à l'essentiel : les fichiers arrivent (ou pas) quand le test le décide.
  const setup = () => {
    let time = 0, worn = PLAIN;
    const store = createStore(), history = createHistory({ store, now: () => (time += 1000) }), asked = [], errors = [];
    const casting = (id) => (id === BASE ? Promise.resolve(PLAIN) : new Promise((done, fail) => asked.push({ id, done: () => done({ id }), fail: () => fail(new TypeError('Failed to fetch')) })));
    const recast = createRecast({ store, casting, worn: () => worn, wear: (next) => { worn = next; }, report: (e) => errors.push(e.message) });
    store.subscribe((s, b) => { if (s.silhouette !== b.silhouette) recast.to(s.silhouette); });
    return { store, history, recast, asked, errors, choose: (silhouette) => store.dispatch('set', { silhouette }), worn: () => worn.id };
  };
  it('Le corps change quand son fichier est arrivé, pas avant', async () => {
    const { recast, asked, choose, worn } = setup();
    expect(recast.busy).toBe(false);
    choose('ronde');
    expect([recast.busy, worn()]).toEqual([true, BASE]);
    asked[0].done(); await recast.settled();
    expect([recast.busy, worn()]).toEqual([false, 'ronde']);
  });
  it('Deux choix rapides : seul le dernier compte, même si le premier arrive après', async () => {
    const { recast, asked, choose, worn, errors } = setup();
    choose('ronde'); choose('muscle');
    asked[1].done(); await recast.settled();
    asked[0].done(); await Promise.resolve();
    expect([worn(), recast.busy]).toEqual(['muscle', false]);
    expect(errors).toEqual([]);
  });
  it('L’échec d’un choix déjà abandonné ne dérange personne', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { store, recast, asked, choose, worn, errors } = setup();
    choose('ronde'); choose('muscle');
    asked[0].fail(); asked[1].done(); await recast.settled();
    expect([store.get().silhouette, worn()]).toEqual(['muscle', 'muscle']);
    expect(errors).toEqual([]);
  });
  it('Un fichier qui manque rend le corps précédent, avec un message clair, et n’empêche pas d’annuler', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { store, history, recast, asked, choose, worn, errors } = setup();
    store.dispatch('set', { set: 'nuit' }); choose('ronde');
    asked[0].fail(); await recast.settled();
    expect([store.get().silhouette, worn(), store.get().set]).toEqual([BASE, BASE, 'nuit']);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/silhouette n’a pas pu être chargée/);
    expect(log).toHaveBeenCalled(); // la cause reste dans la console
    history.undo();
    expect(store.get().set).toBe('travail');
    expect(history.canUndo).toBe(false);
  });
  it('Le corps manquant disparaît aussi des pas faits pendant l’attente', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { store, history, recast, asked, choose } = setup();
    choose('ronde'); store.dispatch('set', { set: 'nuit' });
    asked[0].fail(); await recast.settled();
    history.undo();
    expect([store.get().silhouette, store.get().set, history.canUndo]).toEqual([BASE, 'travail', false]);
    history.redo();
    expect([store.get().silhouette, store.get().set]).toEqual([BASE, 'nuit']);
  });
});

describe('Corps', () => {
  it.each(IDS)('%s : symétrique, posé au sol, sans déchirure', (id) => {
    const { position, index } = skins[id], base = geo.body.figure.position;
    expect(Math.abs(least(all(position).map((p) => p[1])) - least(all(base).map((p) => p[1])))).toBeLessThan(0.02);
    expect(Math.abs(most(all(position).map((p) => p[0])) + least(all(position).map((p) => p[0])))).toBeLessThan(1e-4);
    // Aucun triangle retourné : les normales de la nouvelle surface suivent celles du corps de base.
    const before = meshNormals(base, index), after = meshNormals(position, index);
    let flipped = 0;
    for (let i = 0; i < before.length; i += 3) if (before[i] * after[i] + before[i + 1] * after[i + 1] + before[i + 2] * after[i + 2] < 0) flipped++;
    expect(flipped).toBe(0);
  });
  it.each(IDS)('%s : l’intérieur des cuisses ne traverse pas le milieu', (id) => {
    const base = geo.body.figure.position, { position } = skins[id];
    for (let i = 0; i < base.length; i += 3) if (base[i] > 1e-4 && base[i + 1] < 0.94) expect(position[i]).toBeGreaterThan(0);
  });
  it.each(IDS)('%s : la main prolonge le bras', (id) => {
    // Le bord de la main reste collé à la peau du poignet, comme sur le corps de base.
    const touching = (hands, skin) => { const off = outside(skin); return all(hands.position).map((p) => off(p)).filter((g) => g !== null && Math.abs(g) < 0.004).length; };
    const before = touching(geo.body.hands, geo.body.figure), after = touching(shapes[id].worn(geo.body.hands), skins[id]);
    expect(before).toBeGreaterThan(20);
    expect(after).toBeGreaterThan(0.6 * before);
  });
  it('Le corps de base ne bouge pas', () => {
    expect(PLAIN.id).toBe(BASE);
    expect(PLAIN.worn(geo.body.figure)).toBe(geo.body.figure);
    expect(PLAIN.clothe(geo.garments.chemise)).toBe(geo.garments.chemise.position);
    expect(PLAIN.joint('hips')).toEqual(restPos('hips'));
  });
});

describe('Vêtements', () => {
  it.each(['ronde', 'muscle', 'elance'])('%s : les hauts restent sur le corps', (id) => {
    for (const type of Object.keys(MODELS)) {
      const part = garments[type], position = shapes[id].clothe(part), was = outside(geo.body.figure), now = outside(skins[id]), source = all(part.position);
      const bad = all(position).filter((p, i) => { const g = now(p); return g !== null && g < -0.003 && (was(source[i]) ?? 0) > -0.001; }).length;
      expect(bad / source.length, type).toBeLessThan(0.006);
    }
  }, 30000);
  it.each(['ronde', 'costaud'])('%s : le bas suit les hanches et garde ses triangles', (id) => {
    const part = geo.bottoms.trousers, worn = shapes[id].worn(part), before = meshNormals(part.position, part.index), after = meshNormals(worn.position, part.index);
    let flipped = 0;
    for (let i = 0; i < before.length; i += 3) if (before[i] * after[i] + before[i + 1] * after[i + 1] + before[i + 2] * after[i + 2] < 0) flipped++;
    expect(flipped / (before.length / 3)).toBeLessThan(0.004);
    expect(most(all(worn.position).map((p) => p[0]))).toBeGreaterThan(most(all(part.position).map((p) => p[0])) + 0.01);
  });
  it.each(['ronde', 'muscle', 'costaud'])('%s : les coutures du bas restent fermées', (id) => {
    for (const part of Object.values(geo.bottoms)) {
      const { position } = shapes[id].worn(part), near = gridOf(part.position);
      let open = 0;
      for (let i = 0; i < position.length; i += 3) near.near(part.position[i], part.position[i + 1], part.position[i + 2], 5e-4, (j) => { open = Math.max(open, Math.hypot(...[0, 1, 2].map((k) => position[i + k] - position[3 * j + k]))); });
      expect(open).toBeLessThan(0.0011);
    }
  });
  it.each(['muscle', 'costaud'])('%s : la manche garde son jour autour du bras', (id) => {
    const was = outside(geo.body.figure), now = outside(skins[id]);
    for (const type of ['tee', 'polo']) {
      const part = garments[type], from = all(part.position), to = all(shapes[id].clothe(part)), sleeve = from.map((_, i) => i).filter((i) => Math.abs(from[i][0]) > 0.24);
      const tight = sleeve.filter((i) => { const a = was(from[i]), b = now(to[i]); return a !== null && b !== null && b < Math.min(a, 0.008) - 0.002; });
      expect(sleeve.length).toBeGreaterThan(200);
      expect(tight.length / sleeve.length, type).toBeLessThan(0.01);
    }
  }, 30000);
  it.each(IDS)('%s : la ceinture reste plate, entière et par-dessus le pantalon', (id) => {
    const belt = beltPart(geo.belt.cuir), worn = shapes[id].worn(belt);
    // Cuir, piqûres, boucle et passants montent ensemble.
    const lift = Object.values(geo.belt).map(beltPart).flatMap((part) => all(shapes[id].worn(part).position).map((p, i) => p[1] - part.position[3 * i + 1]));
    expect(most(lift) - least(lift)).toBeLessThan(1e-4);
    // Le cuir garde son épaisseur : deux points voisins à l'origine le restent.
    const near = gridOf(belt.position); let torn = 0;
    for (let i = 0; i < belt.position.length; i += 3) near.near(belt.position[i], belt.position[i + 1], belt.position[i + 2], 0.004, (j) => { torn = Math.max(torn, Math.abs(Math.hypot(...[0, 1, 2].map((k) => worn.position[i + k] - worn.position[3 * j + k])) - Math.hypot(...[0, 1, 2].map((k) => belt.position[i + k] - belt.position[3 * j + k])))); });
    expect(torn).toBeLessThan(0.0025);
    const trousers = geo.bottoms.trousers, was = outside(trousers), now = outside(shapes[id].worn(trousers)), from = all(belt.position);
    const sunk = all(worn.position).filter((p, i) => { const a = was(from[i]), b = now(p); return a !== null && a > 0 && b !== null && b < -0.001; });
    expect(sunk.length / from.length).toBeLessThan(0.02);
  }, 30000);
  it('Les volumes grossissent avec le corps et restent attachés aux os', () => {
    const list = volumes(), big = shapes.ronde.volumes(list), plain = resting(list), placed = resting(big, shapes.ronde.joint);
    expect(big).toHaveLength(list.length);
    big.slice(0, 3).forEach((c, i) => expect(c.ra + c.rb).toBeGreaterThan(list[i].ra + list[i].rb));
    placed.forEach((c, i) => expect(Math.hypot(c.ax - plain[i].ax, c.ay - plain[i].ay, c.az - plain[i].az)).toBeLessThan(0.12));
    expect(PLAIN.volumes(list)).toBe(list);
  });
  it('Chaque pièce exportée est à sa place sur la silhouette', () => {
    for (const { design } of PASSAGES.slice(0, 3)) {
      const real = resolveDesign(design), shape = shapes.muscle, pieces = {};
      dressBody(shape.geo(geo), null, real, { name: 'Mannequin' }, (name, part) => { pieces[name] = shape.worn(part); });
      expect(pieces.Mannequin.shift).toBeUndefined();
      const on = outside(skins.muscle);
      expect(most(all(pieces.Mannequin.position).map((p) => Math.abs(on(p) ?? 1)))).toBeLessThan(1e-5);
    }
  });
  // Chaque point du col posé sur le tissu, avec le point de tissu qu'il touche.
  const seams = Object.fromEntries(['tee', 'maillot', 'tunique', 'polo', 'chemise'].map((type) => {
    const part = garments[type], cloth = all(part.position), neck = all(part.collar.position), high = cloth.flatMap((q, j) => (q[1] > 1.25 ? [j] : []));
    return [type, { part, cloth, neck, seam: neck.flatMap((p, i) => { const j = high.reduce((b, k) => (gap(p, cloth[k]) < gap(p, cloth[b]) ? k : b), high[0]); return gap(p, cloth[j]) < 0.004 ? [[i, j]] : []; }) }];
  }));
  it.each(IDS)('%s : le col reste cousu à l’encolure', (id) => {
    for (const [type, { part, cloth, neck, seam }] of Object.entries(seams)) {
      const moved = all(shapes[id].clothe(part)), worn = all(shapes[id].worn(part.collar).position);
      expect(seam.length, type).toBeGreaterThan(3);
      expect(most(seam.map(([i, j]) => Math.hypot(...[0, 1, 2].map((k) => worn[i][k] - neck[i][k] - (moved[j][k] - cloth[j][k]))))), type).toBeLessThan(0.004);
      // Sans bord dentelé : deux points voisins du col ne partent pas chacun de leur côté.
      const { index } = part.collar, away = (i, j) => { const long = gap(neck[i], neck[j]); return long < 1e-4 ? 0 : Math.hypot(...[0, 1, 2].map((k) => worn[i][k] - neck[i][k] - (worn[j][k] - neck[j][k]))) / long; };
      expect(most(Array.from(index, (i, n) => away(i, index[n % 3 === 2 ? n - 2 : n + 1]))), type).toBeLessThan(1.2);
    }
  });
  it('Une pièce chargée après le démarrage s’ajuste comme celles du départ', () => {
    // Mêmes formes, autres tableaux : la silhouette doit les traiter comme des pièces neuves, une fois rangées dans `bottoms` et `garments`.
    const source = { ...geo, bottoms: { ...geo.bottoms }, garments: { ...geo.garments } }, shape = createSilhouette('ronde', source, files.ronde);
    const { trousers } = geo.bottoms, { tee } = geo.garments, worn = shape.worn(trousers), collar = shape.worn(tee.collar);
    expect(Object.keys(shape.geo(source).bottoms).sort()).toEqual(['shorts', 'trousers']);
    source.bottoms.cigarette = { ...trousers, position: trousers.position.slice() };
    source.garments.raglan = { ...tee, position: tee.position.slice(), collar: { ...tee.collar, position: tee.collar.position.slice() } };
    expect(shape.worn(source.bottoms.cigarette).position).toEqual(worn.position);
    expect(shape.worn(source.garments.raglan.collar).position).toEqual(collar.position);
    const { cigarette } = shape.geo(source).bottoms;
    expect(cigarette.position).toBe(source.bottoms.cigarette.position);
    expect(shape.worn({ ...cigarette, index: cigarette.index.slice(0, 30) }).position).toEqual(worn.position);
    expect(shape.geo(source).bottoms.trousers.shift).toBe(shape.geo(source).bottoms.trousers.shift);
  });
  it('Le col change de corps sans toucher à la pièce cousue, et garde le même tampon', () => {
    const part = geo.garments.polo.collar, sewn = part.position.slice(), turned = part.normal?.slice(), collar = { geometry: toGeometry(part) }, { attributes } = collar.geometry;
    dressCollar(collar, shapes.ronde.worn(part));
    const kept = attributes.position;
    dressCollar(collar, shapes.muscle.worn(part));
    expect(attributes.position).toBe(kept);
    expect(attributes.position.array).toEqual(shapes.muscle.worn(part).position);
    dressCollar(collar, PLAIN.worn(part));
    expect(attributes.position.array).toEqual(sewn);
    expect(part.position).toEqual(sewn);
    expect(part.normal).toEqual(turned);
  });
  it('Sous un haut fermé, toute la poitrine recule ; un col ouvert garde son encolure', () => {
    const shut = (type) => coverOf({ type }).shut;
    expect(['tunique', 'tee', 'maillot', 'robe'].map(shut)).toEqual([true, true, true, true]);
    expect(['chemise', 'polo'].map(shut)).toEqual([false, false]);
    for (const type of ['tunique', 'tee', 'polo']) { const { sleeve, cuff } = coverOf({ type }); expect(cuff).toBeGreaterThan(sleeve); }
    expect(coverOf({ type: 'robe' }).cuff).toBe(0);
  });
  it('Une coupe rentrée suit aussi', () => {
    const design = { type: 'chemise', coupe: 'droite', port: 'rentre' }, part = fitPattern(geo.garments.chemise, design), position = shapes.sablier.clothe(part);
    expect(position).toHaveLength(part.position.length);
    expect(position.every(Number.isFinite)).toBe(true);
  });
});

describe('Logos', () => {
  // Écart en 3D entre deux points du patron, sur le vêtement porté.
  const spread = (part, position, p, q) => {
    const [a, b] = [p, q].map((at) => { const f = findFace(part, at), of = (i, k) => position[3 * part.simIndex[i] + k]; return [0, 1, 2].map((k) => of(f.a, k) * (1 - f.s - f.r) + of(f.b, k) * f.s + of(f.c, k) * f.r); });
    return Math.hypot(...a.map((v, k) => v - b[k]));
  };
  const shapeOf = (part, position, spot, size, r = 0.45) => { const at = (x, y) => fromLocal([x, y], spot, size); return spread(part, position, at(-r, 0), at(r, 0)) / spread(part, position, at(0, -r), at(0, r)); };
  it.each(['ronde', 'costaud', 'muscle'])('%s : un logo rond le reste, devant comme derrière', (id) => {
    const part = geo.garments.tee, layout = layoutOf('tee'), position = shapes[id].clothe(part), without = [];
    for (const spot of resolvePlacements({ type: 'tee', zones: ['coeur', 'torse', 'dos'], port: 'libre' })) {
      const base = shapeOf(part, part.position, spot, layout.size), off = (s) => Math.abs(shapeOf(part, position, s, layout.size) / base - 1);
      expect(off({ ...spot, stretch: stretchAt(part, part.position, position, spot, layout) }), spot.id).toBeLessThan(0.06);
      without.push(off(spot));
      // Le centre aussi : le tissu répartit l'étirement au lieu de suivre chaque muscle.
      const stretched = { ...spot, stretch: stretchAt(part, part.position, position, spot, layout) };
      expect(Math.abs(shapeOf(part, position, stretched, layout.size, 0.2) / shapeOf(part, part.position, spot, layout.size, 0.2) - 1), `${spot.id}, centre`).toBeLessThan(0.08);
    }
    expect(Math.max(...without)).toBeGreaterThan(0.08); // sans correction, l'écart se verrait
  });
  it('Le corps de base ne change aucun logo', () => {
    const part = geo.garments.tee, layout = layoutOf('tee'), [spot] = resolvePlacements({ type: 'tee', zones: ['coeur'], port: 'libre' });
    expect(stretchAt(part, part.position, part.position, spot, layout)).toEqual([1, 1]);
  });
  it('Un logo minuscule prend l’étirement du triangle qui le porte', () => {
    const part = geo.garments.tee, layout = layoutOf('tee'), [spot] = resolvePlacements({ type: 'tee', zones: ['coeur'], port: 'libre' });
    const [across] = stretchAt(part, part.position, shapes.ronde.clothe(part), { ...spot, width: 1e-4 }, layout);
    expect(across).toBeGreaterThan(1);
  });
});

describe('Mannequin', () => {
  it('Change de silhouette, puis revient au corps de base sans trace', () => {
    const man = createMannequin(geo), p = new Vector3(), first = man.meshes.figure.geometry.attributes.position.array.slice();
    const height = () => { man.apply({ pose: stancePose('L'), yaw: 0, walk: 0 }); return man.bones.find((b) => b.name === 'head').getWorldPosition(p).y; };
    const before = height();
    man.setSilhouette(shapes.elance);
    expect(man.silhouette.id).toBe('elance');
    expect(height()).toBeGreaterThan(before + 0.03);
    man.setSilhouette(PLAIN);
    expect(height()).toBeCloseTo(before, 6);
    expect([...man.meshes.figure.geometry.attributes.position.array]).toEqual([...first]);
  });
  it('Au repos, aucun os ne déplace la peau', () => {
    const man = createMannequin(geo), m = new Matrix4();
    man.setSilhouette(shapes.costaud);
    man.root.updateMatrixWorld(true);
    man.bones.forEach((bone, i) => { const e = m.multiplyMatrices(bone.matrixWorld, man.skeleton.boneInverses[i]).elements; new Matrix4().elements.forEach((v, k) => expect(e[k]).toBeCloseTo(v, 6)); });
    BONES.forEach(({ name }, i) => shapes.costaud.joint(name).forEach((v, k) => expect(man.bones[i].getWorldPosition(new Vector3()).toArray()[k]).toBeCloseTo(v, 6)));
  });
  it('Les pieds restent à plat au sol, les bras s’ouvrent', () => {
    const plain = createMannequin(geo), big = createMannequin(geo), up = new Vector3(), pose = cataloguePose();
    big.setSilhouette(shapes.ronde);
    [plain, big].forEach((man) => man.apply({ pose, yaw: 0, walk: 0 }));
    const sole = (man, name) => up.set(0, 1, 0).transformDirection(man.bones.find((b) => b.name === name).matrixWorld).y;
    for (const name of ['footL', 'footR']) expect(sole(big, name)).toBeCloseTo(sole(plain, name), 4);
    const out = (man) => man.bones.find((b) => b.name === 'handR').getWorldPosition(up).x - man.bones.find((b) => b.name === 'armR').getWorldPosition(new Vector3()).x;
    expect(out(big)).toBeLessThan(out(plain) - 0.03);
  });
});

describe('Déplacement', () => {
  it('Un déplacement uniforme reste le même après lissage', () => {
    const shift = new Float32Array(9).fill(0.01), out = relaxed(shift, Uint32Array.from([0, 1, 2]), 5);
    out.forEach((v) => expect(v).toBeCloseTo(0.01, 6));
  });
  it('Au sol, tout suit le pied', () => { expect(soleShare(0)).toBe(1); expect(soleShare(0.3)).toBe(0); });
});
