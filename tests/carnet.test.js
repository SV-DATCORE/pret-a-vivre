// Le carnet : des pages, leurs versions, et les tenues nées d'un dessin qu'il garde entières.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MODELS } from '../src/garment/models.js';
import { createStore, INITIAL } from '../src/state.js';
import { createImported } from '../src/studio/importees.js';
import { createCuts } from '../src/vestiaire/coupes.js';
import { soundGeo } from '../src/vestiaire/coupe-fichiers.js';
import { cleanCreation, creationOf, nameFor } from '../src/vestiaire/creation.js';
import { createVestiaire, DRAFT, VERSIONS } from '../src/vestiaire/index.js';
import { encodeLink } from '../src/vestiaire/lien.js';
import { cleanNote, lastOf, newPage, putBack, readPage, thumbOf, whereIs, withoutVersion, withVersion } from '../src/vestiaire/pages.js';
import { cutFrom, enrollCut, isDrawn, modelFrom, newDrawn, readCut } from '../src/vestiaire/patron.js';
import { modelOf } from '../src/dessin/registre.js';
import { coudre, moule } from '../src/dessin/couture.js';
import { tailler } from '../src/dessin/fiche.js';
import { propose } from '../src/dessin/reperes.js';
import { parseGeometry, writeGeometry } from '../src/core/geometry.js';
import { HIGH, maskOf, SHAPES, WIDE } from './dessins.js';
import { geo, read } from './outils.js';

const mine = creationOf(INITIAL), known = new Set(Object.keys(MODELS));
afterEach(() => { for (const type of Object.keys(MODELS)) if (!known.has(type)) delete MODELS[type]; });
const toiles = read('src/assets/toiles.bin'), mask = maskOf(SHAPES.epaules), fiche = tailler({ ...propose(mask, WIDE, HIGH), mask, w: WIDE, h: HIGH });
const made = { ...coudre(fiche, { toiles, body: moule(geo.body.figure) }), fiche, teintes: ['#c4172c', '#223355'], bas: null }, images = { feuille: 'feuille', vignette: 'data:vignette', planche: 'planche' }, model = modelOf(made, images);
const A = 'dessin-aaaaaaaa', B = 'dessin-bbbbbbbb', piece = (more) => ({ geo: { position: 1 }, model, bas: null, coupe: { wide: 3 }, recette: { image: 'photo' }, suite: null, ...more });
const drawnOn = (type) => ({ ...mine, design: { ...mine.design, type, corps: 'emeraude' } });

describe('fiche d’une tenue dessinée', () => {
  it('se garde et se relit sans rien perdre d’utile', () => {
    const cut = cutFrom(model), back = readCut(A, JSON.parse(JSON.stringify(cut)));
    expect(back).toEqual(cut); expect(modelFrom(back, images)).toEqual(model);
  });
  it('refuse une fiche abîmée, un nom piégé ou une couleur inventée', () => {
    const cut = cutFrom(model);
    ['robe', 'dessin-1', '__proto__', 'dessin-<b>xxxxx', null].forEach((type) => expect(readCut(type, cut)).toBeNull());
    [null, [], {}, { ...cut, toile: 'constructor' }, { ...cut, hem: 1e9 }, { ...cut, teintes: [] }, { ...cut, teintes: [{ hex: 'red', fil: 'garance' }] }, { ...cut, teintes: [{ hex: '#ffffff', fil: 'x' }] }].forEach((raw) => expect(readCut(A, raw)).toBeNull());
    expect(readCut(A, { ...cut, zones: { ...cut.zones, poche: { at: [0, 0], width: 1 }, dos: { at: ['a', 2], width: 1 } } }).zones).not.toHaveProperty('poche');
    expect(readCut(A, { ...cut, label: '<b>\u0000x</b>', detail: 7 })).toMatchObject({ detail: '' });
  });
  it('donne un nom durable, jamais deux fois le même', () => { const names = Array.from({ length: 200 }, newDrawn); expect(names.every(isDrawn)).toBe(true); expect(new Set(names).size).toBe(200); });
  it('rend la création lisible une fois inscrite, sans toucher à une tenue déjà portée', () => {
    expect(cleanCreation(drawnOn(A))).toBeNull();
    enrollCut(A, readCut(A, cutFrom(model))); expect(cleanCreation(drawnOn(A)).design.type).toBe(A);
    const worn = MODELS[A]; enrollCut(A, { ...cutFrom(model), label: 'autre' }); expect(MODELS[A]).toBe(worn);
    expect(nameFor(drawnOn(A), [])).toBe('Robe dessinée émeraude');
  });
  it('ne voyage pas dans un lien, et le dit', async () => { enrollCut(A, cutFrom(model)); await expect(encodeLink(drawnOn(A))).rejects.toThrow(/carnet/); });
});

