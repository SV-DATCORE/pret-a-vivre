// Le patron variable et le registre : pièces déclarées, zones du corps heurtées, et parties facultatives.
import { afterEach, describe, expect, it } from 'vitest';
import { HITS } from '../src/body/skeleton.js';
import { volumes } from '../src/body/volumes.js';
import { createLayout, HAUT, hitsOf, REGION, SPLIT, torsoUV } from '../src/garment/atlas.js';
import { bareUnder, coverOf } from '../src/garment/cover.js';
import { offered, pieceAt, regionAt, resolvePlacements, toLocal, fromLocal } from '../src/garment/design.js';
import { bottomsOf, isMoulded, isWhole, layoutOf, MODELS } from '../src/garment/models.js';
import { weaveOf } from '../src/garment/tailoring.js';
import { garments, geo } from './outils.js';

const TOPS = Object.keys(garments).filter((type) => !isWhole(type) && !isMoulded(type));
// Un modèle encore inconnu, sans manches, sans col et sans bas : tout ce que les hauts n'exercent pas.
const SHEET = createLayout({ name: 'kimono', size: 2.4, trunk: 9, pieces: [
  { id: 'corsage', name: 'Corsage', hits: HITS.buste, box: [0, .5, 1, 1] },
  { id: 'jupe', name: 'Jupe', hits: HITS.buste | HITS.cuisses, box: [0, 0, 1, .5] },
] }), KIMONO = { label: 'Kimono', hem: .5, bottoms: null, layout: SHEET };
afterEach(() => { delete MODELS.kimono; });

describe('patron', () => {
  it('trouve la pièce sous un point, et aucune en dehors', () => {
    expect(SHEET.find([.5, .2]).name).toBe('Jupe');
    expect(SHEET.find([.5, .5]).name).toBe('Corsage');
    expect(SHEET.find([.5, 1.2])).toBeNull();
    expect(HAUT.find([.2, 1.1]).id).toBe(REGION.collar);
  });
  it('refuse deux pièces du même nom', () => {
    const piece = { id: 1, name: 'A', hits: 1, box: [0, 0, 1, 1] };
    expect(() => createLayout({ name: 'essai', size: 1, trunk: 1, pieces: [piece, piece] })).toThrow('deux fois');
  });
  it.each(TOPS)('%s : chaque point heurte la zone de sa pièce', (type) => {
    const { uv, simIndex, position } = garments[type], layout = layoutOf(type);
    for (let i = 0; i < simIndex.length; i += 7) {
      const piece = layout.find([uv[2 * i], uv[2 * i + 1]]), [x, y] = position.subarray(3 * simIndex[i]);
      if (Math.abs(x) > .3) expect(piece.hits).toBe(x > 0 ? HITS.brasG : HITS.brasD);
      if (Math.abs(x) < .1 && y < 1.42) expect(piece.hits).toBe(HITS.buste | HITS.cuisses);
    }
  });
  it.each(TOPS)('%s : à l’emmanchure, la manche l’emporte sur le buste', (type) => {
    const piece = garments[type], expected = new Uint8Array(piece.position.length / 3).fill(HITS.buste | HITS.cuisses);
    piece.simIndex.forEach((s, i) => { if (piece.uv[2 * i + 1] < SPLIT) expected[s] = piece.uv[2 * i] < .5 ? HITS.brasG : HITS.brasD; });
    expect(hitsOf(piece, layoutOf(type))).toEqual(expected);
  });
  it('un bustier, moulé sur le corps, ne bute contre rien', () => { expect(Math.max(...hitsOf(garments.bustier, layoutOf('bustier')))).toBe(0); });
  it('décrit le corps par zones, symétriques, avec une cuisse plus large sous le short', () => {
    const list = volumes(), zone = (z) => list.filter((v) => v.group === z).length;
    expect([HITS.buste, HITS.cuisses, HITS.brasG, HITS.brasD].map(zone)).toEqual([8, 2, 2, 2]);
    expect(volumes({ thigh: .114 }).find((v) => v.group === HITS.cuisses).rb).toBe(.114);
  });
});

