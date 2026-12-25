// Un réseau faible coupe en plein fichier : ce qui est arrivé n'est pas perdu, et l'on n'a rien à faire.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLine } from '../src/core/reprise.js';

const BODY = Uint8Array.from({ length: 100 }, (_, i) => i), FILE = { url: '/piece.bin', size: BODY.length };
const cut = () => new TypeError('network error');
/** Une réponse qui donne ces octets par paquets de dix, puis s'arrête : `end` vaut une erreur, « rien » (silence) ou rien du tout (fin normale). */
function answer(bytes, { status = 200, from = 0, end = null, signal } = {}) {
  let at = 0;
  const read = async () => {
    if (at < bytes.length) { const value = bytes.slice(at, at + 10); at += value.length; return { done: false, value }; }
    if (end === 'rien') return new Promise((_, no) => { signal.addEventListener('abort', () => no(signal.reason)); });
    if (end) throw end;
    return { done: true };
  };
  return { ok: status < 400, status, headers: new Headers(status === 206 ? { 'content-range': `bytes ${from}-${BODY.length - 1}/${BODY.length}` } : {}), body: { getReader: () => ({ read }) } };
}
/** Un serveur qui sait reprendre, et coupe après tant d'octets à chaque demande. Une fois la liste finie, il va au bout. */
function server(limits, { ranges = true } = {}) {
  const asked = [], left = [...limits];
  const get = vi.fn(async (url, { headers = {}, signal } = {}) => {
    const from = ranges && headers.Range ? Number(/bytes=(\d+)-/.exec(headers.Range)[1]) : 0, limit = left.shift();
    asked.push(headers.Range ?? 'tout');
    if (limit instanceof Error) throw limit;
    if (limit?.status) return answer([], limit);
    const stop = limit === undefined ? {} : typeof limit === 'number' ? { bytes: limit, end: cut() } : limit;
    return answer(BODY.slice(from, stop.bytes === undefined ? undefined : from + stop.bytes), { status: from ? 206 : 200, from, end: stop.end, signal });
  });
  return { get, asked };
}
const whole = async (promise) => { await vi.runAllTimersAsync(); return new Uint8Array(await promise); };

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('reprise d’un fichier coupé', () => {
  it('un fichier entier ne se demande qu’une fois', async () => {
    const { get, asked } = server([]), seen = [];
    expect(await whole(createLine({ get }).bring(FILE, (n) => seen.push(n)))).toEqual(BODY);
    expect(asked).toEqual(['tout']); expect(seen.at(-1)).toBe(100);
  });
  it('coupé près de la fin, il reprend là où il en était', async () => {
    const { get, asked } = server([80]);
    expect(await whole(createLine({ get }).bring(FILE))).toEqual(BODY); expect(asked).toEqual(['tout', 'bytes=80-']);
  });
  // La suite d'un fichier voyage sans compression, trois fois plus lourde : au début, mieux vaut tout redemander.
  it('coupé au début, il repart de zéro ; coupé encore, il reprend pour de bon', async () => {
    const { get, asked } = server([20, 30, 10]);
    expect(await whole(createLine({ get }).bring(FILE))).toEqual(BODY); expect(asked).toEqual(['tout', 'tout', 'bytes=30-', 'bytes=40-']);
  });
  it('un réseau absent un moment n’est pas une coupure de plus : on repart au plus léger', async () => {
    const { get, asked } = server([20, cut(), cut(), cut()]);
    expect(await whole(createLine({ get }).bring(FILE))).toEqual(BODY); expect(asked).toEqual(Array(5).fill('tout'));
  });
  it('arrive au bout même si chaque demande est coupée', async () => {
    const { get, asked } = server(Array(12).fill(10));
    expect(await whole(createLine({ get }).bring(FILE))).toEqual(BODY); expect(asked.length).toBeLessThanOrEqual(12);
  });
  it('un serveur qui ne sait pas reprendre renvoie tout : rien n’est cousu deux fois', async () => {
    const { get } = server([80], { ranges: false });
    expect(await whole(createLine({ get }).bring(FILE))).toEqual(BODY);
  });
  // Le navigateur croit ce fichier complet et le garde un an : sans cela, il rendrait toujours le même morceau.
  it('arrivé incomplet sans erreur, il se redemande au serveur, pas à la mémoire du navigateur', async () => {
    const { get, asked } = server([{ bytes: 90, end: null }]);
    expect(await whole(createLine({ get }).bring(FILE))).toEqual(BODY); expect(asked).toEqual(['tout', 'tout']);
    expect(get.mock.calls[0][1].cache).toBeUndefined(); expect(get.mock.calls[1][1].cache).toBe('reload');
  });
  it('incomplet, puis vraiment coupé, il sait encore reprendre', async () => {
    const { get, asked } = server([{ bytes: 90, end: null }, 80]);
    expect(await whole(createLine({ get }).bring(FILE))).toEqual(BODY); expect(asked).toEqual(['tout', 'tout', 'bytes=80-']);
  });
  it.each([
    ['refuse la suite', () => answer([], { status: 416 })],
    ['donne un autre endroit du fichier', () => ({ ...answer(BODY.slice(50), { status: 206 }), headers: new Headers({ 'content-range': 'bytes 50-99/100' }) })],
    ['compresse la suite', () => ({ ...answer(BODY.slice(80), { status: 206 }), headers: new Headers({ 'content-range': 'bytes 80-99/100', 'content-encoding': 'br' }) })],
  ])('un serveur qui %s : on repart de zéro, sans rien mélanger', async (_, odd) => {
    const { get: plain } = server([80]), get = vi.fn((url, options) => (options.headers?.Range ? Promise.resolve(odd()) : plain(url, options)));
    expect(await whole(createLine({ get }).bring(FILE))).toEqual(BODY); expect(get).toHaveBeenCalledTimes(3);
  });
  it('une réponse écartée ne continue pas d’arriver derrière la suivante', async () => {
    const signals = [], { get: plain } = server([{ status: 503 }]), get = (url, options) => { signals.push(options.signal); return plain(url, options); };
    await whole(createLine({ get }).bring(FILE)); expect(signals[0].aborted).toBe(true);
  });
  it('coupé juste après le dernier octet, il est complet', async () => {
    const { get, asked } = server([100]);
    expect(await whole(createLine({ get }).bring(FILE))).toEqual(BODY); expect(asked).toHaveLength(1);
  });
  it('sans connaître le poids, il reprend aussi', async () => {
    const { get, asked } = server([20, 50]);
    expect(await whole(createLine({ get }).bring({ url: '/piece.bin' }))).toEqual(BODY); expect(asked).toEqual(['tout', 'tout', 'bytes=50-']);
  });
});

