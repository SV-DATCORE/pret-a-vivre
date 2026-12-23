// Du dessin à la pièce cousue, avec les vraies toiles de l'atelier.
import { describe, expect, it } from 'vitest';
import { coudre, moule } from '../src/dessin/couture.js';
import { halves } from '../src/dessin/coupe.js';
import { createEtabli } from '../src/dessin/etabli.js';
import { readAt, tailler } from '../src/dessin/fiche.js';
import { propose } from '../src/dessin/reperes.js';
import { drawn, HIGH, maskOf, SHAPES, WIDE } from './dessins.js';
import { REGION } from '../src/garment/atlas.js';
import { geo, read } from './outils.js';
import { image, photographed, touch } from './photos.js';

const toiles = read('src/assets/toiles.bin'), body = { robe: moule(geo.body.figure), haut: moule(geo.body.figure, geo.bottoms.trousers.position) };
const sewn = (name) => { const mask = maskOf(SHAPES[name]), fiche = tailler({ ...propose(mask, WIDE, HIGH), mask, w: WIDE, h: HIGH }); return { fiche, ...coudre(fiche, { toiles, body: body[fiche.piece] }) }; };

/** Part commune des deux silhouettes, tranche par tranche, de l'ourlet aux aisselles. */
function likeness({ fiche, geo: made }, regionOf) {
  const half = halves({ position: made.position, simIndex: made.simIndex, piece: regionOf });
  let both = 0, any = 0;
  for (let y = fiche.ourlet + 0.02; y < 1.33; y += 0.01) for (const side of ['gauche', 'droite']) { const a = half(side, y), b = readAt(fiche.profil[side], fiche.profil, y); both += Math.min(a, b); any += Math.max(a, b); }
  return both / any;
}
/** Rang de pièce de chaque point : les manches se reconnaissent à leur place sur la feuille. */
const piecesOf = ({ geo: { uv }, patron }) => Uint8Array.from({ length: uv.length / 2 }, (_, i) => { const id = patron.layout.find([uv[2 * i], uv[2 * i + 1]])?.id; return id === REGION.sleeveL ? 2 : id === REGION.sleeveR ? 3 : 0; });

describe.each(Object.keys(SHAPES))('couture de « %s »', (name) => {
  const made = sewn(name);
  it('rend une pièce saine', () => {
    const { position, index, uv, simIndex } = made.geo;
    expect(position.every(Number.isFinite)).toBe(true); expect(uv.every((v) => v >= 0 && v <= 1)).toBe(true);
    expect(Math.max(...index)).toBeLessThan(uv.length / 2); expect(Math.max(...simIndex)).toBeLessThan(position.length / 3);
  });
  it('recouvre la silhouette du dessin à 90 % ou plus', () => { expect(likeness(made, piecesOf(made))).toBeGreaterThan(0.9); });
  it('s’arrête à l’ourlet du dessin', () => { const ys = made.geo.position.filter((_, i) => i % 3 === 1); expect(Math.min(...ys)).toBeGreaterThan(made.fiche.ourlet - 0.03); expect(Math.min(...ys)).toBeLessThan(made.fiche.ourlet + 0.03); });
});

