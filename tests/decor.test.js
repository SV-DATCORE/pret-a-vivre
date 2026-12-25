// Le décor vient après la tenue : l'atelier ouvre avec ses bobines et son podium, les grands outils se posent ensuite.
import { readFileSync } from 'node:fs';
import { Group, Mesh, Scene } from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FIRST_TOOLS, toolsApart } from '../scripts/glb.mjs';
import { once } from '../src/core/once.js';
import { createHaberdashery } from '../src/scene/mercerie.js';
import { loadProps, look, mapsUnder } from '../src/scene/props.js';
import { createDecor } from '../src/studio/decor.js';

const source = readFileSync('src/assets/accessoires.glb'), { glbs, images } = toolsApart(source);
const read = (bytes) => { const b = Buffer.from(bytes), size = b.readUInt32LE(12); return { json: JSON.parse(b.subarray(20, 20 + size).toString()), bin: b.subarray(28 + size), declared: b.readUInt32LE(8), size: b.length }; };
const whole = read(source), first = read(glbs.outils), later = read(glbs.decor), namesOf = ({ json }) => json.nodes.map((n) => n.name).sort();
const bufferOf = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);

describe('les outils en deux fichiers', () => {
  it('chaque outil est dans un fichier, et dans un seul', () => {
    expect(namesOf(first)).toEqual([...FIRST_TOOLS].sort()); expect([...namesOf(first), ...namesOf(later)].sort()).toEqual(namesOf(whole));
    expect(namesOf(later)).toEqual(expect.arrayContaining(['machine_corps', 'ciseaux_a', 'pelote_velours', 'raclette_bois']));
  });
  it('ce qu’il faut pour ouvrir pèse moins de la moitié', () => { expect(first.size).toBeLessThan(later.size); expect(first.size + later.size).toBeLessThan(source.length - 800000 + 60000); });
  it('les fichiers sont entiers, et ne renvoient à rien qui manque', () => {
    for (const { json, bin, declared, size } of [first, later]) {
      expect(declared).toBe(size); expect(json.buffers[0].byteLength).toBeLessThanOrEqual(bin.length);
      const inside = (list, i) => { expect(Number.isInteger(i)).toBe(true); expect(json[list][i]).toBeDefined(); };
      json.scenes[0].nodes.forEach((i) => inside('nodes', i)); expect(json.scenes[0].nodes).toHaveLength(json.nodes.length);
      json.nodes.forEach((n) => inside('meshes', n.mesh)); json.meshes.flatMap((m) => m.primitives).forEach((p) => { inside('materials', p.material); inside('accessors', p.indices); Object.values(p.attributes).forEach((a) => inside('accessors', a)); });
      json.accessors.forEach((a) => inside('bufferViews', a.bufferView)); json.textures.forEach((t) => inside('images', t.extensions.EXT_texture_webp.source)); json.images.filter((i) => !i.uri).forEach((i) => inside('bufferViews', i.bufferView));
      JSON.stringify(json.materials, (k, v) => { if (k.endsWith('Texture')) inside('textures', v.index); return v; });
    }
  });
  it('aucune forme ne change', () => {
    const shapes = ({ json, bin }, name) => json.meshes[json.nodes.find((n) => n.name === name).mesh].primitives.map(({ attributes, indices, material }) => [json.materials[material].name, ...[...Object.values(attributes), indices].map((a) => {
      const { bufferView, ...rest } = json.accessors[a], view = json.bufferViews[bufferView], { byteOffset = 0, ...coded } = view.extensions?.EXT_meshopt_compression ?? view;
      return [rest, coded, bin.subarray(byteOffset, byteOffset + coded.byteLength).toString('base64')];
    })]);
    for (const part of [first, later]) for (const name of namesOf(part)) expect(shapes(part, name), name).toEqual(shapes(whole, name));
  });
  it('une image déjà arrivée ne se télécharge pas deux fois', () => {
    const carried = ({ json }) => json.images.filter((i) => !i.uri).map((i) => i.name);
    expect(carried(first).filter((n) => carried(later).includes(n))).toEqual([]); expect(carried(later)).toEqual(expect.arrayContaining(['velours_couleur', 'de_couleur']));
    expect(new Set([...carried(first), ...carried(later), ...Object.keys(images)])).toEqual(new Set(whole.json.images.map((i) => i.name)));
    expect(Object.keys(images).sort()).toEqual(['bois_relief', 'de_relief', 'fil_relief', 'metre_relief', 'velours_relief']);
  });
});

