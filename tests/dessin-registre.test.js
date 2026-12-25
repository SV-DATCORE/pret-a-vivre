// Ce que le studio retient d'une tenue importée : son modèle, ses fils, sa couleur, et la place qu'elle prend.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAtelier } from '../src/dessin/client.js';
import { moule, coudre } from '../src/dessin/couture.js';
import { tailler, through } from '../src/dessin/fiche.js';
import { checkDrawing, checkSize, fitted } from '../src/dessin/image.js';
import { closeUp } from '../src/dessin/calque.js';
import { boxOf } from '../src/dessin/grille.js';
import { bandsOf, PLANCHE } from '../src/dessin/planche.js';
import { designOf, detailOf, modelOf, threadFor } from '../src/dessin/registre.js';
import { propose } from '../src/dessin/reperes.js';
import { bareZones, touched, zoneAt } from '../src/dessin/zones.js';
import { THREADS } from '../src/config.js';
import { resolvePlacements, toneOf } from '../src/garment/design.js';
import { changesOf, redyed } from '../src/garment/feuille.js';
import { enroll, isImported, isWhole, layoutOf, MODELS, partsOf, tucks } from '../src/garment/models.js';
import { createImported } from '../src/studio/importees.js';
import { HIGH, maskOf, SHAPES, WIDE } from './dessins.js';
import { geo, read } from './outils.js';

const toiles = read('src/assets/toiles.bin'), known = new Set(Object.keys(MODELS)), mask = maskOf(SHAPES.tshirt), fiche = tailler({ ...propose(mask, WIDE, HIGH), mask, w: WIDE, h: HIGH });
const made = { ...coudre(fiche, { toiles, body: moule(geo.body.figure, geo.bottoms.trousers.position) }), fiche, teintes: ['#b41e2d', '#f0e8d0'], bas: { hex: '#2f3f62', court: false } }, model = modelOf(made, { feuille: null });
afterEach(() => { for (const type of Object.keys(MODELS)) if (!known.has(type)) delete MODELS[type]; });

describe('modèle importé', () => {
  it('décrit la tenue en mots de couture', () => {
    expect(detailOf({ piece: 'robe', ourlet: 0.36, bustier: true, encolure: { forme: 'coeur' }, manches: null })).toBe('Robe midi, bustier cœur');
    expect(detailOf({ piece: 'robe', ourlet: 0.12, bustier: false, encolure: { forme: 'v' }, manches: null })).toBe('Robe cheville, encolure en V, sans manches');
    expect([0.1, 0.3, 0.5].map((longueur) => detailOf({ piece: 'haut', ourlet: 0.9, bustier: false, encolure: { forme: 'rond' }, manches: { longueur } }).split(', ').at(-1))).toEqual(['manches courtes', 'manches trois-quarts', 'manches longues']);
  });
  it('choisit pour chaque couleur le fil le plus proche', () => { THREADS.forEach((t) => expect(threadFor(t.hex)).toBe(t.id)); });
  it('donne au studio de quoi habiller et griffer', () => {
    expect(model.label).toBe('Votre haut'); expect(model.hem).toBeGreaterThan(0.6); expect(model.cuff).toBeGreaterThan(0.05); expect(model.sleeve).toBeLessThan(model.cuff); expect(model).not.toHaveProperty('bottoms');
    expect(model.teintes).toHaveLength(2); expect(model.bas.hex).toBe('#2f3f62'); expect(Object.keys(model.zones)).toEqual(expect.arrayContaining(['coeur', 'torse', 'dos', 'manche', 'manche2']));
    Object.values(model.zones).forEach(({ at }) => { expect(at.every((v) => v > 0 && v < 1)).toBe(true); });
  });
  it('se comporte comme un modèle de la maison', () => {
    enroll('dessin-9', model);
    expect(isImported('dessin-9')).toBe(true); expect(isWhole('dessin-9')).toBe(false); expect(tucks('dessin-9')).toBe(false); expect(layoutOf('dessin-9')).toBe(model.layout);
    expect(partsOf('dessin-9')).toEqual(['corps', 'second', 'bas']); expect(partsOf('robe')).toEqual(['corps', 'second']);
    const design = { ...designOf('dessin-9', model, made.bas), zones: ['coeur'] }; expect(design).toMatchObject({ type: 'dessin-9', bottom: 'trousers', motif: 'uni', port: 'libre' });
    expect(resolvePlacements(design)[0].at).toEqual(model.zones.coeur.at);
  });
  it('garde la couleur exacte du dessin jusqu’à ce qu’on choisisse un autre fil', () => {
    enroll('dessin-9', model); const design = designOf('dessin-9', model, made.bas);
    expect(toneOf(design, 'corps')).toBe('#b41e2d'); expect(toneOf(design, 'bas')).toBe('#2f3f62');
    // Une tenue sans teinte connue ne casse pas l'atelier.
    enroll('dessin-9', { ...model, teintes: [] }); expect(toneOf({ type: 'dessin-9' }, 'corps')).toBeUndefined(); enroll('dessin-9', model);
    const other = THREADS.find((t) => t.id !== design.corps); expect(toneOf({ ...design, corps: other.id }, 'corps')).toBe(other.hex);
  });
});