describe('quand le réseau ne répond plus', () => {
  it('un fichier introuvable ne s’attend pas', async () => {
    const { get } = server([{ status: 404 }]);
    await expect(createLine({ get }).bring(FILE)).rejects.toThrow('404'); expect(get).toHaveBeenCalledTimes(1);
  });
  it('un serveur débordé se redemande', async () => {
    const { get } = server([{ status: 503 }, { status: 429 }]);
    expect(await whole(createLine({ get }).bring(FILE))).toEqual(BODY); expect(get).toHaveBeenCalledTimes(3);
  });
  it('renonce après plusieurs essais sans rien recevoir, et rend la première raison venue', async () => {
    const { get } = server(Array(50).fill(cut())), lost = expect(createLine({ get }).bring(FILE)).rejects.toThrow('network error');
    await vi.runAllTimersAsync(); await lost; expect(get.mock.calls.length).toBeGreaterThan(4); expect(get.mock.calls.length).toBeLessThan(12);
  });
  it('un long silence vaut une coupure', async () => {
    const { get, asked } = server([{ bytes: 80, end: 'rien' }]);
    expect(await whole(createLine({ get }).bring(FILE))).toEqual(BODY); expect(asked).toEqual(['tout', 'bytes=80-']);
  });
  it('même quand le navigateur ne donne pas la raison de l’arrêt', async () => {
    const { get: plain, asked } = server([{ bytes: 80, end: 'rien' }]), get = async (url, options) => { const r = await plain(url, options), { read } = r.body.getReader(); return { ...r, body: { getReader: () => ({ read: () => read().catch(() => { throw new DOMException('arrêt', 'AbortError'); }) }) } }; };
    expect(await whole(createLine({ get }).bring(FILE))).toEqual(BODY); expect(asked).toEqual(['tout', 'bytes=80-']);
  });
  it('un téléphone qui se réveille ne coupe pas ce qui arrivait', async () => {
    let give; const stop = [], get = async (url, { signal }) => { signal.addEventListener('abort', () => stop.push(url)); let n = 0; return { ok: true, status: 200, headers: new Headers(), body: { getReader: () => ({ read: () => (n++ ? Promise.resolve({ done: true }) : new Promise((r) => { give = () => r({ done: false, value: BODY }); })) }) } }; };
    const coming = createLine({ get }).bring(FILE); await vi.advanceTimersByTimeAsync(3000);
    vi.setSystemTime(Date.now() + 60000); const real = performance.now.bind(performance), late = vi.spyOn(performance, 'now').mockImplementation(() => real() + 60000);
    await vi.advanceTimersByTimeAsync(2000); expect(stop).toEqual([]); give(); expect(await whole(coming)).toEqual(BODY); late.mockRestore();
  });
  it('un fichier qui attend son tour derrière un autre n’est pas coupé', async () => {
    let resolve; const slow = new Promise((r) => { resolve = r; }), asked = [];
    const get = async (url) => { asked.push(url); if (url === '/b') { await slow; return answer(BODY); } let n = 0; return { ok: true, status: 200, headers: new Headers(), body: { getReader: () => ({ read: async () => { await new Promise((r) => setTimeout(r, 5000)); return n++ < 10 ? { done: false, value: BODY.slice(10 * n - 10, 10 * n) } : { done: true }; } }) } }; };
    const line = createLine({ get }), both = [line.bring({ url: '/a', size: 100 }), line.bring({ url: '/b', size: 100 })];
    await vi.advanceTimersByTimeAsync(50000); resolve(); await whole(both[0]); await whole(both[1]);
    expect(asked).toEqual(['/a', '/b']);
  });
  it('hors ligne, il attend que le réseau revienne, puis repart aussitôt', async () => {
    let away = true; const line = new EventTarget(), { get } = server([cut()]), told = [], it = createLine({ get, away: () => away, events: line });
    it.listen((on) => told.push(on));
    const coming = it.bring(FILE); await vi.advanceTimersByTimeAsync(40000); expect(get).toHaveBeenCalledTimes(1); expect(told).toEqual([true]);
    away = false; line.dispatchEvent(new Event('online')); await vi.advanceTimersByTimeAsync(0); expect(new Uint8Array(await coming)).toEqual(BODY); expect(told).toEqual([true, false]);
  });
});