describe('pages', () => {
  const version = (id, corps, date = 1) => ({ id, date, creation: { ...mine, design: { ...mine.design, corps } }, file: null, mark: '', photo: null });
  const page = newPage({ id: 'p', name: 'Robe', version: version('a', 'garance', 5) });
  it('numérote les versions sans jamais reprendre un numéro au milieu', () => {
    const three = withVersion(withVersion(page, version('b', 'noir', 6)), version('c', 'ivoire', 7));
    expect(three.versions.map((v) => v.n)).toEqual([1, 2, 3]); expect(three.date).toBe(7);
    const less = withoutVersion(three, 'b'); expect(less.versions.map((v) => v.n)).toEqual([1, 3]); expect(withVersion(less, version('d', 'encre')).versions.at(-1).n).toBe(4);
    expect(putBack(less, three.versions[1])).toEqual({ ...three }); expect(putBack(three, three.versions[1])).toBe(three);
    expect(withoutVersion(page, 'a')).toBeNull(); expect(page.versions).toHaveLength(1);
  });
  it('retrouve une tenue, sur la page en cours d’abord', () => {
    const other = { ...page, id: 'q', date: 99 };
    expect(whereIs([page, other], version('z', 'garance')).page.id).toBe('q'); expect(whereIs([page, other], version('z', 'garance'), 'p').page.id).toBe('p'); expect(whereIs([page], version('z', 'noir'))).toBeNull();
  });
  it('lit une création d’avant le carnet comme une page à une version', () => {
    const old = { id: 'v1', name: 'Pour Léa', date: 9, creation: mine, file: null, mark: '', photo: 'photo' };
    expect(readPage(old)).toEqual({ id: 'v1', name: 'Pour Léa', date: 9, note: '', versions: [{ id: 'v1-1', n: 1, date: 9, creation: mine, file: null, mark: '', photo: 'photo' }] });
  });
  it('écarte une version abîmée sans perdre la page', () => {
    const raw = { ...page, note: `a\u0000\nb${'c'.repeat(900)}`, versions: [{ id: 'x', n: 1, creation: { design: { type: 'cape' } } }, version('b', 'noir'), { ...version('b', 'ivoire') }] }, back = readPage(raw);
    expect(back.versions.map((v) => v.id)).toEqual(['b']); expect(back.note).toMatch(/^a\nbc+$/); expect(back.note.length).toBeLessThanOrEqual(400);
    // Mise de côté, pas jetée : une version que cet atelier ne sait pas lire repart telle quelle, et revient dès qu'il sait.
    expect(back.scelle).toEqual([raw.versions[0]]); expect(readPage(structuredClone(back)).scelle).toEqual([raw.versions[0]]);
    const later = readPage({ ...back, scelle: [version('x', 'or'), 'abîmée', null] }); expect(later.versions.map((v) => v.id).sort()).toEqual(['b', 'x']); expect(later).not.toHaveProperty('scelle');
    expect(withVersion({ ...back, scelle: [{ id: 'x', n: 7 }] }, version('c', 'or')).versions.at(-1).n).toBe(8);
    expect(readPage({ ...page, versions: [] })).toBeNull(); expect(readPage(null)).toBeNull(); expect(cleanNote(4)).toBe('');
  });
});

