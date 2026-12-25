// Ce que le visiteur vient de choisir passe avant le décor et ses reliefs, qui voyagent par petits morceaux.
import { brotliCompressSync } from 'node:zlib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import TOOLS from '../src/assets/accessoires.glb?pieces';
import { createRanks } from '../src/core/priorite.js';
import { createLine } from '../src/core/reprise.js';
import { createStock } from '../src/studio/stock.js';
import { slicesOf } from '../scripts/plier.mjs';

const settled = () => new Promise((r) => { setTimeout(r, 0); });
/** Des travaux que l'on finit à la main, et la liste de ceux qui ont commencé. */
function bench() {
  const begun = [], ends = {}, work = (name) => () => new Promise((done, fail) => { begun.push(name); ends[name] = { done: () => done(name), fail: () => fail(new Error(name)) }; });
  return { begun, work, async end(name, how = 'done') { ends[name][how](); await settled(); } };
}

describe('ordre de passage', () => {
  it('ce qui est pressé part tout de suite, et tout ensemble', () => { const { begun, work } = bench(), ranks = createRanks(); ['a', 'b', 'c', 'd'].forEach((n) => ranks.first(work(n))); expect(begun).toEqual(['a', 'b', 'c', 'd']); });
  it('le reste va deux par deux, dans l’ordre', async () => {
    const { begun, work, end } = bench(), ranks = createRanks(); ['1', '2', '3', '4'].forEach((n) => ranks.spare(work(n))); await settled(); expect(begun).toEqual(['1', '2']);
    await end('2'); expect(begun).toEqual(['1', '2', '3']); await end('1'); expect(begun).toEqual(['1', '2', '3', '4']);
  });
  it('une pièce choisie passe devant ce qui n’est pas encore parti', async () => {
    const { begun, work, end } = bench(), ranks = createRanks(); ['1', '2', '3', '4'].forEach((n) => ranks.spare(work(n))); await settled();
    ranks.first(work('chemise')); ranks.first(work('pantalon')); await end('1'); await end('2'); expect(begun).toEqual(['1', '2', 'chemise', 'pantalon']);
    await end('chemise'); expect(begun).toHaveLength(4); await end('pantalon'); expect(begun.slice(4)).toEqual(['3', '4']);
  });
  it('tant que personne ne peut rien choisir, il prend plus de place, puis la rend', async () => {
    const { begun, work, end } = bench(), ranks = createRanks(); ['1', '2', '3', '4', '5', '6', '7'].forEach((n) => ranks.spare(work(n))); await settled(); expect(begun).toHaveLength(2);
    ranks.widen(4); await settled(); expect(begun).toEqual(['1', '2', '3', '4']); await end('1'); expect(begun.at(-1)).toBe('5');
    ranks.widen(); for (const n of ['2', '3']) await end(n); expect(begun).toHaveLength(5); await end('4'); expect(begun.at(-1)).toBe('6');
  });
  it('un échec libère la place, et se dit à qui attendait', async () => {
    const { begun, work, end } = bench(), ranks = createRanks({ abreast: 1 }), lost = expect(ranks.spare(work('1'))).rejects.toThrow('1'); ranks.spare(work('2')); await settled(); await end('1', 'fail'); await lost; expect(begun).toEqual(['1', '2']);
    const missed = expect(ranks.first(work('a'))).rejects.toThrow('a'); ranks.spare(work('3')); await end('2'); expect(begun).not.toContain('3'); await end('a', 'fail'); await missed; await settled(); expect(begun).toContain('3');
  });
  it('ce que l’on se met à attendre ne cède plus la place', async () => {
    const { begun, work, end } = bench(), ranks = createRanks({ abreast: 1 }); ranks.first(work('chemise')); ['d1', 'd2'].forEach((n) => ranks.spare(work(n), 'décor')); ranks.spare(work('relief'), 'relief'); await settled(); expect(begun).toEqual(['chemise']);
    ranks.hurry('décor'); await settled(); expect(begun).toEqual(['chemise', 'd1', 'd2']);
    await end('chemise'); await end('d1'); expect(begun).not.toContain('relief'); await end('d2'); expect(begun.at(-1)).toBe('relief'); // attendu à son tour, le décor passe devant le reste
    ranks.hurry('inconnu');
  });
});

