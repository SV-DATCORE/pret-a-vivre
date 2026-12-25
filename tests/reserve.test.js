// La réserve : les pièces de base arrivent une à une, quand une tenue en a besoin.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { createMannequin } from '../src/body/mannequin.js';
import { createSilhouette } from '../src/body/silhouettes.js';
import { PASSAGES } from '../src/collection.js';
import { createDelivery } from '../src/core/livraison.js';
import { createLine } from '../src/core/reprise.js';
import { parseGeometry, writeGeometry } from '../src/core/geometry.js';
import { INITIAL } from '../src/state.js';
import { enroll, MODELS } from '../src/garment/models.js';
import { createArrivals } from '../src/studio/rayons.js';
import { createReserve, culprit, needsOf } from '../src/studio/reserve.js';
import { piecesOf } from '../scripts/plier.mjs';
import { geo } from './outils.js';

const robe = INITIAL.design, bufferOf = (bytes) => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
const pieces = piecesOf(geo), files = Object.fromEntries(Object.keys(pieces).map((address) => [address, { url: `/${address}`, size: 1 }]));
const addresses = (design) => [...new Set(needsOf(design).map((n) => n.address))].filter((a) => files[a]).sort();
/** Une réserve de poche, sur les vraies pièces. `lose` : adresses qui n'arrivent pas. */
function stock({ lose = [] } = {}) {
  const lost = new Set(lose), take = vi.fn(async ({ url }) => { if (lost.has(url.slice(1))) throw new Error('réseau'); return bufferOf(writeGeometry(pieces[url.slice(1)])); });
  const store = { garments: {}, bottoms: {}, shoes: {} }, seen = [], weaves = {}, reserve = createReserve({ files, take, geo: store, weave: (name, tile) => { weaves[name] = tile; } });
  reserve.listen((address) => seen.push(address));
  return { lost, take, seen, weaves, store, reserve };
}

describe('ce qu’il faut pour montrer une tenue', () => {
  it('une robe de satin ne demande ni pantalon ni autre modèle', () => {
    expect(addresses(robe)).toEqual(['garments/robe', 'shoes/escarpin', 'weaves/satin', 'weaves/serge']);
  });
  it('un haut rentré demande le pantalon, sa ceinture et les derbies', () => {
    expect(addresses({ ...robe, type: 'chemise', tissu: 'mat', port: 'rentre' })).toEqual(['bottoms/trousers', 'garments/chemise', 'shoes/derby', 'weaves/lin', 'weaves/popeline', 'weaves/serge']);
  });
  it('un maillot demande son short, une jupe sa matière, une veste son drap', () => {
    expect(addresses({ ...robe, type: 'maillot', tissu: 'uni', port: 'libre' })).toEqual(['bottoms/shorts', 'garments/maillot', 'shoes/tennis', 'weaves/jersey', 'weaves/serge']);
    expect(addresses({ ...robe, type: 'tee', tissu: 'uni', port: 'libre', bottom: 'crayon', toile: 'brillant', veste: 'blazer', drap: 'mat' })).toEqual(['garments/tee', 'shoes/escarpin', 'weaves/jersey', 'weaves/lin', 'weaves/satin', 'weaves/serge']);
  });
  it('une combinaison demande aussi la matière de la jupe : celle d’avant reste portée en attendant', () => {
    expect(addresses({ ...robe, type: 'tee', tissu: 'uni', port: 'rentre', bottom: 'combinaison', toile: 'brillant' })).toContain('weaves/satin');
  });
  it('un haut du vestiaire garde son propre fichier : seule sa matière vient d’ici', () => {
    expect(addresses({ ...robe, type: 'blouse', tissu: 'uni', port: 'libre' })).toEqual(['bottoms/trousers', 'shoes/derby', 'weaves/popeline', 'weaves/serge']);
  });
  it('chaque passage de la collection trouve toutes ses pièces', async () => {
    const { reserve } = stock();
    for (const { design } of PASSAGES) { await reserve.open(design); expect(reserve.missing(design)).toEqual([]); }
  });
});