describe('registre', () => {
  it('garde les bas habituels et accepte une tenue sans bas', () => {
    expect(bottomsOf({ type: 'maillot' })).toBe('shorts');
    expect(bottomsOf({ type: 'tee' })).toBe('trousers');
    expect(bottomsOf({ type: 'tee', bottom: 'shorts' })).toBe('shorts');
    MODELS.kimono = KIMONO;
    expect(bottomsOf({ type: 'kimono', port: 'rentre', bottom: 'shorts' })).toBeNull();
  });
  it('mesure les logos sur la feuille de la tenue et ignore les emplacements qui n’y sont pas', () => {
    MODELS.kimono = KIMONO;
    const spot = { at: [.5, .2], width: .24, angle: 0 };
    expect(toLocal([.6, .2], spot, SHEET.size)[0]).toBeCloseTo(1);
    expect(fromLocal([1, 0], spot, SHEET.size)[0]).toBeCloseTo(.6);
    expect(regionAt([.5, .2], SHEET)).toBe('jupe');
    expect(regionAt([.5, 3], SHEET)).toBeNull();
    expect(offered('manche', 'kimono')).toBe(false);
    expect(offered('manche', 'tee')).toBe(true);
    const design = { type: 'kimono', zones: ['coeur', 'manche', 'libre'] };
    expect(resolvePlacements(design, { libre: { at: [.5, .2], sheet: 'kimono' } }).map((p) => p.id)).toEqual(['libre']);
    expect(pieceAt([.5, .2], SHEET).label).toBe('Jupe');
  });
  it('donne une matière par défaut à un modèle sans fiche de tissu', () => {
    expect(weaveOf({ type: 'kimono' })).toEqual(weaveOf({ type: 'chemise' }));
    expect(weaveOf({ type: 'maillot' })).not.toEqual(weaveOf({ type: 'chemise' }));
  });
});

describe('corps caché', () => {
  it('suit la tenue portée', () => {
    const short = coverOf({ type: 'maillot' }), long = coverOf({ type: 'chemise' });
    expect(short.legs).toBeGreaterThan(.6);
    expect(short.socks).toBe(true);
    expect(long.legs).toBe(0);
    expect(long.sleeve).toBe(MODELS.chemise.sleeve);
    MODELS.kimono = KIMONO;
    const kimono = coverOf({ type: 'kimono' });
    expect(kimono.sleeve).toBe(0);
    expect(kimono.socks).toBe(false);
    expect(kimono.legs).toBeGreaterThan(kimono.hem[0]);
    expect(kimono.legs).toBeLessThan(kimono.hem[0] + .1);
  });
  it('garde les emplacements des cinq hauts', () => {
    expect(regionAt(torsoUV(REGION.back, 0, 1.2))).toBe(REGION.back);
  });
});

describe('corps visible sous la tenue', () => {
  const hand = [0.62, 0.95, 0], elbow = [0.36, 1.24, 0], chest = [0.05, 1.2, 0.1], throat = [0, 1.45, 0.05], knee = [0.1, 0.53, 0], head = [0, 1.7, 0];
  const seen = (design) => { const bare = bareUnder(coverOf(design)); return [head, throat, chest, elbow, hand, knee].map(bare); };
  it('retire le buste, les manches et les jambes couvertes, jamais la tête ni les mains', () => {
    expect(seen({ type: 'chemise' })).toEqual([true, true, false, false, true, false]);
    expect(seen({ type: 'tee' })).toEqual([true, true, false, true, true, false]);
    expect(seen({ type: 'maillot', bottom: 'shorts' })).toEqual([true, true, false, true, true, true]);
  });
  it('sous une veste, cache l’épaule qu’un bustier laisse nue, jamais le décolleté', () => {
    const shoulder = [0.15, 1.45, 0.03], neckline = [0.06, 1.42, 0.09], look = (design) => [shoulder, neckline].map(bareUnder(coverOf(design)));
    expect(look({ type: 'bustier', bottom: 'large' })).toEqual([true, true]);
    expect(look({ type: 'bustier', bottom: 'large', veste: 'blazer' })).toEqual([false, true]);
  });
});