describe('établi', { timeout: 30000 }, () => {
  const start = () => createEtabli({ toiles, figure: geo.body.figure, below: geo.bottoms.trousers.position }), open = (etabli, order) => { const seen = etabli.lire(order); etabli.garder(); return seen; }, wish = (seen) => ({ on: seen.swatches.map((s) => s.on), touches: [], pins: seen.pins, bustier: seen.bustier, manches: seen.manches, symetrie: true, ampleur: 1, ourlet: null, encolure: null, piece: null });

  it('va du dessin à la tenue teinte', () => {
    const etabli = start(), seen = open(etabli, { image: image(drawn(SHAPES.epaules)) });
    expect(seen).toMatchObject({ w: WIDE, h: HIGH, net: true, bustier: false, manches: false, bas: null, dos: false }); expect(seen.photo).toBeUndefined();
    expect(etabli.mesurer(wish(seen)).piece).toBe('robe'); expect(etabli.mesurer({ ...wish(seen), ourlet: 0.72 }).ourlet).toBeCloseTo(0.72, 5);
    const size = 128, { geo: made, sheet, teintes, calage, fiche, bas } = etabli.coudre({ ...wish(seen), traits: true, dos: 'copie', size });
    expect(sheet).toHaveLength(size * size * 4); expect(teintes[0]).toBe('#b41e2d'); expect(bas).toBeNull(); expect(calage.k).toBeGreaterThan(0); expect(calage.lignes).toHaveLength(3); expect(fiche.dessin).toBeUndefined();
    // Au milieu du devant, la feuille porte la couleur du tissu.
    const s = made.simIndex.findIndex((q, i) => Math.abs(made.position[3 * q]) < 0.03 && Math.abs(made.position[3 * q + 1] - 1.25) < 0.02 && made.position[3 * q + 2] > 0 && i >= 0), [u, v] = [made.uv[2 * s], made.uv[2 * s + 1]], at = 4 * (Math.floor((1 - v) * size) * size + Math.floor(u * size));
    expect(Math.abs(sheet[at] - 180)).toBeLessThan(40); expect(sheet[at + 1]).toBeLessThan(80);
  });
  it('ne trouve rien sur une page blanche, et refuse de coudre sans tissu', () => {
    const etabli = start(); expect(open(etabli, { image: image(new Uint8ClampedArray(WIDE * HIGH * 4).fill(255)) })).toBeNull();
    const seen = open(etabli, { image: image(drawn(SHAPES.epaules)) }); expect(() => etabli.mesurer({ ...wish(seen), on: seen.swatches.map(() => false) })).toThrow(/Aucune zone/);
  });
  it('attend un doigt sur une photo, puis la coud', () => {
    const etabli = start(), seen = open(etabli, { image: image(photographed({ parts: [{ shape: SHAPES.epaules, fill: [176, 24, 40] }] })) });
    expect(seen).toMatchObject({ photo: true, pins: null, net: false });
    const found = etabli.trier({ on: [], touches: [touch(50, 60)] }); expect(found.photo).toBe(true); expect(found.pins.tailleG).toBeDefined(); expect(found.swatches.every((s) => s.on)).toBe(true);
    // Les réglages suivants ne relisent pas la photo.
    expect(etabli.trier({ on: found.swatches.map((s) => s.on), touches: [touch(50, 60)] }).pins).toEqual(found.pins);
    const { fiche } = etabli.coudre({ ...wish(found), touches: [touch(50, 60)], traits: true, dos: 'uni', size: 32 }); expect(fiche.piece).toBe('robe');
    expect(etabli.trier({ on: [], touches: [] }).pins).toBeNull();
  });
  it('lit une image comme le visiteur le demande', () => { const etabli = start(); expect(open(etabli, { image: image(drawn(SHAPES.epaules)), doigt: true }).photo).toBe(true); expect(open(etabli, { image: image(drawn(SHAPES.epaules)), doigt: false }).pins).not.toBeNull(); });
  it('garde le dessin en place tant que le nouveau n’est pas retenu', () => {
    const etabli = start(), first = open(etabli, { image: image(drawn(SHAPES.epaules)) }), before = etabli.mesurer(wish(first));
    etabli.lire({ image: image(drawn(SHAPES.tshirt)) }); expect(etabli.mesurer(wish(first))).toEqual(before);
    etabli.garder(); expect(etabli.trier({ on: first.swatches.map((s) => s.on), touches: [] }).manches).toBe(true);
    // Une photo refusée ne change pas non plus la façon de lire le dessin.
    etabli.lire({ image: image(drawn(SHAPES.tshirt)), doigt: true }); expect(etabli.trier({ on: first.swatches.map((s) => s.on), touches: [] }).pins).not.toBeNull();
  });
  it('dit qu’il n’a rien sur l’établi', () => { const etabli = start(); expect(() => etabli.mesurer({})).toThrow(/Rouvrez/); expect(() => etabli.trier({ on: [], touches: [] })).toThrow(/Rouvrez/); expect(etabli.garder()).toBe(true); });
  it('donne une teinte à une tenue faite d’une zone ajoutée au doigt, toutes couleurs décochées', () => {
    const etabli = start(), seen = open(etabli, { image: image(drawn(SHAPES.epaules)) }), at = touch(50, 80), off = seen.swatches.map(() => false);
    const { teintes } = etabli.coudre({ ...wish(seen), on: off, touches: [{ ...at, on: false }, { ...at, on: true }], traits: true, dos: 'copie', size: 32 }); expect(teintes).toEqual(['#b41e2d']);
  });
  it('prend le dos sur une autre image', () => { const etabli = start(); open(etabli, { image: image(drawn(SHAPES.epaules)) }); expect(etabli.retourner({ image: image(drawn(SHAPES.epaules)) })).toEqual({ dos: true }); expect(etabli.retourner({ image: image(new Uint8ClampedArray(WIDE * HIGH * 4).fill(255)) })).toBeNull(); });
});