describe('réserve', () => {
  it('ne va chercher une pièce qu’une fois, et la range à sa place', async () => {
    const { reserve, take, store, seen, weaves } = stock();
    expect(reserve.missing(robe)).toHaveLength(4);
    await Promise.all([reserve.open(robe), reserve.open(robe)]); await reserve.open(robe);
    expect(take).toHaveBeenCalledTimes(4); expect(reserve.missing(robe)).toEqual([]);
    expect(store.garments.robe.position).toEqual(geo.garments.robe.position); expect(Object.keys(store.shoes)).toEqual(['escarpin']);
    expect(Object.keys(weaves).sort()).toEqual(['satin', 'serge']); expect(seen.sort()).toEqual(['garments/robe', 'shoes/escarpin', 'weaves/satin', 'weaves/serge']);
  });
  it('la ceinture arrive avec le pantalon', async () => {
    const { reserve, store } = stock();
    await reserve.fetch(['body', 'bottoms/trousers']);
    expect(Object.keys(store.belt)).toEqual(Object.keys(geo.belt)); expect(store.bottoms.trousers.belt).toBeUndefined(); expect(store.body.figure.position).toEqual(geo.body.figure.position);
  });
  it('dit quel réglage a demandé la pièce perdue, puis la redemande', async () => {
    const { reserve, lost } = stock({ lose: ['weaves/lin'] }), design = { ...robe, tissu: 'mat' };
    await expect(reserve.open(design)).rejects.toMatchObject({ part: 'tissu', message: expect.stringContaining('Vérifiez la connexion') });
    lost.clear(); await reserve.open(design); expect(reserve.missing(design)).toEqual([]);
  });
  it('ne prend que ce que demandent certains réglages', async () => {
    const { reserve, seen } = stock();
    await reserve.open({ ...robe, type: 'polo', tissu: 'mat', port: 'rentre' }, ['type', 'tissu']);
    expect(seen.sort()).toEqual(['garments/polo', 'weaves/jersey', 'weaves/pique', 'weaves/serge']);
  });
  it('retire le réglage qui vient de changer, pas un autre', () => {
    const tee = { ...robe, type: 'tee', port: 'libre' };
    expect(culprit(tee, robe, 'type')).toBe('type');
    // Le pantalon manque parce qu'on a quitté la robe : c'est le haut qu'on reprend.
    expect(culprit(tee, robe, 'bottom')).toBe('type');
    expect(culprit({ ...tee, port: 'rentre' }, tee, 'port')).toBe('port');
    expect(culprit({ ...tee, port: 'rentre' }, tee, 'bottom')).toBe('port');
    expect(culprit(tee, tee, 'type')).toBeNull();
  });
});

describe('mannequin monté pièce à pièce', () => {
  const names = (man) => Object.keys(man.meshes).sort(), trousers = { type: 'chemise', port: 'rentre', bas: '#112233' };
  it('naît sans bas ni souliers, puis reçoit les siens', () => {
    const own = { body: geo.body, garments: {}, bottoms: {}, shoes: {} }, man = createMannequin(own);
    expect(names(man)).toEqual(['figure', 'hands']); expect(man.legwear).toBeNull();
    man.setBottoms(null, { type: 'robe' }); man.undress();
    Object.assign(own, { bottoms: { trousers: geo.bottoms.trousers }, belt: geo.belt, shoes: { derby: geo.shoes.derby } }); man.grow();
    expect(names(man)).toEqual(['ceinture-boucle', 'ceinture-cuir', 'ceinture-fil', 'ceinture-passants', 'derby-sole', 'derby-trim', 'derby-upper', 'figure', 'hands', 'trousers']);
    // Rien ne se montre avant d'être porté.
    expect(Object.values(man.meshes).filter((m) => m.visible)).toHaveLength(2);
    man.setBottoms('trousers', trousers);
    expect(Object.values(man.meshes).every((m) => m.visible)).toBe(true); expect(man.legwear.name).toBe('pantalon');
    const before = { ...man.meshes }; man.grow(); expect(man.meshes).toEqual(before);
  });
  it('une pièce arrivée tard va aussi bien au corps choisi', () => {
    const file = parseGeometry(bufferOf(readFileSync('src/assets/silhouettes/ronde.bin'))), own = { body: geo.body, garments: {}, bottoms: {}, shoes: {} };
    const whole = createMannequin(geo), late = createMannequin(own); whole.setSilhouette(createSilhouette('ronde', geo, file)); late.setSilhouette(createSilhouette('ronde', own, file));
    Object.assign(own, { bottoms: { trousers: geo.bottoms.trousers }, belt: geo.belt, shoes: { derby: geo.shoes.derby } }); late.grow();
    for (const name of ['trousers', 'ceinture-cuir', 'derby-upper']) for (const kind of ['position', 'normal']) expect(late.meshes[name].geometry.attributes[kind].array, `${name} ${kind}`).toEqual(whole.meshes[name].geometry.attributes[kind].array);
  });
});