describe('teinture de la feuille', () => {
  it('change une teinte et laisse l’autre, avec ses ombres', () => {
    const data = new Uint8ClampedArray([180, 30, 45, 255, 150, 25, 38, 255, 240, 232, 208, 255]), out = redyed(data, ['#b41e2d', '#f0e8d0'], [{ from: '#b41e2d', to: '#1e2db4' }]);
    expect(out[2]).toBeGreaterThan(150); expect(out[6]).toBeGreaterThan(130); expect(out[4]).toBeLessThan(out[0] + 1); expect([...out.slice(8, 11)]).toEqual([240, 232, 208]); expect(data[0]).toBe(180);
  });
  it('ne voit de changement que sur une couleur différente', () => { expect(changesOf(model, { corps: '#b41e2d', second: '#f0e8d0' })).toEqual([]); expect(changesOf(model, { corps: '#b41e2d', second: '#000000' })).toEqual([{ from: '#f0e8d0', to: '#000000' }]); });
});

describe('tenues rangées', () => {
  it('garde les trois dernières, et renvoie les autres à une plus récente', () => {
    const garments = {}, dropped = [], studio = { geo: { garments: {} }, garments, open(type) { Object.defineProperty(garments, type, { configurable: true, enumerable: true, get() { const own = { type, dispose: () => dropped.push(type) }; Object.defineProperty(garments, type, { configurable: true, enumerable: true, value: own }); return own; } }); } };
    const imported = createImported(studio), add = (n) => { const design = imported.add({ geo: { n }, model: { ...model, label: `n${n}` }, bas: null }); imported.keep(design.type); expect(garments[design.type].type).toBe(design.type); return design.type; };
    expect([1, 2, 3, 4, 5].map(add)).toEqual(['dessin-1', 'dessin-2', 'dessin-3', 'dessin-4', 'dessin-5']);
    expect(dropped).toContain('dessin-4'); expect(dropped).not.toContain('dessin-5');
    expect(MODELS['dessin-1'].label).toBe('n3'); expect(MODELS['dessin-2'].label).toBe('n3'); expect(studio.geo.garments['dessin-1']).toEqual({ n: 3 }); expect(garments['dessin-1'].type).toBe('dessin-3');
    expect(MODELS['dessin-5'].label).toBe('n5');
  });
  it('ne replie rien tant que la nouvelle tenue n’est pas prête à être portée', () => {
    const garments = {}, dropped = [], studio = { geo: { garments: {} }, garments, open(type) { Object.defineProperty(garments, type, { configurable: true, enumerable: true, get() { const own = { type, dispose: () => dropped.push(type) }; Object.defineProperty(garments, type, { configurable: true, enumerable: true, value: own }); return own; } }); } };
    const imported = createImported(studio), add = () => imported.add({ geo: {}, model, bas: null }).type;
    const first = add(); imported.keep(first); const worn = garments[first], second = add(); expect(dropped).toEqual([]);
    imported.keep(second, worn); expect(dropped).toEqual([]); // elle manque encore d'une pièce : le mannequin garde l'ancienne
    const third = add(); imported.keep(third); expect(dropped).toEqual([first]);
  });
});

describe('fil d’exécution de l’établi', () => {
  const fake = () => { const on = {}; return { on, sent: [], addEventListener(name, f) { on[name] = f; }, postMessage(m) { this.sent.push(m); }, terminate: vi.fn() }; };
  const answer = (worker, more) => worker.on.message({ data: { id: worker.sent.at(-1).id, ...more } }), settle = () => new Promise((r) => { setTimeout(r, 0); });

  it('envoie ses fournitures une seule fois, puis les demandes', async () => {
    const worker = fake(), atelier = createAtelier(async () => 'toiles', () => worker), first = atelier.ask('lire', 1); await settle();
    expect(worker.sent[0]).toMatchObject({ order: 'atelier', value: 'toiles' }); answer(worker, { result: true }); await settle(); answer(worker, { result: 'lu' }); await expect(first).resolves.toBe('lu');
    const second = atelier.ask('mesurer', 2); await settle(); answer(worker, { error: 'non' }); await expect(second).rejects.toThrow('non'); expect(worker.sent.map((m) => m.order)).toEqual(['atelier', 'lire', 'mesurer']);
  });
  it('se relève d’un réseau coupé et d’un établi perdu', async () => {
    let online = false; const workers = [], atelier = createAtelier(async () => { if (!online) throw new Error('hors ligne'); return 1; }, () => { workers.push(fake()); return workers.at(-1); });
    await expect(atelier.ask('lire', 1)).rejects.toThrow('hors ligne'); online = true;
    const again = atelier.ask('lire', 1); await settle(); answer(workers.at(-1), { result: true }); await settle(); workers.at(-1).on.error(); await expect(again).rejects.toMatchObject({ lost: true, message: expect.stringMatching(/ne répond plus/) }); expect(workers.at(-1).terminate).toHaveBeenCalled();
  });
});

