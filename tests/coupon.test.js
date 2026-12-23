// Le tissu du visiteur : une photo devient un carreau qui se répète, se coupe dans les pièces choisies, et ne quitte pas l'appareil.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cornersOf, framed } from '../src/coupon/cadre.js';
import { CUT, evened, nameOf, seamless, toneOf } from '../src/coupon/raccord.js';
import { boltOf, clothCollar, couponFill, couponFor, couponOf, mirroredOf, turnOver, unroll, WIDTH } from '../src/garment/coupon.js';
import { couponAt, resolveDesign } from '../src/garment/design.js';
import { drapedDesign, enrollDraped, modelOf, vesteDesign } from '../src/garment/models.js';
import { describe as told } from '../src/export/fiche.js';
import { actions, createStore, INITIAL } from '../src/state.js';
import { lined } from '../src/studio/tissus.js';
import { cuttable } from '../src/ui/panels/tissus.js';
import { cleanCreation, creationOf, nameFor, withoutCloth } from '../src/vestiaire/creation.js';
import { createVestiaire } from '../src/vestiaire/index.js';
import { decodeLink, encodeLink } from '../src/vestiaire/lien.js';
import { read } from './outils.js';

const N = 256, luma = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
/** Une image carrée, point par point. */
const drawn = (paint, n = N) => { const d = new Uint8ClampedArray(4 * n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const c = paint(x, y); d.set([...(Array.isArray(c) ? c : [c, c, c]), 255], 4 * (y * n + x)); } return d; };
const noise = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
const mean = (d, n, x0, x1) => { let s = 0, c = 0; for (let y = 0; y < n; y++) for (let x = x0; x < x1; x++) { s += luma(d, 4 * (y * n + x)); c++; } return s / c; };
const checks = (side) => (x, y) => (Math.floor(x / side) + Math.floor(y / side)) % 2 ? 210 : 60;
/** Écart moyen d'une colonne ou d'une ligne à la suivante. */
const step = ({ data, w, h }, from, to) => { let s = 0; for (let y = 0; y < h; y++) s += Math.abs(luma(data, 4 * (y * w + from)) - luma(data, 4 * (y * w + to))); return s / h; };
const coupon = { id: 'essai1234', teinte: '#8896ab', large: 0.2, sur: ['haut', 'bas'] };
const dressed = (patch = {}, own = coupon) => ({ ...INITIAL.design, type: 'chemise', port: 'rentre', bottom: 'godets', corps: 'ivoire', manches: 'ivoire', bas: 'garance', coupon: own, ...patch });

describe('le raccord', () => {
  it('égalise la lumière d’une photo sans toucher à son motif', () => {
    const lamp = drawn((x, y) => checks(16)(x, y) * (1.15 - (0.5 * x) / N)), flat = evened(lamp, N);
    expect(mean(lamp, N, 0, 64) / mean(lamp, N, 192, 256)).toBeGreaterThan(1.4); expect(mean(flat, N, 0, 64) / mean(flat, N, 192, 256)).toBeCloseTo(1, 1);
    // Le contraste du damier reste celui de la photo.
    expect(luma(flat, 4 * (8 * N + 24)) / luma(flat, 4 * (8 * N + 8))).toBeCloseTo(luma(lamp, 4 * (8 * N + 24)) / luma(lamp, 4 * (8 * N + 8)), 0);
  });
  it('laisse tel quel un tissu bien éclairé, et rend opaque ce qui ne l’est pas', () => {
    const even = drawn(checks(16)), out = evened(even, N); let worst = 0;
    for (let i = 0; i < out.length; i += 4) worst = Math.max(worst, Math.abs(out[i] - even[i])); expect(worst).toBeLessThanOrEqual(4);
    expect(evened(even.map((v, i) => (i % 4 === 3 ? 0 : v)), N)[3]).toBe(255);
  });
  it('coupe un motif à son rapport', () => {
    const { data, w, h } = seamless(drawn(checks(20)), N);
    expect(w % 40).toBe(0); expect(h % 40).toBe(0); expect(data).toHaveLength(4 * w * h);
    // Répété, le damier continue : la dernière colonne et la première se suivent comme deux voisines.
    for (let x = 0; x < w; x++) expect([60, 210]).toContain(data[4 * x]);
    expect(data[0]).not.toBe(data[4 * (w - 1)]);
  });
  it('fond une matière sans rapport, sans trait à la jointure', () => {
    const soft = drawn((x, y) => 120 + 40 * Math.sin(x / 31 + 2 * Math.sin(y / 47)) + 12 * noise(x, y)), tile = seamless(soft, N), inner = Array.from({ length: 40 }, (_, k) => step(tile, 60 + k, 61 + k)), usual = Math.max(...inner);
    expect(step(tile, tile.w - 1, 0)).toBeLessThan(usual * 1.5); expect(tile.w).toBeGreaterThan(N * 0.4); expect(tile.w).toBeLessThan(N);
  });
  it('donne la teinte vue de loin et un nom qui tient à l’image', () => {
    expect(toneOf(drawn(() => [200, 30, 40], 16))).toBe('#c81e28');
    // Mêlés, le noir et le blanc font un gris clair à l'œil, pas la moyenne des deux nombres.
    expect(parseInt(toneOf(drawn((x) => (x % 2 ? 255 : 0), 16)).slice(1, 3), 16)).toBeGreaterThan(180);
    const a = { data: drawn(checks(4), 16), w: 16 }, b = { data: drawn(checks(8), 16), w: 16 };
    expect(nameOf(a)).toBe(nameOf({ ...a })); expect(nameOf(a)).not.toBe(nameOf(b)); expect(nameOf(a)).toMatch(/^[0-9a-z]{8,14}$/);
  });
});