describe('livraison', () => {
  const answer = (chunks) => ({ ok: true, body: { getReader() { const left = [...chunks]; return { read: async () => (left.length ? { done: false, value: left.shift() } : { done: true }) }; } } });
  it('compte ce qui arrive vraiment', async () => {
    const seen = [], get = vi.fn(async (url) => answer(url === '/a' ? [Uint8Array.of(1, 2), Uint8Array.of(3)] : [Uint8Array.of(4)])), delivery = createDelivery({ onProgress: (p) => seen.push(p), bring: createLine({ get }).bring });
    delivery.order([{ url: '/a', size: 3 }, { url: '/b', size: 1 }]);
    expect(new Uint8Array(await delivery.take({ url: '/a', size: 3 }))).toEqual(Uint8Array.of(1, 2, 3)); expect(new Uint8Array(await delivery.take({ url: '/b', size: 1 }))).toEqual(Uint8Array.of(4));
    expect(get).toHaveBeenCalledTimes(2); expect(seen.at(-1)).toBe(1); expect([...seen].sort()).toEqual(seen); expect(seen[0]).toBeGreaterThan(0); expect(seen[0]).toBeLessThan(1);
  });
  it('un fichier perdu ne compte plus, et se redemande', async () => {
    let broken = true;
    const seen = [], get = vi.fn(async () => (broken ? { ok: false, status: 404 } : answer([Uint8Array.of(7)]))), delivery = createDelivery({ onProgress: (p) => seen.push(p), bring: createLine({ get }).bring }), file = { url: '/a', size: 1 };
    delivery.order([file]); // la commande d'avance ne lève rien d'elle-même
    await expect(delivery.take(file)).rejects.toThrow('404');
    broken = false; expect(new Uint8Array(await delivery.take(file))).toEqual(Uint8Array.of(7)); expect(seen.at(-1)).toBe(1);
  });
  it('se contente d’une réponse sans flux', async () => {
    const get = async () => ({ ok: true, body: null, arrayBuffer: async () => Uint8Array.of(5).buffer }), delivery = createDelivery({ bring: createLine({ get }).bring });
    expect(new Uint8Array(await delivery.take({ url: '/a', size: 1 }))).toEqual(Uint8Array.of(5));
  });
});

describe('arrivages', () => {
  const shelf = (own) => { const ready = new Set(); return { ready, has: (kind) => own.includes(kind), get: (kind) => (ready.has(kind) ? {} : null), open: vi.fn(async (kind) => { if (own.includes(kind)) ready.add(kind); return null; }) }; };
  const arrivals = (options) => { const own = stock(options), tops = shelf(['blouse']), drapes = shelf(['crayon']), away = new Set(['dessin-aaaaaaaa']), imported = { missing: (type) => away.has(type), bring: vi.fn(async (type) => { away.delete(type); }) }; return { ...own, tops, drapes, imported, all: createArrivals({ reserve: own.reserve, tops, drapes, geo: own.store, imported }) }; };
  it('une tenue attend toutes ses pièces, d’où qu’elles viennent', async () => {
    const { all } = arrivals(), design = { ...robe, type: 'blouse', port: 'libre', tissu: 'uni' };
    expect(all.lacks(design)).toBe(true); await all.open(design); expect(all.lacks(design)).toBe(false);
  });
  it('une tenue dessinée revient de la mémoire avant d’être portée', async () => {
    enroll('dessin-aaaaaaaa', { label: 'Votre robe', bottoms: null });
    try {
      const { all, imported } = arrivals(), design = { ...robe, type: 'dessin-aaaaaaaa', port: 'libre', tissu: 'uni' };
      expect(all.lacks(design)).toBe(true); await all.open(design); expect(all.lacks(design)).toBe(false);
      imported.bring.mockRejectedValueOnce(new Error('perdue')); await expect(all.open(design)).rejects.toMatchObject({ part: 'type', message: 'perdue' });
    } finally { delete MODELS['dessin-aaaaaaaa']; }
  });
  it('sans pantalon droit pour attendre une jupe, c’est toute la tenue qui attend', async () => {
    const { all, drapes, reserve } = arrivals(), design = { ...robe, type: 'tee', port: 'libre', tissu: 'uni', bottom: 'crayon' };
    await reserve.open(design); expect(all.lacks(design)).toBe(true);
    await reserve.fetch(['bottoms/trousers']); expect(all.lacks(design)).toBe(true); // pieds nus sous un pantalon
    await reserve.fetch(['shoes/derby']); expect(all.lacks(design)).toBe(false); expect(drapes.open).not.toHaveBeenCalled();
    const bare = arrivals(); await bare.all.open(design); expect(bare.drapes.open).toHaveBeenCalledWith('crayon'); expect(bare.all.lacks(design)).toBe(false);
  });
  it('dit quel réglage n’a pas pu être servi', async () => {
    const { all, tops } = arrivals(), design = { ...robe, type: 'blouse', port: 'libre', bottom: 'crayon' };
    tops.open.mockRejectedValueOnce(new Error('réseau')); await expect(all.open(design)).rejects.toMatchObject({ part: 'type', message: 'réseau' });
    const bare = arrivals(); bare.drapes.open.mockRejectedValueOnce(new Error('réseau')); await expect(bare.all.open(design)).rejects.toMatchObject({ part: 'bottom' });
  });
});