describe('ce qu’on en dit au visiteur', () => {
  it('une coupure rattrapée tout de suite ne se dit pas', async () => {
    const told = [], line = createLine({ get: server([80]).get }); line.listen((on) => told.push(on));
    await whole(line.bring(FILE)); expect(told).toEqual([]);
  });
  it('une coupure qui dure se dit une fois, et sa fin aussi, même à plusieurs fichiers', async () => {
    const told = [], line = createLine({ get: server([cut(), cut(), cut(), cut(), cut(), cut()]).get }); line.listen((on) => told.push(on));
    const all = [line.bring(FILE), line.bring({ url: '/autre.bin', size: 100 })]; await vi.runAllTimersAsync(); await Promise.all(all); expect(told).toEqual([true, false]);
  });
  it('un fichier abandonné ne laisse pas la coupure affichée', async () => {
    const told = [], line = createLine({ get: server(Array(50).fill(cut())).get }); line.listen((on) => told.push(on));
    const lost = expect(line.bring(FILE)).rejects.toThrow(); await vi.runAllTimersAsync(); await lost; expect(told).toEqual([true, false]);
  });
});

describe('code coupé en route', () => {
  it('se redemande', async () => {
    let n = 0; const make = vi.fn(async () => { if (n++ < 2) throw cut(); return 'module'; }), coming = createLine().insist(make);
    await vi.runAllTimersAsync(); expect(await coming).toBe('module'); expect(make).toHaveBeenCalledTimes(3);
  });
  it('un navigateur qui ne redemande pas ne fait pas attendre longtemps', async () => {
    const from = performance.now(), lost = expect(createLine().insist(async () => { throw cut(); }, 4)).rejects.toThrow(); await vi.runAllTimersAsync(); await lost;
    expect(performance.now() - from).toBeLessThan(8000);
  });
  it('une vraie faute du code se dit tout de suite', async () => {
    const make = vi.fn(async () => { throw new ReferenceError('x'); });
    await expect(createLine().insist(make)).rejects.toThrow('x'); expect(make).toHaveBeenCalledTimes(1);
  });
});
