// La tissuthèque : ce que chaque étoffe change à l'aspect, au tombé et au mouvement, et comment elle se charge.
import { existsSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { resolveDesign } from '../src/garment/design.js';
import { ETOFFES, etoffesFor, isEtoffe, isFiled, mixed, tintOf } from '../src/garment/etoffes.js';
import { addWeave, setWeaves, weaveTexture } from '../src/garment/fabric.js';
import { bottomsOf, drapedDesign, enrollDraped, vesteDesign } from '../src/garment/models.js';
import { normalsOf } from '../src/garment/couches.js';
import { cloths, fitPattern, weaveOf } from '../src/garment/tailoring.js';
import { dyeOf, tileSize } from '../src/garment/teinture.js';
import { dropName, dropsOf, enrollDrops, handled, handOf } from '../src/garment/tombes.js';
import { clothed, createFabrics } from '../src/studio/tissus.js';
import { lit, reduced } from '../src/ui/loupe.js';
import { cleanCreation } from '../src/vestiaire/creation.js';
import { INITIAL } from '../src/state.js';
import { all, at, gap, garments, geo, read } from './outils.js';

const NAMES = Object.keys(ETOFFES), base = { ...INITIAL.design, type: 'tee', port: 'libre', coupe: 'droite', bottom: 'godets', tissu: 'uni' };
const godets = read('src/assets/vestiaire/godets.bin'); enrollDraped('godets', godets);
const moved = (a, b) => all(a).map((p, i) => gap(p, at(b, i)));

describe('les étoffes', () => {
  it.each(NAMES)('%s a une tuile, une main connue et de quoi se décrire', (id) => {
    const { hand, weave, label, detail, tile } = ETOFFES[id];
    expect([null, 'fluide', 'raide']).toContain(hand); expect(label.length).toBeGreaterThan(3); expect(detail.length).toBeGreaterThan(20); expect(tile).toBeGreaterThan(0.005);
    if (!isFiled(id)) return expect(weaveTexture(weave)).toBeDefined();
    const { image, side } = read(`src/assets/tissus/${weave}.bin`); expect(image).toHaveLength(4 * side * side); expect(Math.log2(side) % 1).toBe(0);
    // Seules les étoffes à deux couleurs en portent la place dans leur tuile.
    let share = 0; for (let i = 3; i < image.length; i += 4) share += image[i]; expect(share > 0).toBe(Boolean(ETOFFES[id].tint));
  });
  it('le plan est tenu : soie, satin, velours, crêpe, tulle, dentelle, denim, tweed et cuir', () => { for (const id of ['soie', 'satin', 'velours', 'crepe', 'tulle', 'dentelle', 'denim', 'tweed', 'cuir']) expect(isEtoffe(id)).toBe(true); expect(isEtoffe('constructor')).toBe(false); expect(isEtoffe(undefined)).toBe(false); });
  it('la seconde couleur vient de la tenue, ou de la nature de l’étoffe', () => {
    const colours = { corps: '#102030', second: '#f0e0d0' };
    expect(tintOf({ ...colours, tissu: 'dentelle' })).toBe('#f0e0d0'); expect(tintOf({ ...colours, tissu: 'soie' })).toBeNull(); expect(tintOf({ ...colours, tissu: 'uni' })).toBeNull();
    expect(tintOf({ ...colours, tissu: 'tulle' })).not.toBe(colours.corps); expect(mixed('#000000', '#ffffff', 0.5)).toBe('#808080'); expect(mixed('#102030', '#ffffff', 0)).toBe('#102030');
  });
  it('une veste est entoilée, une jupe se balance, un haut suit', () => {
    for (const id of NAMES) { expect(etoffesFor('veste')[id].cloth.bend).toBeGreaterThanOrEqual(0.4); expect(etoffesFor('jupe')[id].cloth.follow).toBeLessThan(etoffesFor('haut')[id].cloth.follow); }
    expect(weaveOf({ type: 'bas-godets', tissu: 'tulle' }).cloth.gravity).toBeLessThan(weaveOf({ type: 'bas-godets', tissu: 'paillettes' }).cloth.gravity);
    expect(weaveOf({ type: 'tee', tissu: 'inconnue' })).toBe(weaveOf({ type: 'tee' }));
  });
  it.each(['tee', 'robe', 'bas-godets', 'veste-blazer'])('%s : ses trois matières d’abord, et aucun nom en double', (type) => {
    const list = cloths(type), labels = Object.values(list).map((w) => w.label);
    expect(Object.keys(list).slice(0, 3)).toEqual(['uni', 'mat', 'brillant']); expect(new Set(labels).size).toBe(labels.length); for (const id of ['velours', 'dentelle', 'cuir', 'tweed']) expect(labels).toContain(ETOFFES[id].label);
  });
});

describe('le tombé', () => {
  it('une jupe prend le volume que Blender lui a trouvé dans cette main', () => {
    const cut = (toile) => fitPattern(godets, resolveDesign(drapedDesign({ ...base, toile }))), plain = cut('uni');
    enrollDrops('godets', read('src/assets/tombes/godets.bin'));
    const wide = ({ position }) => Math.max(...all(position).map(([x]) => x)), stiff = cut('tulle'), soft = cut('soie');
    expect(wide(stiff)).toBeGreaterThan(wide(plain) + 0.02); expect(Math.max(...moved(stiff.position, soft.position))).toBeGreaterThan(0.05);
    // La ceinture ne bouge pas, et une étoffe sans main garde le tombé de base.
    all(plain.position).forEach((p, i) => { if (p[1] > 1.04) expect(gap(p, at(stiff.position, i))).toBeLessThan(0.004); }); expect(cut('velours').position).toEqual(plain.position);
  });
  it('tous les fichiers de tombés vont à leur pièce, point pour point', () => {
    for (const name of ['godets', 'asymetrique', 'crayon', 'sirene', 'plissee', 'etages', 'traine', 'large', 'robe']) {
      const piece = name === 'robe' ? garments.robe : read(`src/assets/vestiaire/${name}.bin`), hands = read(`src/assets/tombes/${name}.bin`);
      for (const drapes of Object.values(hands)) { expect(drapes['droite-libre']).toHaveLength(piece.position.length); if (name === 'robe') expect(Object.keys(drapes).sort()).toEqual(['ample-libre', 'cintree-libre', 'droite-libre']); }
    }
  });
  it.each(['cuir', 'soie'])('un haut en %s : ses plis changent, jamais vers le corps', (tissu) => {
    const plain = fitPattern(garments.chemise, { ...base, type: 'chemise' }), worn = fitPattern(garments.chemise, { ...base, type: 'chemise', tissu }), normal = normalsOf(plain.position, garments.chemise.simTris);
    const out = all(worn.position).map((p, i) => [0, 1, 2].reduce((s, k) => s + (p[k] - plain.position[3 * i + k]) * normal[3 * i + k], 0));
    expect(Math.min(...out)).toBeGreaterThan(-0.0014); expect(Math.max(...out)).toBeGreaterThan(0.002); expect(Math.max(...out)).toBeLessThan(0.0145);
    all(plain.position).forEach((p, i) => { if (p[1] > 1.42) expect(gap(p, at(worn.position, i))).toBeLessThan(1e-6); });
  });
  it('rentré, le haut reste sous la ceinture ; un bustier baleiné ne change pas', () => {
    const design = { ...base, type: 'chemise', port: 'rentre', tissu: 'cuir' }, plain = fitPattern(garments.chemise, { ...design, tissu: 'uni' }), worn = fitPattern(garments.chemise, design);
    all(plain.position).forEach((p, i) => { if (p[1] < 1.044) expect(gap(p, at(worn.position, i))).toBeLessThan(1e-6); });
    const { position, simTris } = garments.bustier; expect(handled(position, simTris, { type: 'bustier', tissu: 'cuir' })).toEqual(position); expect(handled(position, simTris, { type: 'tee', tissu: 'velours' })).toBe(position);
  });
  it('sait quelle pièce a ses tombés', () => { expect(dropName('bas-godets')).toBe('godets'); expect(dropName('robe')).toBe('robe'); expect(handOf({ tissu: 'mat' })).toBeNull(); expect(dropsOf({ type: 'chemise', tissu: 'cuir' })).toBeNull(); });
});

describe('le chargement', () => {
  const tiles = Object.fromEntries(NAMES.filter(isFiled).map((id) => [id, `/${id}`])), drops = { robe: '/tombes/robe' }, tile = { image: new Uint8Array(4 * 16 * 16), side: 16 };
  const shop = (load) => { const refresh = vi.fn(), onMissing = vi.fn(); return { refresh, onMissing, ...createFabrics({ tiles, drops, load, refresh, onMissing }) }; };
  it('la pièce garde sa matière d’avant, puis se rhabille une fois', async () => {
    const load = vi.fn(async (url) => (url.startsWith('/tombes') ? {} : tile)), s = shop(load), robe = { ...base, type: 'robe' };
    expect(s.of({ design: { ...robe, tissu: 'satin' } }).design.tissu).toBe('uni'); // son tombé fluide se charge
    await vi.waitFor(() => expect(s.refresh).toHaveBeenCalledTimes(1)); expect(s.of({ design: { ...robe, tissu: 'satin' } }).design.tissu).toBe('satin');
    const asked = { design: { ...robe, tissu: 'cuir' }, step: 'tenue' }; expect(s.waits(asked.design)).toBe(true); expect(s.of(asked)).toEqual({ design: { ...robe, tissu: 'satin' }, step: 'tenue' }); s.of(asked);
    await vi.waitFor(() => expect(s.refresh).toHaveBeenCalledTimes(2)); expect(s.of(asked)).toBe(asked); expect(load.mock.calls.map(([url]) => url)).toEqual(['/tombes/robe', '/cuir']);
  });
  it('ne garde sa matière d’avant que si le nouveau vêtement en a la trame', () => {
    const { mesh: _, ...house } = geo.weaves, s = shop(vi.fn(async () => tile)); setWeaves(house);
    try {
      s.of({ design: { ...base, type: 'robe', tissu: 'brillant' } }); expect(s.of({ design: { ...base, tissu: 'paillettes' } }).design.tissu).toBe('uni'); // le brillant d'un tee est un filet, pas encore livré
    } finally { setWeaves(geo.weaves); }
  });
  it('ce qui n’a pas pu se charger n’est plus attendu : un tournage peut commencer', async () => {
    const s = shop(vi.fn(async () => { throw new Error('réseau'); })), denim = { ...base, tissu: 'denim' }; s.of({ design: denim }); expect(s.waits(denim)).toBe(true);
    await vi.waitFor(() => expect(s.onMissing).toHaveBeenCalledTimes(1)); expect(s.waits(denim)).toBe(false); expect(s.waits({ ...base, tissu: 'tweed' })).toBe(true);
    const trimmed = { ...base, garnitures: { haut: { ourlet: 'volant' } } }; expect(s.waits(trimmed)).toBe(true); s.of({ design: trimmed }); expect(s.waits(trimmed)).toBe(true);
    await vi.waitFor(() => expect(s.onMissing).toHaveBeenCalledTimes(2)); expect(s.waits(trimmed)).toBe(false); expect(s.waits({ ...trimmed, garnitures: { haut: { ourlet: 'perles' } } })).toBe(true);
  });
  it('un échec se dit une fois, et se retente au choix suivant', async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error('réseau')).mockResolvedValue(tile), s = shop(load), denim = { design: { ...base, tissu: 'denim' } }, plain = { design: base };
    s.of(plain); s.of(denim); await vi.waitFor(() => expect(s.onMissing).toHaveBeenCalledTimes(1)); expect(s.onMissing.mock.calls[0].slice(1)).toEqual(['tissu', 'denim', 'uni']); expect(s.onMissing.mock.calls[0][0].message).toContain('étoffe');
    s.of(denim); s.of(denim); expect(load).toHaveBeenCalledTimes(1); s.of(plain); s.of(denim); expect(load).toHaveBeenCalledTimes(2); await vi.waitFor(() => expect(s.refresh).toHaveBeenCalled());
  });
  it('un export attend tout, ou dit ce qui manque', async () => {
    const s = shop(vi.fn(async () => tile)); await s.open({ ...base, toile: 'tweed', tissu: 'crepe' }); expect(s.waits({ ...base, toile: 'tweed', tissu: 'crepe' })).toBe(false);
    await expect(shop(vi.fn().mockRejectedValue(new Error('réseau'))).open({ ...base, toile: 'velours' })).rejects.toThrow('étoffe');
  });
  it('une combinaison est d’un seul tissu, une veste a le sien', () => {
    expect(clothed({ ...base, port: 'rentre', bottom: 'combinaison' })).toEqual([{ slot: 'tissu', types: ['tee', 'bas-large'] }]);
    expect(clothed({ ...base, type: 'chemise', bottom: 'trousers', veste: 'blazer' }).map((c) => c.slot)).toEqual(['tissu', 'drap']); expect(clothed(base).map((c) => c.slot)).toEqual(['tissu', 'toile']);
  });
});

