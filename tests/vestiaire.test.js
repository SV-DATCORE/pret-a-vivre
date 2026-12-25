// Garder une création sur l'appareil, et l'envoyer dans un lien.
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { PASSAGES } from '../src/collection.js';
import { actions, createStore, INITIAL } from '../src/state.js';
import { cleanCreation, creationOf, nameFor, sameCreation } from '../src/vestiaire/creation.js';
import { enlarge, packArt, unpackArt } from '../src/vestiaire/griffe.js';
import { codeIn, decodeLink, encodeLink, LONGEST } from '../src/vestiaire/lien.js';
import { sendLink } from '../src/vestiaire/envoi.js';
import { createVestiaire, DRAFT, LIMIT } from '../src/vestiaire/index.js';

const mine = creationOf(INITIAL);
const disc = (size = 320, colors = 2) => {
  const labels = new Uint8Array(size * size), c = size / 2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const d = Math.hypot(x - c, y - c) / c; if (d < .9) labels[y * size + x] = d < .4 ? colors : 1; }
  return { labels, size, palette: Array.from({ length: colors }, (_, i) => `#${(i * 40 + 16).toString(16).padStart(2, '0')}1020`) };
};
const noise = (size = 320) => { let s = 7; return { size, palette: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666'], labels: Uint8Array.from({ length: size * size }, () => { s = (s * 16807) % 2147483647; return s % 7; }) }; };
const seal = (bytes) => `1${deflateRawSync(bytes).toString('base64url')}`;
const opened = (code) => inflateRawSync(Buffer.from(code.slice(1), 'base64url')).toString('latin1');
const letter = (value) => { const text = new TextEncoder().encode(JSON.stringify(value)); return Uint8Array.from([text.length >> 8, text.length & 255, ...text]); };

describe('création relue', () => {
  it('rend telle quelle une création de l’atelier', () => {
    PASSAGES.forEach(({ design, logo }) => { const made = { ...mine, design, logo }; expect(cleanCreation(JSON.parse(JSON.stringify(made)))).toEqual(made); });
  });
  it('garde les logos posés à la main et leurs places de réserve', () => {
    const spot = { at: [.3, .7], width: .09, angle: 12, sheet: 'hauts', others: { robe: { at: [.4, .8], width: .05, angle: 0, sheet: 'robe' } } };
    const made = { ...mine, design: { ...PASSAGES[1].design, zones: ['coeur', 'libre-1'] }, placements: { 'libre-1': spot } };
    expect(cleanCreation(made).placements).toEqual({ 'libre-1': spot });
  });
  it('refuse une pièce inconnue, même au nom piégé', () => {
    ['dessin', 'constructor', '__proto__', 'toString', undefined, 3].forEach((type) => expect(cleanCreation({ ...mine, design: { ...mine.design, type } })).toBeNull());
    [null, 'robe', [], { design: null }].forEach((raw) => expect(cleanCreation(raw)).toBeNull());
  });
  it('remplace chaque réglage inconnu et ne laisse passer aucun champ en plus', () => {
    const made = cleanCreation({ ...mine, set: 'constructor', mannequin: '<b>', silhouette: 'x', step: 'logo', design: { ...mine.design, corps: 'url(x)', motif: '__proto__', numero: '12345', nom: '<img src=x>', zones: ['coeur', 'coeur', 'poche', 'libre-9999'], autre: 1 } });
    expect(Object.keys(made).sort()).toEqual(Object.keys(mine).sort());
    expect(Object.keys(made.design).sort()).toEqual(Object.keys(mine.design).sort());
    expect(made).toMatchObject({ set: INITIAL.set, mannequin: INITIAL.mannequin, silhouette: INITIAL.silhouette });
    expect(made.design).toMatchObject({ motif: 'uni', numero: '12', nom: 'IMG SRCX', zones: ['coeur'] });
    expect(made.design.corps).toBe(mine.design.corps);
  });
  it('écarte les places et les mesures impossibles', () => {
    const zones = ['libre-1', 'libre-2', 'libre-3'], design = { ...PASSAGES[1].design, zones };
    const made = cleanCreation({ ...mine, design, placements: { 'libre-1': { at: [NaN, 1], width: .1, angle: 0 }, 'libre-2': { at: [.2, .7], width: 1e9, angle: 1e9 }, 'libre-3': { at: 'x' }, ailleurs: { at: [.2, .7], width: .1, angle: 0 } } });
    expect(Object.keys(made.placements)).toEqual(['libre-2']);
    expect(made.placements['libre-2'].width).toBeLessThanOrEqual(.5); expect(Math.abs(made.placements['libre-2'].angle)).toBeLessThanOrEqual(180);
  });
  it('n’accepte jamais l’adresse d’une image', () => {
    expect(cleanCreation({ ...mine, logo: { kind: 'fichier', src: 'https://exemple.test/x.png', vector: true } }).logo).toEqual({ kind: 'fichier' });
    expect(cleanCreation({ ...mine, logo: { kind: 'demo', id: 'constructor' } }).logo).toEqual(INITIAL.logo);
    expect(cleanCreation({ ...mine, logo: { kind: 'texte', text: `a\u0000b${'c'.repeat(90)}`, font: 'x', color: 'red' } }).logo).toEqual(INITIAL.logo);
    expect(cleanCreation({ ...mine, logo: { kind: 'texte', text: 'Maison Léa', font: 'Graduate', color: '#e2382d' } }).logo).toEqual({ kind: 'texte', text: 'Maison Léa', font: 'Graduate', color: '#e2382d' });
  });
  it('nomme une création d’après sa pièce et sa couleur, sans doublon', () => {
    expect(nameFor(mine, [])).toBe('Robe garance');
    expect(nameFor(mine, ['Robe garance', 'Robe garance 2'])).toBe('Robe garance 3');
  });
  it('reconnaît deux créations pareilles', () => {
    expect(sameCreation(mine, JSON.parse(JSON.stringify(mine)))).toBe(true);
    expect(sameCreation(mine, { ...mine, set: 'nuit' })).toBe(false);
  });
});

describe('griffe dans un lien', () => {
  it('revient point pour point', () => {
    const art = disc(), back = unpackArt(packArt(art, 320));
    expect(back.size).toBe(320); expect(back.palette).toEqual(art.palette); expect(back.labels).toEqual(art.labels);
  });
  it('se réduit sans changer de forme', () => {
    const { size, labels } = unpackArt(packArt(disc(), 128)), filled = labels.reduce((n, v) => n + (v > 0), 0) / (128 * 128);
    expect(size).toBe(128); expect(filled).toBeCloseTo(Math.PI * .81 / 4, 1);
  });
  it('refuse des données abîmées', () => {
    const good = packArt(disc(), 128);
    [new Uint8Array(0), good.slice(0, 40), Uint8Array.from([9, ...good.slice(1)]), Uint8Array.from([good[0], 200, ...good.slice(2)])].forEach((bytes) => expect(() => unpackArt(bytes)).toThrow());
    expect(() => unpackArt(good.map((v, i) => (i === good.length - 1 ? 77 : v)))).toThrow();
  });
  it('s’agrandit avec un bord net et doux', () => {
    const { data, size } = enlarge(disc(), 640), alpha = (x, y) => data[(y * size + x) * 4 + 3];
    expect(size).toBe(640); expect(alpha(2, 2)).toBe(0); expect(alpha(320, 320)).toBe(255);
    const edge = data.filter((v, i) => i % 4 === 3 && v > 0 && v < 255).length;
    expect(edge).toBeGreaterThan(400); expect(edge).toBeLessThan(9000);
  });
});

describe('lien de partage', () => {
  it('rend la même création, sans serveur', async () => {
    for (const { design, logo } of PASSAGES) {
      const made = { ...mine, design, logo }, code = await encodeLink(made);
      expect(code).toMatch(/^[\w-]+$/); expect(code.length).toBeLessThan(700);
      expect((await decodeLink(code)).creation).toEqual(made);
    }
  });
  it('emporte un logo importé, et reste d’une longueur raisonnable', async () => {
    const art = disc(), made = { ...mine, logo: { kind: 'fichier', src: 'blob:prive' } }, code = await encodeLink(made, art), back = await decodeLink(code);
    expect(code.length).toBeLessThan(4000); expect(back.creation.logo).toEqual({ kind: 'fichier' }); expect(back.art.labels).toEqual(art.labels);
  });
  it('n’emporte pas l’adresse privée du fichier', async () => {
    const code = await encodeLink({ ...mine, logo: { kind: 'fichier', src: 'blob:prive', nom: 'secret.png' } }, disc());
    // Le contenu brut du lien, avant toute relecture : decodeLink le nettoierait.
    expect(opened(code)).toContain('"kind":"fichier"'); expect(opened(code)).not.toMatch(/prive|secret/);
  });
  it('prévient quand le logo est trop détaillé', async () => {
    await expect(encodeLink({ ...mine, logo: { kind: 'fichier', src: 'blob:x' } }, noise())).rejects.toThrow(/trop détaillé/);
  });
  it('se lit dans une adresse', () => {
    expect(codeIn('#creation=1abc')).toBe('1abc'); expect(codeIn('#tenue')).toBeNull(); expect(codeIn('')).toBeNull(); expect(codeIn('#creation=')).toBe('');
  });
  it('refuse un lien coupé, abîmé, trop long ou d’une autre version', async () => {
    const code = await encodeLink(mine);
    for (const bad of ['', '1', code.slice(0, 40), `2${code.slice(1)}`, `${code}%3C`, `1${'A'.repeat(LONGEST)}`, seal(letter({ v: 1 })), seal(letter([])), seal(Uint8Array.from([255, 255, 1])), '1<script>']) {
      await expect(decodeLink(bad), bad.slice(0, 20)).rejects.toThrow(/lien/i);
    }
  });
  it('n’ouvre pas un lien piégé qui gonfle une fois décompressé', async () => {
    // Une vraie création, suivie de remplissage : seule la limite de taille peut la refuser.
    const padded = (n) => { const start = letter(mine), all = new Uint8Array(start.length + n); all.set(start); return seal(all); };
    expect((await decodeLink(padded(1000))).creation).toEqual(mine);
    const bomb = padded(6e6), start = performance.now(); expect(bomb.length).toBeLessThan(LONGEST);
    await expect(decodeLink(bomb)).rejects.toThrow(/lien/i);
    expect(performance.now() - start).toBeLessThan(1500);
  });
  it('refuse un logo annoncé mais absent', async () => {
    await expect(decodeLink(seal(letter({ ...mine, logo: { kind: 'fichier' } })))).rejects.toThrow(/lien/i);
  });
});

describe('logos libres', () => {
  it('prend le premier numéro disponible, même après un lien qui en porte de très grands', () => {
    const base = { ...INITIAL, design: { ...PASSAGES[1].design, zones: ['libre-999', 'coeur'] }, placements: {} };
    const once = actions.addLogo(base, [0, 0.4]), twice = actions.addLogo(once, [0.1, 0.4]);
    expect(once.logoId).toBe('libre-1'); expect(twice.logoId).toBe('libre-2'); expect(cleanCreation(creationOf(twice)).design.zones).toEqual(['libre-999', 'coeur', 'libre-1', 'libre-2']);
  });
});

describe('envoi du lien', () => {
  const no = (name) => async () => { throw Object.assign(new Error(name), { name }); };
  it('prend la feuille de partage du téléphone, puis le presse-papiers, puis montre le lien', async () => {
    const writeText = vi.fn(async () => {}), share = vi.fn(async () => {});
    expect(await sendLink('u', { phone: true, device: { share, clipboard: { writeText } } })).toBe('envoye'); expect(writeText).not.toHaveBeenCalled();
    expect(await sendLink('u', { phone: false, device: { share, clipboard: { writeText } } })).toBe('copie'); expect(share).toHaveBeenCalledTimes(1);
    expect(await sendLink('u', { phone: true, device: { share: no('AbortError'), clipboard: { writeText } } })).toBe('montre');
    expect(await sendLink('u', { phone: true, device: { share: no('NotAllowedError'), clipboard: { writeText } } })).toBe('copie');
    expect(await sendLink('u', { phone: true, device: {} })).toBe('montre');
  });
});

// Une mémoire d'essai, qui copie ce qu'on lui confie comme le fait le navigateur.
function memoryOf(first = [], { broken = false } = {}) {
  const rows = new Map(first.map((r) => [r.id, r])), check = () => { if (broken) throw new Error('fermée'); };
  let tell = () => {};
  return { rows, full: false, watch(fn) { tell = fn; }, other: async (change) => { change(rows); await tell(); }, all: async () => { check(); return [...rows.values()].map((r) => ({ ...r })); }, put: async function put(r) { check(); if (this.full) throw new Error('plein'); rows.set(r.id, { ...r }); }, remove: async (id) => { check(); rows.delete(id); } };
}
const art = disc(), worn = (page) => page.versions.at(-1).creation;
function setup({ rows = [], broken = false } = {}) {
  const store = createStore({ ...INITIAL }), memory = memoryOf(rows, { broken }), warn = vi.fn();
  let clock = 1e12;
  const vestiaire = createVestiaire({
    store, memory, warn, delay: 0, now: () => (clock += 1000), cuts: { parent: () => undefined, save: async () => {}, sweep: async () => {} },
    photo: async () => ({ photo: 'photo', vignette: 'vignette' }), prepare: vi.fn(async (logo) => { if (logo.src === 'blob:casse') throw new Error('illisible'); return { program: art, logo }; }),
    files: { save: async (logo) => `fichier de ${logo.src}`, open: (file) => `blob:${file}`, paint: async () => 'dessin' },
  });
  const settle = async () => { await new Promise((r) => setTimeout(r, 5)); await vestiaire.idle(); };
  return { store, memory, vestiaire, settle, warn };
}

describe('vestiaire', () => {
  it('retient la création en cours et la rend au retour', async () => {
    const t = setup(); await t.vestiaire.wake();
    t.store.dispatch('setDesign', { type: 'tunique' }); t.store.dispatch('setColor', 'corps', 'emeraude'); await t.settle();
    const back = setup({ rows: [...t.memory.rows.values()] }); expect(await back.vestiaire.wake()).toBe(true);
    expect(creationOf(back.store.get())).toEqual(creationOf(t.store.get())); expect(back.vestiaire.items).toEqual([]);
  });
  it('une pièce ou un corps qui ne se charge pas ne remplace rien dans la mémoire', async () => {
    const worn = { ...mine, silhouette: 'ronde', design: { ...mine.design, type: 'chemise', bottom: 'crayon' } }, row = { id: DRAFT, date: 5, creation: worn, file: null };
    const t = setup({ rows: [row] }); expect(await t.vestiaire.wake()).toBe(true); await t.settle();
    t.store.dispatch('refuse', 'bottom', 'crayon', 'trousers'); t.store.dispatch('withdraw', 'elancee'); await t.settle();
    expect(t.store.get()).toMatchObject({ silhouette: 'elancee', design: { bottom: 'trousers' } });
    expect(t.memory.rows.get(DRAFT).creation).toMatchObject({ silhouette: 'ronde', design: { bottom: 'crayon' } });
  });
  it('n’écrit rien tant que le visiteur n’a rien changé', async () => {
    const t = setup(); expect(await t.vestiaire.wake()).toBe(false); t.store.dispatch('set', { step: 'tenue', sound: false }); await t.settle();
    expect(t.memory.rows.size).toBe(0);
  });
  it('garde le fichier du logo importé et le rouvre', async () => {
    const t = setup(); await t.vestiaire.wake(); t.store.dispatch('set', { logo: { kind: 'fichier', src: 'blob:a', vector: true } }); await t.settle();
    expect(t.memory.rows.get(DRAFT)).toMatchObject({ file: 'fichier de blob:a', creation: { logo: { kind: 'fichier' } } });
    const back = setup({ rows: [...t.memory.rows.values()] }); await back.vestiaire.wake();
    expect(back.store.get().logo).toEqual({ kind: 'fichier', src: 'blob:fichier de blob:a', vector: false });
  });
  it('garde, retrouve, renomme, supprime et remet', async () => {
    const t = setup(); await t.vestiaire.wake(); const { page: kept, version } = await t.vestiaire.keep();
    expect(kept.name).toBe('Robe garance'); expect(version).toMatchObject({ n: 1, photo: 'photo' }); expect(t.vestiaire.items).toHaveLength(1);
    t.store.dispatch('applyExample', 'mariee'); await t.vestiaire.keep(); expect(t.vestiaire.items.map((i) => i.name)).toEqual(['Robe ivoire', 'Robe garance']);
    await t.vestiaire.open(kept.id); expect(creationOf(t.store.get())).toEqual(mine);
    await t.vestiaire.rename(kept.id, `  Pour   Léa ${'x'.repeat(90)}`); expect(t.vestiaire.items.at(-1).name).toMatch(/^Pour Léa x+$/); expect(t.vestiaire.items.at(-1).name.length).toBeLessThanOrEqual(40);
    await t.vestiaire.rename(kept.id, '   '); expect(t.vestiaire.items.at(-1).name).toMatch(/^Pour Léa/);
    await t.vestiaire.remove(kept.id); expect(t.vestiaire.items).toHaveLength(1); expect(t.vestiaire.removed.page.id).toBe(kept.id);
    await t.vestiaire.restore(); expect(t.vestiaire.items.at(-1).id).toBe(kept.id); expect(t.memory.rows.has(kept.id)).toBe(true);
  });
  it('ne garde pas deux fois la même création', async () => {
    const t = setup(); await t.vestiaire.wake(); const first = await t.vestiaire.keep(), second = await t.vestiaire.keep();
    expect(second.version.id).toBe(first.version.id); expect(second.already).toBe(true); expect(t.vestiaire.items).toHaveLength(1);
  });
  it('reprendre une création se compte comme un seul changement', async () => {
    const t = setup(); await t.vestiaire.wake(); const { page: { id } } = await t.vestiaire.keep(); t.store.dispatch('applyExample', 'aube');
    const seen = vi.fn(); t.store.subscribe(seen); await t.vestiaire.open(id); expect(seen).toHaveBeenCalledTimes(1);
  });
  it('ouvre un lien reçu et met de côté la création en cours', async () => {
    const t = setup(); await t.vestiaire.wake(); t.store.dispatch('applyExample', 'aube'); const before = creationOf(t.store.get());
    const code = await encodeLink({ ...mine, set: 'nuit' });
    expect(await t.vestiaire.receive(code)).toEqual({ stashed: true, lost: false });
    expect(t.store.get().set).toBe('nuit'); expect(t.vestiaire.items).toHaveLength(1); expect(worn(t.vestiaire.items[0])).toEqual(before);
  });
  it('n’encombre pas le carnet d’une création jamais touchée ou déjà gardée', async () => {
    const t = setup(); await t.vestiaire.wake(); const code = await encodeLink({ ...mine, set: 'nuit' });
    expect(await t.vestiaire.receive(code)).toEqual({ stashed: false, lost: false }); expect(t.vestiaire.items).toEqual([]);
    await t.vestiaire.keep(); await t.vestiaire.receive(await encodeLink({ ...mine, set: 'craie' })); expect(t.vestiaire.items).toHaveLength(1);
  });
  it('reprendre une création range celle qui n’était pas gardée', async () => {
    const t = setup(); await t.vestiaire.wake(); const { page: { id } } = await t.vestiaire.keep(); t.store.dispatch('applyExample', 'aube'); const mineNow = creationOf(t.store.get());
    expect(await t.vestiaire.open(id)).toEqual({ stashed: true, lost: false });
    expect(t.vestiaire.items).toHaveLength(2); expect(worn(t.vestiaire.items[0])).toEqual(mineNow);
    expect(await t.vestiaire.open(t.vestiaire.items[0].id)).toEqual({ stashed: false, lost: false }); expect(t.vestiaire.items).toHaveLength(2);
  });
  it('des liens ouverts l’un après l’autre ne remplissent pas le carnet, même après un retour', async () => {
    const t = setup(); await t.vestiaire.wake();
    for (const set of ['nuit', 'craie']) expect(await t.vestiaire.receive(await encodeLink({ ...mine, set }))).toEqual({ stashed: false, lost: false });
    await t.settle(); const back = setup({ rows: [...t.memory.rows.values()] }); expect(await back.vestiaire.wake()).toBe(true);
    expect((await back.vestiaire.receive(await encodeLink({ ...mine, set: 'nuit' }))).stashed).toBe(false);
    back.store.dispatch('setColor', 'corps', 'emeraude'); expect((await back.vestiaire.receive(await encodeLink({ ...mine, set: 'craie' }))).stashed).toBe(true);
  });
  it('si la création en cours ne peut pas être rangée, le lien le dit et ne l’efface pas', async () => {
    const t = setup(); await t.vestiaire.wake(); t.store.dispatch('applyExample', 'aube'); await t.settle(); const before = creationOf(t.store.get());
    t.memory.full = true; expect(await t.vestiaire.receive(await encodeLink({ ...mine, set: 'nuit' }))).toEqual({ stashed: false, lost: true });
    t.memory.full = false; await t.settle(); expect(t.memory.rows.get(DRAFT).creation).toEqual(before);
    t.store.dispatch('setColor', 'corps', 'emeraude'); await t.settle(); expect(t.memory.rows.get(DRAFT).creation.set).toBe('nuit');
  });
  it('le carnet plein refuse de garder, mais met toujours à l’abri la création en cours', async () => {
    const rows = Array.from({ length: LIMIT }, (_, i) => ({ id: `n${i}`, name: `N${i}`, date: i, creation: { ...mine, design: { ...mine.design, nom: `N${i}` } }, file: null }));
    const t = setup({ rows }); await t.vestiaire.wake(); t.store.dispatch('applyExample', 'aube');
    await expect(t.vestiaire.keep()).rejects.toThrow(/plein/); expect((await t.vestiaire.open('n3')).stashed).toBe(true); expect(t.vestiaire.items).toHaveLength(LIMIT + 1);
  });
  it('prévient une fois quand la création en cours ne se retient plus', async () => {
    const t = setup(); await t.vestiaire.wake(); expect(t.vestiaire.retained).toBe(true); t.memory.full = true;
    t.store.dispatch('applyExample', 'aube'); await t.settle(); t.store.dispatch('applyExample', 'mariee'); await t.settle();
    expect(t.warn).toHaveBeenCalledTimes(1); expect(t.vestiaire.retained).toBe(false);
    t.memory.full = false; t.store.dispatch('applyExample', 'aube'); await t.settle(); expect(t.vestiaire.retained).toBe(true);
  });
  it('remet les créations supprimées, de la dernière à la première', async () => {
    const t = setup(); await t.vestiaire.wake(); const { page: a } = await t.vestiaire.keep(); t.store.dispatch('applyExample', 'aube'); const { page: b } = await t.vestiaire.keep();
    await t.vestiaire.remove(a.id); await t.vestiaire.remove(b.id); expect(t.vestiaire.removed.page.id).toBe(b.id);
    await t.vestiaire.restore(); expect(t.vestiaire.removed.page.id).toBe(a.id); await t.vestiaire.restore(); expect(t.vestiaire.removed).toBeNull(); expect(t.vestiaire.items).toHaveLength(2);
  });
  it('suit ce qui se passe dans un autre onglet', async () => {
    const t = setup(); await t.vestiaire.wake(); const { page: { id } } = await t.vestiaire.keep();
    await t.memory.other((rows) => { rows.set('z', { ...rows.get(id), id: 'z', name: 'Ailleurs', date: 9e12 }); }); expect(t.vestiaire.items.map((i) => i.name)).toEqual(['Ailleurs', 'Robe garance']);
    t.memory.rows.delete(id); await expect(t.vestiaire.rename(id, 'Revenante')).rejects.toThrow(/plus dans le carnet/); expect(t.memory.rows.has(id)).toBe(false);
  });
  it('un brouillon dont le logo ne s’ouvre plus est rangé, pas écrasé', async () => {
    const t = setup({ rows: [{ id: DRAFT, date: 5, creation: { ...mine, logo: { kind: 'fichier' } }, file: 'casse' }] });
    expect(await t.vestiaire.wake()).toBe(false); expect(t.vestiaire.items).toHaveLength(1); expect(t.vestiaire.items[0].versions[0].file).toBe('casse');
  });
  it('un lien ouvert pendant le réveil l’emporte, et la création précédente est rangée', async () => {
    const t = setup({ rows: [{ id: DRAFT, date: 5, creation: { ...mine, design: PASSAGES[3].design }, file: null }] }), code = await encodeLink({ ...mine, set: 'nuit' });
    await Promise.all([t.vestiaire.wake(), t.vestiaire.receive(code)]); expect(t.store.get().set).toBe('nuit'); expect(t.vestiaire.items.map((i) => worn(i).design)).toEqual([PASSAGES[3].design]);
  });
  it('un lien abîmé ne touche à rien', async () => {
    const t = setup(); await t.vestiaire.wake(); t.store.dispatch('applyExample', 'aube'); const before = t.store.get();
    await expect(t.vestiaire.receive('1abc')).rejects.toThrow(/lien/i); expect(t.store.get()).toBe(before); expect(t.vestiaire.items).toEqual([]);
  });
  it('un logo illisible laisse la création en cours', async () => {
    const row = { id: 'x', name: 'Cassée', date: 1, creation: { ...mine, logo: { kind: 'fichier' } }, file: 'casse', photo: null };
    const t = setup({ rows: [row] }); await t.vestiaire.wake(); const before = t.store.get();
    await expect(t.vestiaire.open('x')).rejects.toThrow(); expect(t.store.get()).toBe(before);
  });
  it('ignore une ligne abîmée sans perdre les autres', async () => {
    const good = { id: 'a', name: 'Bonne', date: 2, creation: mine, file: null, photo: null };
    const t = setup({ rows: [{ id: 'b', name: 'x', date: 1, creation: { design: { type: 'cape' } } }, good, { id: DRAFT, creation: 4 }] });
    expect(await t.vestiaire.wake()).toBe(false); expect(t.vestiaire.items.map((i) => i.id)).toEqual(['a']);
  });
  it('sans mémoire disponible, l’atelier marche et le dit quand on veut garder', async () => {
    const t = setup({ broken: true }); expect(await t.vestiaire.wake()).toBe(false); expect(t.vestiaire.available).toBe(false);
    t.store.dispatch('applyExample', 'aube'); await t.settle();
    await expect(t.vestiaire.keep()).rejects.toThrow(/navigateur/i);
    expect(await t.vestiaire.link()).toMatch(/^1/);
  });
  it('un brouillon arrivé trop tard est rangé, pas imposé', async () => {
    const draft = { id: DRAFT, date: 5, creation: { ...mine, design: PASSAGES[3].design }, file: null };
    const t = setup({ rows: [draft] }), waking = t.vestiaire.wake(); t.store.dispatch('applyExample', 'mariee'); const now = creationOf(t.store.get());
    expect(await waking).toBe(false); expect(creationOf(t.store.get())).toEqual(now); expect(worn(t.vestiaire.items[0]).design).toEqual(PASSAGES[3].design);
    expect(t.vestiaire.items[0].id).not.toBe(DRAFT); await t.settle(); expect(t.memory.rows.get(DRAFT).creation.design).toEqual(PASSAGES[5].design); expect(t.memory.rows.size).toBe(2);
  });
});