describe('la découpe sur la photo', () => {
  const size = { w: 1200, h: 800 };
  it('reste dans la photo, même tournée', () => {
    for (const lean of [0, 20, 45, 90, 137, -30]) for (const share of [0.05, 0.6, 1.4]) for (const [x, y] of [[-1, -1], [0.5, 0.5], [2, 0.1]]) {
      const frame = framed({ x, y, share, lean }, size);
      cornersOf(frame, size).forEach(([px, py]) => { expect(px).toBeGreaterThan(-0.01); expect(px).toBeLessThan(size.w + 0.01); expect(py).toBeGreaterThan(-0.01); expect(py).toBeLessThan(size.h + 0.01); });
    }
  });
  it('est carrée, et garde le haut à gauche en premier', () => {
    const [a, b, c] = cornersOf(framed({ x: 0.5, y: 0.5, share: 0.5, lean: 0 }, size), size);
    expect(a).toEqual([400, 200]); expect(b).toEqual([800, 200]); expect(c).toEqual([800, 600]);
  });
});

describe('les pièces coupées dans le tissu', () => {
  it('le haut, le bas et la veste se coupent chacun à part', () => {
    const d = dressed({ veste: 'blazer', surtout: 'noir', port: 'libre' });
    expect(couponOf(d)).toBe(coupon); expect(couponOf(d, 'veste')).toBeNull(); expect(couponFor(d, 'bas').sur).toEqual(['haut']); expect(couponFor(d, 'veste')).toBeUndefined();
    expect(couponOf(drapedDesign(d))?.id).toBe(coupon.id); expect(couponOf(vesteDesign(d))).toBeNull(); expect(couponOf(vesteDesign({ ...d, coupon: { ...coupon, sur: ['veste'] } }))?.id).toBe(coupon.id);
  });
  it('une combinaison se coupe avec le haut', () => {
    const d = dressed({ bottom: 'combinaison' }, { ...coupon, sur: ['haut'] }); expect(couponOf(drapedDesign(d))?.id).toBe(coupon.id);
  });
  it('donne sa teinte aux parties coupées, et à elles seules', () => {
    const real = resolveDesign(dressed()); expect([real.corps, real.manches, real.bas]).toEqual(Array(3).fill(coupon.teinte)); expect(real.second).not.toBe(coupon.teinte);
    // Des manches d'une autre couleur restent au fil, un pantalon droit aussi : il n'a pas de patron à peindre.
    expect(resolveDesign(dressed({ manches: 'noir' })).manches).not.toBe(coupon.teinte); expect(couponAt(dressed({ bottom: 'trousers' }), 'bas')).toBeNull(); expect(couponAt(dressed(), 'second')).toBeNull();
    expect(resolveDesign(drapedDesign(dressed())).corps).toBe(coupon.teinte);
  });
  it('se dit dans la fiche', () => {
    const { palette } = told(dressed()); expect(palette.find((p) => p.part === 'corps').coupon).toBe(coupon); expect(palette.find((p) => p.part === 'second')?.coupon ?? null).toBeNull();
  });
  it('propose les pièces portées, par leur nom', () => {
    expect(cuttable(dressed({ port: 'libre', veste: 'blazer' })).map((p) => p.piece)).toEqual(['haut', 'bas', 'veste']);
    expect(cuttable(dressed({ type: 'robe' })).map((p) => p.piece)).toEqual(['haut']);
  });
  it('le revers montré au défilé est uni', () => {
    const look = { design: dressed() }, back = lined(look); expect(back.design.coupon).toBeUndefined(); expect(lined(look).design).toBe(back.design); expect(look.design.coupon).toBe(coupon);
    const bare = { design: { ...dressed(), coupon: undefined } }; expect(lined(bare)).toBe(bare);
  });
});