// Une mémoire d'essai, qui copie ce qu'on lui confie comme le fait le navigateur.
const shelf = (first = []) => {
  const rows = new Map(first.map((r) => [r.id, r])); let tell = () => {};
  return { rows, full: false, watch(fn) { tell = fn; }, other: async (change) => { change(rows); await tell(); }, all: async () => [...rows.values()].map((r) => ({ ...r })), ids: async () => [...rows.keys()], has: async (id) => rows.has(id), get: async (id) => rows.get(id), async put(r) { if (this.full) throw new Error('plein'); rows.set(r.id, { ...r }); }, remove: async (id) => { rows.delete(id); } };
};
const codec = { pack: vi.fn(async ({ geo: own, coupe, recette, model: { feuille, planche, vignette } }) => ({ own, coupe, recette, images: { feuille, planche, vignette } })), unpack: vi.fn(async ({ own, coupe, recette, images: i }) => ({ geo: own, coupe, recette, images: i })) };
function setup({ rows = [], pieces = shelf(), start = 1e12 } = {}) {
  const store = createStore({ ...INITIAL }), memory = shelf(rows), warn = vi.fn(); let clock = start;
  const now = () => (clock += 1000), cuts = createCuts({ memory: pieces, codec, now });
  const carnet = createVestiaire({ store, memory, cuts, warn, delay: 0, now, photo: async () => ({ photo: 'photo', vignette: 'vignette' }), prepare: async (logo) => ({ program: null, logo }), files: { save: async () => 'fichier', open: () => 'blob:x' } });
  return { store, memory, pieces, cuts, carnet, warn, settle: async () => { await new Promise((r) => { setTimeout(r, 5); }); await carnet.idle(); } };
}
/** Coud une tenue dessinée et la porte, comme la table de coupe. */
const sew = (t, type, suite = null) => { MODELS[type] ?? Object.defineProperty(MODELS, type, { configurable: true, enumerable: true, value: { ...model, imported: true } }); t.cuts.hold(type, piece({ suite })); t.store.dispatch('setDesign', { type }); };
const color = (t, id) => t.store.dispatch('setColor', 'corps', id);