describe('bibliothèque d’outils', () => {
  let props;
  beforeAll(async () => {
    vi.stubGlobal('self', globalThis); vi.stubGlobal('createImageBitmap', async (blob) => ({ width: 1, height: 1, bytes: blob.size, close() {} }));
    await MeshoptDecoder.ready; props = await loadProps(bufferOf(glbs.outils));
  });
  afterAll(() => vi.unstubAllGlobals());
  it('ouvre avec le podium, les bobines et le tambour', () => {
    expect(props.make('bouton').geometry.attributes.position.count).toBeGreaterThan(1000); expect(props.spool('#ff0000').children).toHaveLength(2);
    expect(look('laiton').name).toBe('laiton'); expect(() => props.make('machine_corps')).toThrow('Accessoire introuvable'); expect(() => look('velours')).toThrow('Matière introuvable');
  });
  it('reçoit le reste ensuite, avec les mêmes matières et les mêmes images', async () => {
    const steel = props.make('aiguille').material, wood = props.make('cintre_bois').material;
    await props.add(bufferOf(glbs.decor));
    expect(props.make('ciseaux_vis').material).toBe(props.make('tambour_vis').material); expect(props.make('ciseaux_a').material).toContain(steel); expect(props.make('aiguille').material).toBe(steel);
    const walnut = look('noyer'); expect(walnut).not.toBe(wood); expect(walnut.map.source).toBe(wood.map.source); expect(walnut.normalMap.source).toBe(wood.normalMap.source);
    expect(look('velours').map.source.data.bytes).toBeGreaterThan(1000); // une vraie image, pas celle qui tient sa place
  });
  it('sait quelles images un groupe d’outils demande à la carte graphique, sans les répéter', () => {
    const names = mapsUnder(props.group('ciseaux_a', 'ciseaux_vis', 'pelote_velours')).map((m) => m.name); expect(names).toEqual(expect.arrayContaining(['velours_couleur', 'metal_couleur']));
    const maps = mapsUnder(props.group('ciseaux_vis', 'ciseaux_vis')); expect(new Set(maps).size).toBe(maps.length); expect(mapsUnder(new Group())).toEqual([]);
  });
  it('les reliefs vont à tous les outils, tôt ou tard venus', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new Uint8Array(5000)))); await props.engrave({ bois_relief: { url: '/bois', size: 5000 }, velours_relief: { url: '/velours', size: 5000 } });
    for (const name of ['bois', 'noyer', 'hetre', 'velours']) expect(look(name).normalMap.source.data.bytes, name).toBe(5000);
  });
});

/** Des outils sans forme, pour ne regarder que leur place. */
const dummies = () => { const make = (name) => Object.assign(new Mesh(), { name }), group = (...names) => new Group().add(...names.map(make)); return { make, group, spool: () => Object.assign(new Group(), { setColor() {} }) }; };
const camera = { position: { x: 0, z: 5 } };