describe('le coupon dans la création', () => {
  const start = { ...INITIAL, design: { ...INITIAL.design, type: 'chemise', port: 'rentre', bottom: 'godets', corps: 'ivoire', manches: 'noir', motif: 'rayures' } };
  it('se pose, se règle et se range', () => {
    const cut = actions.setCoupon(start, { id: 'essai1234', teinte: '#8896ab', sur: ['bas', 'haut'] });
    expect(cut.design).toMatchObject({ coupon: { large: WIDTH.first, sur: ['haut', 'bas'] }, motif: 'uni', manches: 'ivoire' });
    expect(actions.setCoupon(cut, { large: 9 }).design.coupon.large).toBe(WIDTH.most); expect(actions.setCoupon(cut, { large: 0 }).design.coupon.large).toBe(WIDTH.least);
    const plain = actions.setCoupon(cut, null); expect(plain.design).not.toHaveProperty('coupon'); expect(actions.setCoupon(plain, null)).toBe(plain); expect(start.design).not.toHaveProperty('coupon');
  });
  it('un fil choisi remet la pièce au fil, sans toucher aux autres', () => {
    const cut = actions.setCoupon(start, { ...coupon }), red = actions.setColor(cut, 'corps', 'garance');
    expect(red.design).toMatchObject({ corps: 'garance', manches: 'garance', coupon: { sur: ['bas'] } });
    expect(actions.setColor(cut, 'second', 'garance').design.coupon.sur).toEqual(['haut', 'bas']);
  });
  it('se relit champ par champ', () => {
    const made = { ...creationOf({ ...INITIAL, design: dressed() }) }, reread = (own) => cleanCreation({ ...made, design: { ...made.design, coupon: own } }).design.coupon;
    expect(cleanCreation(made).design.coupon).toEqual(coupon);
    expect(reread({ ...coupon, id: '../../piege', large: 99, sur: ['bas', 'nappe', 'bas'] })).toEqual({ teinte: coupon.teinte, large: WIDTH.most, sur: ['bas'] });
    for (const wrong of [null, 'x', [], { ...coupon, teinte: 'url(x)' }, { ...coupon, large: 'x' }, { ...coupon, sur: 'haut' }]) expect(reread(wrong)).toBeUndefined();
    expect(nameFor(made, [])).toMatch(/^Chemise dans votre tissu/);
  });
  it('un lien n’emporte que la teinte', async () => {
    const made = creationOf({ ...INITIAL, design: dressed() }), { creation } = await decodeLink(await encodeLink(made));
    expect(creation.design.coupon).toEqual({ teinte: coupon.teinte, large: coupon.large, sur: coupon.sur }); expect(withoutCloth(creation)).toBe(creation); expect(made.design.coupon.id).toBe(coupon.id);
  });
});

describe('le tissu rangé au vestiaire', () => {
  function setup({ rows = [], saved = 'image', open = async () => {} } = {}) {
    const store = createStore({ ...INITIAL }), kept = new Map(rows.map((r) => [r.id, r])), warn = vi.fn(), opened = vi.fn(open); let clock = 1e12;
    const memory = { watch() {}, all: async () => [...kept.values()], put: async (r) => { kept.set(r.id, r); }, remove: async (id) => { kept.delete(id); } };
    const vestiaire = createVestiaire({ store, memory, warn, delay: 0, now: () => (clock += 1000), photo: async () => 'photo', prepare: async (logo) => ({ program: null, logo }), files: { save: async () => 'logo', open: () => 'blob:logo', paint: async () => 'dessin', saveCloth: vi.fn(async () => saved), openCloth: opened } });
    return { store, kept, vestiaire, opened, warn, settle: async () => { await new Promise((r) => setTimeout(r, 5)); await vestiaire.idle(); } };
  }
  const worn = async (options) => { const t = setup(options); await t.vestiaire.wake(); t.store.dispatch('setDesign', { type: 'chemise', port: 'rentre', bottom: 'godets' }); t.store.dispatch('setCoupon', coupon); await t.settle(); return t; };
  it('garde l’image avec la création, et la déroule au retour', async () => {
    const t = await worn(), [row] = [...t.kept.values()]; expect(row).toMatchObject({ cloth: 'image', creation: { design: { coupon: { id: coupon.id } } } });
    const back = setup({ rows: [...t.kept.values()] }); await back.vestiaire.wake();
    expect(back.opened).toHaveBeenCalledWith(coupon.id, 'image'); expect(back.store.get().design.coupon).toEqual(coupon);
    expect(t.vestiaire.clothed()).toBe(true); t.store.dispatch('setCoupon', { sur: [] }); expect(t.vestiaire.clothed()).toBe(false);
  });
  it('sans l’image, la pièce garde sa teinte', async () => {
    const lost = await worn({ saved: null }); expect([...lost.kept.values()][0].creation.design.coupon).not.toHaveProperty('id');
    const t = await worn(), back = setup({ rows: [...t.kept.values()], open: async () => { throw new Error('abîmée'); } });
    expect(await back.vestiaire.wake()).toBe(true); expect(back.store.get().design.coupon).toEqual({ teinte: coupon.teinte, large: coupon.large, sur: coupon.sur });
  });
});