describe('établi muet', () => {
  it('est abandonné après un long silence, et une réponse à temps suffit', async () => {
    vi.useFakeTimers();
    try {
      const on = {}, sent = [], worker = { addEventListener(name, f) { on[name] = f; }, postMessage(m) { sent.push(m); }, terminate: vi.fn() }, atelier = createAtelier(async () => 1, () => worker), said = [], first = atelier.ask('lire', 1).catch((e) => said.push(e));
      await vi.advanceTimersByTimeAsync(1); on.message({ data: { id: sent.at(-1).id, result: true } }); await vi.advanceTimersByTimeAsync(80000); expect(said).toEqual([]); expect(sent).toHaveLength(2);
      await vi.advanceTimersByTimeAsync(20000); await first; expect(said[0]).toMatchObject({ lost: true }); expect(worker.terminate).toHaveBeenCalledTimes(1);
    } finally { vi.useRealTimers(); }
  });
});

describe('image et zones', () => {
  it('n’accepte que des images de taille raisonnable', () => {
    const file = (name, type, size = 10) => ({ name, type, size });
    expect(() => checkDrawing(null)).toThrow(); expect(() => checkDrawing(file('a.txt', 'text/plain'))).toThrow(/pas une image/); expect(() => checkDrawing(file('a.png', 'image/png', 4e7))).toThrow(/30 Mo/);
    expect(() => checkSize(90, 60)).toThrow(/trop petite/); expect(() => checkSize(20000, 20000)).toThrow(/trop de pixels/); expect(() => checkSize(4032, 3024)).not.toThrow();
    expect(checkDrawing(file('a.jpg', 'image/jpeg')).name).toBe('a.jpg'); expect(checkDrawing(new File(['<svg/>'], 'a.svg')).type).toBe('image/svg+xml');
    expect(fitted(2000, 1000, 500)).toEqual({ w: 500, h: 250 }); expect(fitted(100, 50, 500)).toEqual({ w: 100, h: 50 }); expect(fitted(100, 50, 500, true)).toEqual({ w: 500, h: 250 });
  });
  it('ajoute et retire la zone touchée', () => {
    // Deux carrés séparés par un trait.
    const w = 60, h = 30, labels = Uint8Array.from({ length: w * h }, (_, i) => { const x = i % w; return x === 29 || x === 30 ? 2 : 1; }), swatches = [{ hex: '#cc2233', kind: 'tissu', on: true }, { hex: '#111111', kind: 'trait', on: false }];
    expect(zoneAt(labels, swatches, w, h, 10, 10).reduce((a, b) => a + b, 0)).toBe(29 * h); expect(zoneAt(new Uint8Array(w * h), swatches, w, h, 10, 10)).toBeNull();
    const out = touched(new Uint8Array(w * h).fill(1), [{ x: 10, y: 10, on: false }], labels, swatches, w, h); expect(out[10]).toBe(0); expect(out[45]).toBe(1); expect(bareZones(labels, swatches, w, h, null)).toEqual([]);
  });
  it('s’approche d’une petite tenue, et laisse une grande où elle est', () => {
    const w = 20, h = 40, mask = Uint8Array.from({ length: w * h }, (_, i) => { const x = i % w, y = Math.floor(i / w); return x >= 5 && x < 10 && y >= 10 && y < 26 ? 1 : 0; }), box = boxOf([mask], w, h);
    expect(box).toEqual([0.25, 0.25, 0.5, 0.65]); const { zoom, middle } = closeUp(box); expect(zoom).toBeCloseTo(2.15, 5); expect(middle).toEqual([0.375, 0.45]);
    expect(closeUp([0.1, 0.05, 0.9, 0.95]).zoom).toBe(1); expect(closeUp(boxOf([new Uint8Array(w * h)], w, h)).zoom).toBe(1); expect(closeUp([0.5, 0.5, 0.51, 0.51]).zoom).toBe(4);
  });
  it('pose le dessin aux hauteurs du mannequin', () => {
    const calage = { k: 0.005, axe: 100, lignes: [[0.4, 300], [1.195, 140], [1.505, 80]] }, bands = bandsOf(calage), row = through(calage.lignes);
    expect(bands).toHaveLength(4); expect(bands[0].to[1] + bands[0].to[3]).toBeCloseTo(PLANCHE.h, 6); expect(bands.at(-1).to[1]).toBeCloseTo(0, 6);
    bands.forEach(({ from, to }, i) => { expect(from[1]).toBeCloseTo(row(PLANCHE.h - to[1]), 6); expect(from[0] + from[2] / 2).toBe(100); if (i) expect(to[1] + to[3]).toBeCloseTo(bands[i - 1].to[1], 6); });
  });
});