describe('versions d’une page', () => {
  it('garder de nouveau ajoute une version à la même page', async () => {
    const t = setup(); await t.carnet.wake(); const first = await t.carnet.keep(); expect(first.fresh).toBe(true);
    color(t, 'noir'); expect(t.carnet.current).toMatchObject({ page: { id: first.page.id }, version: null });
    const second = await t.carnet.keep(); expect(second.fresh).toBe(false); expect(t.carnet.items).toHaveLength(1);
    expect(second.page.versions.map((v) => [v.n, v.creation.design.corps])).toEqual([[1, 'garance'], [2, 'noir']]); expect(t.carnet.current.version.id).toBe(second.version.id);
    color(t, 'garance'); expect(t.carnet.current.version.n).toBe(1); expect((await t.carnet.keep()).already).toBe(true);
  });
  it('ouvre une page neuve pour une tenue de la collection, ou quand on le demande', async () => {
    const t = setup(); await t.carnet.wake(); await t.carnet.keep(); t.store.dispatch('applyExample', 'aube'); expect(t.carnet.current.page).toBeNull();
    await t.carnet.keep(); expect(t.carnet.items).toHaveLength(2); color(t, 'noir'); expect((await t.carnet.keep({ apart: true })).fresh).toBe(true); expect(t.carnet.items).toHaveLength(3);
  });
  it('« Annuler » ramène aussi à la page d’où l’on vient', async () => {
    const t = setup(); await t.carnet.wake(); const { page } = await t.carnet.keep(), before = t.store.get(); t.store.dispatch('applyExample', 'aube'); expect(t.carnet.current.page).toBeNull();
    t.store.dispatch('set', { design: before.design, logo: before.logo, placements: before.placements }); expect(t.carnet.current.page.id).toBe(page.id);
  });
  it('reprend une version précise et range la tenue en cours sur sa page', async () => {
    const t = setup(); await t.carnet.wake(); const { page, version } = await t.carnet.keep(); color(t, 'noir');
    expect(await t.carnet.open(page.id, version.id)).toEqual({ stashed: true, lost: false }); expect(t.store.get().design.corps).toBe('garance');
    expect(t.carnet.items).toHaveLength(1); expect(t.carnet.items[0].versions.map((v) => [v.creation.design.corps, v.photo])).toEqual([['garance', 'photo'], ['noir', 'photo']]);
    await expect(t.carnet.open(page.id, 'perdue')).rejects.toThrow(/carnet/);
  });
  it('retrouve la page en cours à la visite suivante', async () => {
    const t = setup(); await t.carnet.wake(); await t.carnet.keep(); color(t, 'noir'); await t.settle();
    const back = setup({ rows: [...t.memory.rows.values()], start: 2e12 }); expect(await back.carnet.wake()).toBe(true);
    await back.carnet.keep(); expect(back.carnet.items).toHaveLength(1); expect(back.carnet.items[0].versions).toHaveLength(2);
  });
  it('une page pleine le dit, mais met toujours à l’abri la tenue en cours', async () => {
    const versions = Array.from({ length: VERSIONS }, (_, i) => ({ id: `v${i}`, n: i + 1, date: i, creation: { ...mine, design: { ...mine.design, nom: `N${i}` } }, file: null, mark: '' }));
    const t = setup({ rows: [{ id: 'p', name: 'Pleine', date: 3, versions }] }); await t.carnet.wake(); await t.carnet.open('p'); color(t, 'noir');
    await expect(t.carnet.keep()).rejects.toThrow(/nouvelle page/); expect((await t.carnet.open('p', 'v0')).stashed).toBe(true); expect(t.carnet.items).toHaveLength(2); expect(t.carnet.items.find((i) => i.id === 'p').versions).toHaveLength(VERSIONS);
  });
  it('supprime une version et la remet à sa place ; la dernière emporte la page', async () => {
    const t = setup(); await t.carnet.wake(); const { page, version } = await t.carnet.keep(); color(t, 'noir'); const { version: second } = await t.carnet.keep();
    await t.carnet.remove(page.id, version.id); expect(t.carnet.items[0].versions.map((v) => v.n)).toEqual([2]); expect(t.carnet.removed).toMatchObject({ page: { id: page.id }, version: { id: version.id } });
    await t.carnet.remove(page.id, second.id); expect(t.carnet.items).toEqual([]); expect(t.carnet.removed.version).toBeNull();
    await t.carnet.restore(); await t.carnet.restore(); expect(t.carnet.items[0].versions.map((v) => v.id)).toEqual([version.id, second.id]); expect(t.carnet.removed).toBeNull(); expect(await t.carnet.restore()).toBeUndefined();
  });
  it('remet une version même si sa page a disparu dans un autre onglet', async () => {
    const t = setup(); await t.carnet.wake(); const { page, version } = await t.carnet.keep(); color(t, 'noir'); await t.carnet.keep(); await t.carnet.remove(page.id, version.id);
    await t.memory.other((rows) => rows.delete(page.id)); expect(t.carnet.current.page).toBeNull(); await t.carnet.restore(); expect(t.carnet.items[0].versions.map((v) => v.id)).toEqual([version.id]);
  });
  it('garde ce qu’un autre onglet vient d’écrire sur la même page', async () => {
    const t = setup(); await t.carnet.wake(); const { page } = await t.carnet.keep(); color(t, 'noir');
    t.memory.rows.set(page.id, withVersion(t.memory.rows.get(page.id), { ...lastOf(page), id: 'ailleurs', creation: { ...mine, set: 'nuit' } })); // sans que cet onglet en soit prévenu
    await t.carnet.keep(); expect(t.carnet.items[0].versions).toHaveLength(3);
  });
  it('écrit l’un après l’autre des changements faits en même temps', async () => {
    const t = setup(); await t.carnet.wake(); const { page: { id } } = await t.carnet.keep(); color(t, 'or');
    await Promise.all([t.carnet.rename(id, 'Robe du mariage'), t.carnet.note(id, 'Ourlet à reprendre'), t.carnet.keep()]);
    expect(t.carnet.items[0]).toMatchObject({ name: 'Robe du mariage', note: 'Ourlet à reprendre' }); expect(t.carnet.items[0].versions).toHaveLength(2);
    // Une écriture refusée n'arrête pas les suivantes.
    const [lost, fine] = await Promise.allSettled([t.carnet.note('partie', 'x'), t.carnet.note(id, 'y')]); expect([lost.status, fine.status, t.carnet.items[0].note]).toEqual(['rejected', 'fulfilled', 'y']);
  });
  it('dit avec des mots simples ce que l’appareil n’a pas pu écrire', async () => {
    const t = setup(); await t.carnet.wake(); const { page: { id } } = await t.carnet.keep(); t.memory.full = true;
    for (const work of [() => t.carnet.rename(id, 'Autre'), () => t.carnet.note(id, 'Une idée')]) await expect(work()).rejects.toThrow(/plein/);
    expect(t.carnet.items[0]).toMatchObject({ name: 'Robe garance', note: '' }); t.memory.full = false; await t.carnet.note(id, 'Une idée'); expect(t.carnet.items[0].note).toBe('Une idée');
  });
  it('garde une vignette avec chaque tirage, et se contente du tirage quand elle manque', async () => {
    const t = setup(); await t.carnet.wake(); const { version } = await t.carnet.keep(); expect([version.photo, thumbOf(version)]).toEqual(['photo', 'vignette']);
    const back = setup({ rows: [...t.memory.rows.values()] }); await back.carnet.wake(); expect(thumbOf(back.carnet.items[0].versions[0])).toBe('vignette'); expect(thumbOf({ photo: 'seule' })).toBe('seule');
  });
  it('n’efface jamais une version qu’il ne sait pas lire en écrivant sur sa page', async () => {
    const strange = { id: 'demain', n: 2, date: 3, creation: { design: { type: 'cape' } }, photo: 'cape' }, row = { id: 'p', name: 'Robe', date: 5, versions: [{ id: 'v', n: 1, date: 5, creation: mine, file: null, mark: '' }, strange] };
    const t = setup({ rows: [row] }), stored = () => { const { versions, scelle = [] } = t.memory.rows.get('p'); return [...versions, ...scelle].map((v) => v.id); }; await t.carnet.wake();
    await t.carnet.rename('p', 'Autre nom'); await t.carnet.note('p', 'Une idée'); expect(stored()).toEqual(['v', 'demain']); expect(t.memory.rows.get('p').scelle).toEqual([strange]);
    await t.carnet.remove('p'); await t.carnet.restore(); expect(stored()).toEqual(['v', 'demain']);
  });
  it('garde une note, et refuse d’écrire sur une page partie', async () => {
    const t = setup(); await t.carnet.wake(); const { page } = await t.carnet.keep(); await t.carnet.note(page.id, 'Taille à reprendre\nd’un centimètre'); expect(t.memory.rows.get(page.id).note).toBe('Taille à reprendre\nd’un centimètre');
    t.memory.rows.delete(page.id); await expect(t.carnet.note(page.id, 'trop tard')).rejects.toThrow(/carnet/); expect(t.memory.rows.has(page.id)).toBe(false);
  });
});