describe('la coupe du patron', () => {
  let made;
  beforeEach(() => {
    made = [];
    const createElement = () => { const canvas = { width: 0, height: 0, calls: [] }; canvas.getContext = () => new Proxy({}, { get: (o, k) => o[k] ?? ((...a) => { canvas.calls.push([k, ...a]); return k === 'createPattern' ? { canvas: a[0] } : undefined; }), set: (o, k, v) => { o[k] = v; return true; } }); made.push(canvas); return canvas; };
    vi.stubGlobal('document', { createElement });
  });
  afterEach(() => { vi.unstubAllGlobals(); });
  const page = () => document.createElement('canvas').getContext('2d');
  it('peint le carreau à sa vraie taille', () => {
    unroll('taille123', { width: CUT, height: CUT / 2 });
    // Sur une feuille d'un mètre peinte en mille points, une découpe de vingt centimètres en couvre deux cents, et son carreau est reporté assez pour que l'arrondi ne se voie pas.
    const { canvas } = couponFill(page(), { coupon: { ...coupon, id: 'taille123' } }, 1, 1000); expect(canvas.width / 2).toBe(200); expect(canvas.height / 3).toBe(100); expect(canvas.calls.filter(([k]) => k === 'drawImage')).toHaveLength(6);
    expect(couponFill(page(), { coupon: { ...coupon, id: 'taille123' } }, 1, 1000).canvas).toBe(canvas);
  });
  it('sans image, laisse la pièce à sa teinte', () => {
    expect(boltOf('absent12')).toBeNull(); expect(couponFill(page(), { coupon: { ...coupon, id: 'absent12' } }, 1)).toBeNull(); expect(couponFill(page(), { coupon: undefined }, 1)).toBeNull();
  });
  it('retourne la jambe rangée à l’envers', () => {
    const large = read('src/assets/vestiaire/large.bin'), boxes = mirroredOf(large); enrollDraped('large', large);
    expect(boxes.length).toBeGreaterThan(0); expect(modelOf('bas-large').mirrored).toEqual(boxes); expect(mirroredOf({})).toEqual([]);
    const canvas = document.createElement('canvas'); turnOver(canvas.getContext('2d'), [[0.25, 0.5, 0.5, 1]], 100);
    // Le miroir garde le morceau à sa place : son bord gauche va sur son bord droit.
    const [, a, , , , e] = canvas.calls.find(([k]) => k === 'setTransform'), [, x, y, w, h] = canvas.calls.find(([k]) => k === 'fillRect'); expect([x, y, w, h]).toEqual([25, 0, 25, 50]); expect([a * x + e, a * (x + w) + e]).toEqual([50, 25]);
  });
  it('coupe le col, puis lui rend son tissu uni', () => {
    unroll('col12345', { width: CUT, height: CUT }); const before = { name: 'uni' }, material = { map: before }, own = { coupon: { ...coupon, id: 'col12345' } };
    expect(clothCollar(material, own)).toBe(true); const cut = material.map, gone = vi.spyOn(cut, 'dispose'); expect(cut).not.toBe(before); expect(clothCollar(material, own)).toBe(true); expect(material.map).toBe(cut);
    expect(clothCollar(material, own, true)).toBe(false); expect(material.map).toBe(before); expect(gone).toHaveBeenCalled(); expect(clothCollar({ map: null }, own)).toBe(false);
  });
});
