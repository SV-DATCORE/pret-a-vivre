// La fabrication : pièces identiques à celles du fichier, écriture du fichier et commande au Worker.
import { describe, expect, it, vi } from 'vitest';
import { buffersOf, parseGeometry, writeGeometry } from '../src/core/geometry.js';
import { createForge } from '../src/forge/client.js';
import { hemBands } from '../src/forge/garment.js';
import { arrange, forgeGarment, PIECES } from '../src/forge/index.js';
import { all, bytes, gap, geo, sewn } from './outils.js';

const SOURCES = { sewn: sewn() };

describe('fichier de géométrie', () => {
  it('se relit et se réécrit à l’octet près', () => {
    expect(Buffer.compare(Buffer.from(writeGeometry(geo)), Buffer.from(bytes('src/assets/geometrie.bin')))).toBe(0);
  });
  it('aligne les tableaux et refuse un type qu’il ne saurait pas relire', () => {
    const tree = { nom: 'essai', a: new Uint8Array([1, 2, 3]), b: { c: new Float32Array([.5]) }, vide: null };
    expect(parseGeometry(writeGeometry(tree).buffer)).toEqual(tree);
    expect(() => writeGeometry({ a: new Float64Array(1) })).toThrow('Float64Array');
  });
  it('liste les mémoires à céder', () => {
    const a = new Uint8Array(2), b = new Float32Array(1);
    expect(buffersOf({ a, x: 3, n: null, dedans: { b } })).toEqual([a.buffer, b.buffer]);
  });
});

describe('pièces fabriquées', () => {
  // Le corps, plus long à refaire, a son propre fichier de test.
  it.each(Object.keys(PIECES).filter((address) => address !== 'body'))('refait la pièce %s, identique au fichier livré', (address) => {
    const [family, name] = address.split('/');
    expect(PIECES[address](SOURCES)).toEqual(name ? geo[family][name] : geo[family]);
  }, 30000);
  it('replie un ourlet au bord de chaque ouverture, sauf sous un col', () => {
    const { simTris, simIndex, index, position } = SOURCES.sewn.hauts.tee, under = hemBands(simTris, simIndex, index, position), bare = hemBands(simTris, simIndex, index, position, false);
    expect(bare.copies.length).toBeGreaterThan(under.copies.length);
    expect(under.tris.length % 6).toBe(0);
    // La bande repliée reste courte : elle suit le tissu qu'elle double.
    const points = all(position);
    under.copies.forEach(({ sim }) => expect(points[sim].every(Number.isFinite)).toBe(true));
    for (let t = 0; t < under.tris.length; t += 6) { const [b, a, inner] = under.tris.slice(t, t + 3); expect(gap(points[simIndex[a]], points[simIndex[b]])).toBeLessThan(.03); expect(gap(points[under.copies[inner - simIndex.length].sim], points[simIndex[a]])).toBeLessThan(.04); }
  });
  it('range les pièces comme le fichier', () => {
    const tree = arrange(Object.fromEntries(Object.keys(PIECES).map((k) => [k, k])));
    expect(Object.keys(tree)).toEqual(Object.keys(geo));
    expect(Object.keys(tree.garments)).toEqual(Object.keys(geo.garments));
    expect(tree.bottoms.shorts).toBe('bottoms/shorts');
  });
  it('refuse un vêtement inconnu avec un message clair', () => {
    for (const wrong of [SOURCES.sewn, {}]) expect(() => forgeGarment('kimono', wrong)).toThrow('Vêtement inconnu : kimono');
  });
});

describe('commande au Worker', () => {
  const fake = () => {
    const heard = {}, worker = { postMessage: vi.fn(), terminate: vi.fn(), addEventListener: (name, f) => { heard[name] = f; } };
    return { worker, answer: (data) => heard.message({ data }), crash: () => heard.error({}) };
  };
  it('démarre à la première commande et rend chaque pièce à qui l’a demandée', async () => {
    const f = fake(), open = vi.fn(() => f.worker), forge = createForge(open);
    expect(open).not.toHaveBeenCalled();
    const stock = { hauts: { tee: 'tee cousu', polo: 'polo cousu' } }, tee = forge.garment('tee', stock), polo = forge.garment('polo', stock);
    f.answer({ id: 2, piece: 'polo' }); f.answer({ id: 1, piece: 'tee' });
    expect(await Promise.all([tee, polo])).toEqual(['tee', 'polo']);
    expect(open).toHaveBeenCalledTimes(1);
    expect(f.worker.postMessage).toHaveBeenLastCalledWith({ id: 2, kind: 'polo', sewn: { hauts: { polo: 'polo cousu' } } });
  });
  it('rapporte un échec, puis repart avec un nouveau Worker après une panne', async () => {
    const f = fake(), open = vi.fn(() => f.worker), forge = createForge(open);
    const bad = forge.garment('kimono');
    f.answer({ id: 1, error: 'Vêtement inconnu' });
    await expect(bad).rejects.toThrow('Vêtement inconnu');
    const lost = forge.garment('tee');
    f.crash();
    await expect(lost).rejects.toThrow('n’a pas démarré');
    expect(f.worker.terminate).toHaveBeenCalled();
    const again = forge.garment('tee');
    expect(open).toHaveBeenCalledTimes(2);
    forge.close();
    await expect(again).rejects.toThrow('interrompue');
  });
});