describe('les deux postes de couture', () => {
  const paper = () => new Proxy({}, { get: (t, k) => t[k] ?? (() => ({ addColorStop() {} })), set: (t, k, v) => { t[k] = v; return true; } });
  const open = () => { const scene = new Scene(), shop = createHaberdashery(scene, dummies()); shop.layout('tenue', 0, camera, 1); shop.animate(0); return { scene, shop, find: (name) => scene.getObjectByName(name), seen: (name) => { for (let o = scene.getObjectByName(name); o; o = o.parent) if (!o.visible) return false; return Boolean(scene.getObjectByName(name)); } }; };
  beforeAll(() => vi.stubGlobal('document', { createElement: () => ({ getContext: paper }) })); afterAll(() => vi.unstubAllGlobals());
  it('les bobines sont là dès l’ouverture, les outils non', () => { const { shop, find } = open(); expect(shop.spools.map((s) => s.part)).toEqual(['corps', 'second', 'bas']); expect(find('machine_corps')).toBeUndefined(); expect(find('boite')).toBeUndefined(); });
  it('les outils restent cachés tant qu’ils ne sont pas prêts', () => { const t = open(); t.shop.furnish(); t.shop.animate(1); expect(t.find('machine_corps')).toBeDefined(); expect(t.seen('machine_corps')).toBe(false); expect(t.seen('boite')).toBe(false); });
  it('derrière le rideau, ils sont posés d’un coup', () => { const t = open(); t.shop.furnish(); t.shop.land(false); expect(t.seen('machine_corps')).toBe(true); expect(t.find('Établi').scale.x).toBe(1); expect(t.find('de').scale.x).toBeCloseTo(0.35); });
  it('sous les yeux du visiteur, ils se posent l’un après l’autre, puis ne bougent plus', () => {
    const t = open(); t.shop.furnish(); t.shop.animate(10); t.shop.land(true); t.shop.animate(10); expect(t.find('Établi').scale.x).toBeLessThan(0.01);
    t.shop.animate(10.5); const [early, late] = ['boite', 'fer'].map((n) => { let o = t.find(n); while (o.parent.name !== 'Outils') o = o.parent; return o.scale.x; }); expect(early).toBeGreaterThan(late);
    t.shop.animate(14); expect(t.find('Établi').scale.x).toBe(1); expect(t.find('de').scale.x).toBeCloseTo(0.35); expect(t.find('fer').scale.x).toBeCloseTo(0.92);
  });
  it('le rendu réaliste sait que la salle a changé', () => { const { shop } = open(), before = shop.staging; shop.furnish(); shop.land(false); expect(shop.staging).not.toBe(before); });
  it('une photo prise pendant la pose montre les outils en place, et jamais ceux qui ne sont pas prêts', () => {
    const t = open(); t.shop.furnish(); t.shop.rush(); expect(t.seen('boite')).toBe(false); t.shop.animate(5); t.shop.land(true); t.shop.animate(5.2); t.shop.rush(); expect(t.find('Établi').scale.x).toBe(1); expect(t.find('fer').scale.x).toBeCloseTo(0.92);
    const { staging } = t.shop; t.shop.animate(5.3); expect(t.find('Établi').scale.x).toBe(1); expect(t.shop.staging).toBe(staging);
  });
  it('meubler deux fois ne double rien', () => { const { scene, shop } = open(); shop.furnish(); shop.furnish(); let n = 0; scene.traverse((o) => { if (o.name === 'machine_corps') n += 1; }); expect(n).toBe(1); });
});