describe('tenues dessinées dans le carnet', () => {
  it('survivent au rechargement avec leur coupe et leur dessin', async () => {
    const t = setup(); await t.carnet.wake(); sew(t, A); await t.settle(); await t.carnet.keep(); expect(t.pieces.rows.get(A)).toMatchObject({ recette: { image: 'photo' } });
    delete MODELS[A]; const back = setup({ rows: [...t.memory.rows.values()], pieces: t.pieces, start: 2e12 }); expect(await back.carnet.wake()).toBe(true); await back.carnet.idle();
    expect(back.store.get().design.type).toBe(A); expect(back.carnet.items[0].name).toBe('Robe dessinée garance'); expect(back.pieces.rows.has(A)).toBe(true);
    expect(await back.cuts.open(A)).toMatchObject({ recette: { image: 'photo' }, images });
  });
  it('n’écrit la coupe qu’une fois, quel que soit le nombre de versions', async () => {
    codec.pack.mockClear(); const t = setup(); await t.carnet.wake(); sew(t, A); await t.carnet.keep(); color(t, 'noir'); await t.settle(); await t.carnet.keep(); expect(codec.pack).toHaveBeenCalledTimes(1); expect(t.carnet.items[0].versions).toHaveLength(2);
  });
  it('un nouveau dessin ouvre une page, une coupe retouchée reste sur la sienne', async () => {
    const t = setup(); await t.carnet.wake(); await t.carnet.keep(); sew(t, A); expect(t.carnet.current.page).toBeNull();
    const { page } = await t.carnet.keep(); sew(t, B, A); expect(t.carnet.current.page.id).toBe(page.id); await t.carnet.keep(); expect(t.carnet.items).toHaveLength(2);
    // Retouchée depuis une autre tenue, elle retrouve la page de son dessin.
    t.store.dispatch('applyExample', 'aube'); sew(t, 'dessin-cccccccc', B); expect(t.carnet.current.page.id).toBe(page.id);
  });
  it('sans place pour la coupe, la tenue n’est pas gardée à moitié', async () => {
    const t = setup(); await t.carnet.wake(); t.pieces.full = true; sew(t, A); await t.settle(); expect(t.warn).toHaveBeenCalledTimes(1); await expect(t.carnet.keep()).rejects.toThrow(/espace/); expect(t.carnet.items).toEqual([]);
    t.pieces.full = false; await t.carnet.keep(); expect(t.pieces.rows.has(A)).toBe(true);
  });
  it('au réveil, jette les coupes que plus rien ne porte, après un jour de grâce', async () => {
    const C = 'dessin-cccccccc', D = 'dessin-dddddddd', E = 'dessin-eeeeeeee', day = 864e5, pieces = shelf([{ id: A, date: 1 }, { id: B, date: 2e12 - 1000 }, { id: C, date: 1 }, { id: D, date: 1 }, { id: E, date: 1 }]);
    const drawn = (id, type) => ({ id, n: 1, date: 1, creation: drawnOn(type), patron: cutFrom(model), file: null, mark: '' }), row = { id: 'p', name: 'x', date: 1, versions: [drawn('v', A), { ...drawn('w', D), patron: { toile: 'inconnue' } }] };
    // Une page entière que cet atelier ne sait pas lire porte encore sa coupe.
    const strange = { id: 'q', name: 'y', date: 1, versions: [{ ...drawn('z', E), patron: null }] }, visit = async (start) => { const t = setup({ rows: [row, strange, { id: DRAFT, creation: 4 }], pieces, start }); await t.carnet.wake(); await t.carnet.idle(); return [...pieces.rows.keys()]; };
    expect(await visit(2e12)).toEqual([A, B, C, D, E]); expect(await visit(2e12 + day / 2)).toEqual([A, B, C, D, E]); expect(await visit(2e12 + 1.5 * day)).toEqual([A, B, D, E]);
  });
  it('une coupe de nouveau portée n’est plus à jeter', async () => {
    const pieces = shelf([{ id: A, date: 1 }]), cuts = (now) => createCuts({ memory: pieces, codec, now: () => now }), day = 864e5;
    await cuts(2e12).sweep(new Set()); await cuts(2e12 + day / 2).sweep(new Set([A])); await cuts(2e12 + 2 * day).sweep(new Set()); expect(pieces.rows.has(A)).toBe(true);
  });
  it('s’aperçoit qu’un autre onglet a jeté la coupe', async () => { const t = setup(); t.cuts.hold(A, piece()); await t.cuts.save(A); t.pieces.rows.delete(A); await expect(t.cuts.save(A)).rejects.toThrow(/mémoire/); });
  it('dit qu’une coupe effacée est perdue', async () => { const t = setup(); await expect(t.cuts.open(A)).rejects.toThrow(/mémoire/); await expect(t.cuts.save(A)).rejects.toThrow(/mémoire/); t.cuts.hold(A, piece()); t.cuts.forget(A); await expect(t.cuts.open(A)).rejects.toThrow(/mémoire/); });
});