describe('le vestiaire et les liens', () => {
  it('gardent l’étoffe de chaque pièce, et refusent celles qui n’existent pas', () => {
    const raw = (design) => cleanCreation({ design: { ...INITIAL.design, ...design }, logo: INITIAL.logo, placements: {}, set: 'travail', mannequin: 'blanc', silhouette: 'elancee' }).design;
    const kept = raw({ type: 'chemise', bottom: 'godets', veste: 'blazer', surtout: 'noir', tissu: 'dentelle', toile: 'tulle', drap: 'cuir' }); expect([kept.tissu, kept.toile, kept.drap]).toEqual(['dentelle', 'tulle', 'cuir']); expect(bottomsOf(kept)).toBe('godets'); expect(vesteDesign(kept).tissu).toBe('cuir');
    expect(raw({ type: 'chemise', tissu: '__proto__' }).tissu).toBe(INITIAL.design.tissu); expect(raw({ type: 'chemise', bottom: 'godets', toile: 'papier' }).toile).toBeUndefined();
  });
});

describe('les échantillons et la teinture', () => {
  const flat = (a) => Uint8Array.from({ length: 4 * 16 }, (_, i) => [128, 128, 148, a][i % 4]);
  it('un échantillon réduit garde ses moyennes', () => { expect([...reduced(flat(90), 4, 2)]).toEqual(Array.from({ length: 4 }, () => [128, 128, 148, 90]).flat()); });
  it('un échantillon s’éclaire à la couleur de la pièce, et à la seconde là où passe la seconde', () => {
    const red = lit(flat(0), 4, { corps: '#c00000', tint: '#0000c0' }), blue = lit(flat(255), 4, { corps: '#c00000', tint: '#0000c0' }), alone = lit(flat(255), 4, { corps: '#c00000' });
    expect(red[0]).toBeGreaterThan(120); expect(red[2]).toBeLessThan(60); expect(blue[2]).toBeGreaterThan(120); expect(blue[0]).toBeLessThan(60); expect(alone).toEqual(red); expect(red[3]).toBe(255);
  });
  it('la teinture couvre là où la tuile le dit, et assombrit les creux', () => {
    const tile = { data: Uint8Array.from([128, 128, 148, 255, 128, 128, 148, 0, 128, 128, 0, 0, 128, 128, 148, 0]), width: 2 }, out = dyeOf(tile, 2, { tint: '#ff8000', grain: 0.2 });
    expect([...out.slice(8, 12)]).toEqual([255, 128, 0, 255]); expect(out[15]).toBeLessThan(5); expect(out[3]).toBeGreaterThan(40); expect(out[0]).toBe(0); expect(dyeOf(tile, 2, { tint: null, grain: 0.2 })[11]).toBeLessThan(5);
  });
  it('couleur et relief restent l’un sur l’autre, quelle que soit l’image', () => { for (const { tile } of Object.values(ETOFFES)) for (const sheet of [1.44, 2, 2.7]) expect(tileSize(tile, sheet, 4096)).toBe(2 * tileSize(tile, sheet, 2048)); });
  it('l’échantillonnier contient toutes les étoffes', () => { const all = read('src/assets/tissus/compte-fils.bin'); for (const id of NAMES.filter(isFiled)) { expect(all[id]).toHaveLength(4 * 96 * 96); expect(existsSync(new URL(`../src/assets/tissus/${id}.bin`, import.meta.url))).toBe(true); } addWeave('essai', { image: new Uint8Array(4 * 8 * 8), side: 8 }); expect(weaveTexture('essai').image.width).toBe(8); });
});