describe('arrivée du décor', () => {
  /** Un atelier de poche. `net` : comment répond chaque téléchargement. */
  async function room({ net = [async () => 'décor'], quiet = () => true, shown = () => true, here = false, broken = false } = {}) {
    const log = [], state = { quiet, shown, up: 0 }; let asked = 0;
    const decor = createDecor({
      stock: { get decorated() { return here; }, hurryDecor: () => log.push('presse'), curtainUp: () => { state.up += 1; }, decor: () => { log.push('demande'); return net[Math.min(asked++, net.length - 1)](); } }, props: { add: async (file) => { log.push(`ouvre ${file}`); if (broken) throw new Error('illisible'); } },
      stage: { furnish: () => { log.push('meuble'); return ['table', 'établi']; }, land: (soft) => log.push(soft ? 'pose' : 'posé') }, hoop: { furnish: () => 'raclette' },
      compile: async (o) => { log.push(`prépare ${o}`); }, quiet: () => state.quiet(), shown: () => state.shown(), rest: () => new Promise((r) => { setTimeout(r, 1); }),
    });
    await decor.open();
    return { decor, log, state };
  }
  const DONE = ['demande', 'ouvre décor', 'meuble', 'prépare table', 'prépare établi', 'prépare raclette', 'pose'], soon = (ms = 15) => new Promise((r) => { setTimeout(r, ms); });
  it('prépare tout avant de montrer', async () => { const { decor, log } = await room(); await decor.place(); expect(log).toEqual(DONE); });
  it('le rideau levé, le décor laisse plus de place aux pièces choisies', async () => {
    for (const here of [false, true]) { const { decor, state } = await room({ here }); expect(state.up).toBe(0); const placed = decor.place(); expect(state.up).toBe(1); await placed; }
  });
  it('ne se fait qu’une fois', async () => { const { decor, log } = await room(); await Promise.all([decor.place(), decor.place()]); await decor.place(); expect(log).toEqual(DONE); });
  it('attend que la tenue soit tissée avant tout calcul', async () => {
    const { decor, log, state } = await room({ quiet: () => false }), placed = decor.place(); await soon(); expect(log).toEqual(['demande']);
    state.quiet = () => true; await placed; expect(log).toEqual(DONE);
  });
  it('une transition commencée pendant la préparation retarde la pose', async () => {
    let calls = 0; const { decor, log, state } = await room({ quiet: () => ++calls === 1 }), placed = decor.place(); await soon(); expect(log.at(-1)).toBe('prépare raclette');
    state.quiet = () => true; await placed; expect(log).toEqual(DONE);
  });
  it('pendant la visite de la maison, il est posé sans se faire voir', async () => { const { decor, log } = await room({ shown: () => false }); await decor.place(); expect(log.at(-1)).toBe('posé'); });
  it('la table lumineuse a ses ciseaux sans attendre, et ils ne s’ouvrent qu’une fois', async () => {
    const { decor, log, state } = await room({ quiet: () => false }), placed = decor.place(); await decor.awaited(); expect(log).toEqual(['demande', 'presse', 'ouvre décor']);
    state.quiet = () => true; await placed; expect(log).toEqual(['demande', 'presse', ...DONE.slice(1)]);
  });
  it('déjà arrivé à l’ouverture, il est posé derrière le rideau, sans attendre un calme que rien n’amènerait', async () => {
    const { decor, log } = await room({ here: true, quiet: () => false }); expect(log).toEqual([...DONE.slice(0, -1), 'posé']); await decor.place(); expect(log).toHaveLength(DONE.length);
  });
  it('pas encore arrivé, il ne retient pas l’ouverture', async () => { const { log } = await room(); expect(log).toEqual([]); });
  it('abîmé, il n’empêche pas d’ouvrir', async () => { const { decor, log } = await room({ here: true, broken: true }); expect(log).toEqual(['demande', 'ouvre décor']); await expect(decor.place()).rejects.toThrow('illisible'); });
  it('perdu en route, il se redemande', async () => {
    const { decor, log } = await room({ net: [async () => { throw new Error('réseau'); }, async () => 'décor'] }); await expect(decor.place()).rejects.toThrow('réseau'); await expect(decor.place()).resolves.toBeUndefined(); expect(log).toEqual(['demande', ...DONE]);
  });
});

describe('une seule fois', () => {
  it('garde le résultat, mais pas un échec', async () => {
    const make = vi.fn().mockRejectedValueOnce(new Error('non')).mockResolvedValue(7), get = once(make);
    await expect(get()).rejects.toThrow('non'); expect(await get()).toBe(7); expect(await get()).toBe(7); expect(make).toHaveBeenCalledTimes(2);
  });
});