describe('coupe rangée', () => {
  it('revient point pour point', () => { const back = parseGeometry(writeGeometry({ geo: made.geo, coupe: { plat: made.plat } }).buffer); expect(back.geo.position).toEqual(made.geo.position); expect(back.coupe.plat.at).toEqual(made.plat.at); expect(soundGeo(back.geo)).toBe(true); });
  it('ne donne jamais une coupe abîmée à la carte graphique', () => {
    const wrong = (key, value, at = 0) => { const copy = made.geo[key].slice(); copy[at] = value; return { ...made.geo, [key]: copy }; };
    [null, {}, wrong('index', 1e6), wrong('simIndex', 1e6), wrong('simTris', 1e6), wrong('position', NaN), { ...made.geo, uv: made.geo.uv.slice(2) }, { ...made.geo, position: made.geo.position.slice(1) }].forEach((bad) => expect(soundGeo(bad)).toBe(false));
  });
});

describe('tenues que porte l’atelier', () => {
  function studio(saved = []) {
    const garments = {}, dropped = [], cuts = { hold: vi.fn(), holds: (type) => saved.includes(type), forget: vi.fn(), open: vi.fn(async (type) => ({ geo: { back: type }, images, coupe: { wide: 9 }, recette: { image: type } })) };
    const s = { geo: { garments: {} }, garments, cuts, open(type) { Object.defineProperty(garments, type, { configurable: true, enumerable: false, get() { const own = { type, dispose: () => dropped.push(type) }; Object.defineProperty(garments, type, { configurable: true, enumerable: true, value: own }); return own; } }); } };
    const imported = createImported(s), add = (type) => { imported.add(piece({ type, geo: { n: type } })); imported.keep(type); return garments[type]; };
    return { ...s, imported, add, dropped };
  }
  const names = ['a', 'b', 'c', 'd', 'e'].map((x) => `dessin-${x.repeat(8)}`);
  it('confie chaque tenue à la mémoire et n’en garde que trois', () => {
    const s = studio(names); names.forEach(s.add); expect(s.cuts.hold).toHaveBeenCalledTimes(5); expect(names.map((n) => s.imported.missing(n))).toEqual([true, true, false, false, false]);
    expect(MODELS[names[0]].feuille).toBeUndefined(); expect(MODELS[names[0]].label).toBe('Votre robe'); expect(s.dropped).toEqual(names.slice(0, 4)); expect(s.imported.missing('robe')).toBe(false);
  });
  it('sans mémoire, une ancienne renvoie à une plus récente', () => {
    const s = studio(); names.forEach(s.add); expect(s.cuts.forget.mock.calls.map(([n]) => n)).toEqual(names.slice(0, 2)); expect(s.imported.missing(names[0])).toBe(false); expect(s.geo.garments[names[0]]).toEqual({ n: names[2] }); expect(s.garments[names[0]].type).toBe(names[2]);
  });
  it('va rechercher une tenue rangée, une seule fois', async () => {
    const s = studio(names); names.forEach(s.add); await Promise.all([s.imported.bring(names[0]), s.imported.bring(names[0])]); expect(s.cuts.open).toHaveBeenCalledTimes(1);
    expect(s.imported.missing(names[0])).toBe(false); expect(MODELS[names[0]]).toMatchObject({ ...images, imported: true }); expect(s.geo.garments[names[0]]).toEqual({ back: names[0] }); expect(s.imported.kept(names[0])).toMatchObject({ coupe: { wide: 9 }, recette: { image: names[0] } });
    await s.imported.bring('robe'); s.cuts.open.mockRejectedValueOnce(new Error('perdue')); await expect(s.imported.bring(names[1])).rejects.toThrow('perdue'); await s.imported.bring(names[1]); expect(s.imported.missing(names[1])).toBe(false);
  });
  it('ne range jamais celle que porte le mannequin', async () => {
    const s = studio(names); names.forEach((n) => enrollCut(n, cutFrom(model))); names.slice(0, 3).forEach(s.add); s.imported.guard(() => s.garments[names[2]]); const worn = s.garments[names[2]];
    for (const n of [names[3], names[4], names[0]]) await s.imported.bring(n);
    expect(s.garments[names[2]]).toBe(worn); expect(s.dropped).not.toContain(names[2]); expect(names.filter((n) => !s.imported.missing(n))).toHaveLength(3);
  });
});