describe('sur la ligne', () => {
  const BYTES = Uint8Array.from({ length: 50 }, (_, i) => i), parts = [0, 20, 40].map((from) => ({ url: `/decor-${from}`, size: Math.min(20, 50 - from) })), decor = { url: parts[0].url, size: 50, parts };
  /** Un serveur dont chaque réponse attend qu'on la laisse partir. */
  function server() {
    const asked = [], gates = {}, options = {};
    const get = vi.fn(async (url, opts) => { asked.push(url); options[url] = opts; await new Promise((r) => { gates[url] = r; }); const from = Number(url.split('-')[1] ?? 0); return new Response(BYTES.slice(from, from + 20)); });
    return { get, asked, options, async free(url) { gates[url](); for (let i = 0; i < 5; i++) await settled(); } };
  }
  it('un fichier en morceaux revient entier, et dit où il en est', async () => {
    const { get, asked, options, free } = server(), seen = [], got = createLine({ get }).spare(decor, (n) => seen.push(n)); await settled(); expect(asked).toEqual(['/decor-0', '/decor-20']);
    await free('/decor-20'); await free('/decor-0'); await free('/decor-40'); expect(new Uint8Array(await got)).toEqual(BYTES); expect(seen.at(-1)).toBe(50); expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(options['/decor-0'].priority).toBe('low');
  });
  it('la pièce choisie n’attend pas la fin du décor', async () => {
    const { get, asked, options, free } = server(), line = createLine({ get }), got = line.spare(decor); await settled();
    const piece = line.bring({ url: '/chemise', size: 20 }); await free('/decor-0'); await free('/decor-20'); expect(asked).toEqual(['/decor-0', '/decor-20', '/chemise']); expect(options['/chemise'].priority).toBeUndefined();
    await free('/chemise'); expect((await piece).byteLength).toBe(20); expect(asked.at(-1)).toBe('/decor-40'); await free('/decor-40'); expect((await got).byteLength).toBe(50);
  });
  it('le décor, si on l’attend, vient tout de suite', async () => {
    const { get, asked, options, free } = server(), line = createLine({ get }), got = line.spare(decor); await settled(); line.bring({ url: '/chemise', size: 20 }); await settled(); expect(asked).toEqual(['/decor-0', '/decor-20', '/chemise']);
    line.hurry(decor); await settled(); expect(asked.at(-1)).toBe('/decor-40'); expect(options['/decor-40'].priority).toBeUndefined(); for (const url of asked) await free(url); expect(new Uint8Array(await got)).toEqual(BYTES);
  });
  it('un morceau perdu arrête les autres, et tout peut se redemander', async () => {
    let down = true; const asked = [], seen = [], get = vi.fn(async (url) => { asked.push(url); if (down && url === '/decor-0') return new Response('', { status: 404 }); const from = Number(url.split('-')[1]); return new Response(BYTES.slice(from, from + 20)); }), line = createLine({ get });
    await expect(line.spare(decor, (n) => seen.push(n))).rejects.toThrow('introuvable'); await settled(); expect(asked).toEqual(['/decor-0', '/decor-20']); const told = seen.length; await settled(); expect(seen).toHaveLength(told);
    down = false; expect(new Uint8Array(await line.spare(decor))).toEqual(BYTES);
  });
  it('deux morceaux pareils, servis à la même adresse, comptent chacun', async () => {
    const twin = { url: '/decor-0', size: 20 }, seen = [], got = await createLine({ get: async () => new Response(BYTES.slice(0, 20)) }).spare({ ...twin, size: 40, parts: [twin, twin] }, (n) => seen.push(n)); expect(got.byteLength).toBe(40); expect(seen.at(-1)).toBe(40);
  });
  it('un fichier resté entier passe aussi par là', async () => { const { get, free } = server(), got = createLine({ get }).spare({ url: '/relief', size: 20 }); await settled(); await free('/relief'); expect((await got).byteLength).toBe(20); });
});

describe('dans le stock de l’atelier', () => {
  const late = [TOOLS.decor, ...Object.entries(TOOLS).filter(([name]) => !['outils', 'decor'].includes(name)).map(([, file]) => file)], weights = new Map(Object.values(TOOLS).flatMap((file) => file.parts ?? [file]).map(({ url, size }) => [url, size]));
  afterEach(() => { vi.unstubAllGlobals(); });
  it('le décor et les reliefs voyagent en morceaux, les outils du début d’un seul tenant', () => {
    expect(TOOLS.outils.parts).toBeUndefined(); expect(TOOLS.decor.parts.length).toBeGreaterThan(10); late.forEach(({ url, size, parts }) => { expect(url).toBe(parts[0].url); expect(parts.reduce((n, p) => n + p.size, 0)).toBe(size); }); expect(new Set(weights.keys()).size).toBe(late.reduce((n, f) => n + f.parts.length, 1));
  });
  it('le décor est dit arrivé une fois tous ses morceaux là', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url) => new Response(new Uint8Array(weights.get(url))))); const stock = createStock(); stock.orderDecor(); expect(stock.decorated).toBe(false); stock.hurryDecor(); expect((await stock.decor()).byteLength).toBe(TOOLS.decor.size); expect(stock.decorated).toBe(true); expect(fetch).toHaveBeenCalledTimes(TOOLS.decor.parts.length);
  });
});

describe('découpe à la construction', () => {
  const mixed = (n) => { let seed = 7; return Uint8Array.from({ length: n }, () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed >> 16; }); }, travel = (b) => brotliCompressSync(b).length;
  it('ne perd pas un octet, et ne laisse aucun gros morceau à voyager', () => {
    const image = mixed(400000), shape = Uint8Array.from({ length: 900000 }, (_, i) => (i >> 5) % 251), bytes = Uint8Array.from([...shape, ...image]), slices = slicesOf(bytes);
    expect(Buffer.concat(slices).equals(Buffer.from(bytes))).toBe(true); expect(Math.min(...slices.map((s) => s.length))).toBeGreaterThan(0);
    expect(Math.max(...slices.map(travel))).toBeLessThanOrEqual(50000); expect(slices[0].length).toBeGreaterThan(400000); // ce qui se comprime bien part par grands morceaux
  });
  it('ne coupe pas ce qui est déjà léger', () => { expect(slicesOf(mixed(40000))).toHaveLength(1); });
});
