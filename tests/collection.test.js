// La collection du portant : six passages, dans l'ordre du défilé.
import { describe, expect, it } from 'vitest';
import { EMBLEMS, PASSAGES } from '../src/collection.js';
import { hexOf, THREADS } from '../src/config.js';
import { contrast } from '../src/core/color.js';
import { offered, resolveDesign, resolvePlacements } from '../src/garment/design.js';
import { PATTERNS } from '../src/garment/fabric.js';
import { isWhole, MODELS } from '../src/garment/models.js';
import { FITS, TRIMS, WEAVES } from '../src/garment/tailoring.js';

describe('collection', () => {
  it('compte six passages, surtout des robes, et finit par la mariée', () => {
    expect(PASSAGES).toHaveLength(6);
    expect(new Set(PASSAGES.map((p) => p.id)).size).toBe(6);
    expect(PASSAGES.filter((p) => isWhole(p.design.type)).length).toBeGreaterThanOrEqual(3);
    expect(PASSAGES.at(-1).id).toBe('mariee');
  });
  it.each(PASSAGES)('$title se coud avec ce que propose l’atelier', ({ design, logo, title, note, story }) => {
    expect(MODELS[design.type]).toBeDefined(); expect(FITS[design.coupe]).toBeDefined(); expect(TRIMS[design.galon]).toBeDefined();
    expect(WEAVES[design.type][design.tissu]).toBeDefined(); expect(PATTERNS[design.motif]).toBeDefined();
    // Chaque couleur est une bobine du nuancier : elle se retrouve cochée, et nommée sur la fiche designer.
    for (const part of ['corps', 'second', 'manches', 'bas']) expect(THREADS.map((t) => t.id)).toContain(design[part]);
    expect(EMBLEMS[logo.id].src).toMatch(/^data:image\/svg\+xml/);
    expect([title, note, story].every((text) => text.length > 3)).toBe(true);
  });
  it.each(PASSAGES)('$title porte toutes ses griffes, sans numéro ni nom de joueur', ({ design }) => {
    expect(design.zones.length).toBeGreaterThan(0);
    for (const id of design.zones) expect(offered(id, design.type)).toBe(true);
    expect(resolvePlacements(design)).toHaveLength(design.zones.length);
    expect(`${design.nom}${design.numero}`).toBe('');
  });
  it('laisse voir tout motif choisi ensuite : les deux couleurs diffèrent toujours', () => {
    for (const { design } of PASSAGES) expect(contrast(hexOf(design.second), hexOf(design.corps))).toBeGreaterThan(1.7);
  });
  it('garde un motif lisible sur chaque tissu', () => {
    for (const { design } of PASSAGES) {
      const d = resolveDesign(design);
      expect(contrast(d.encre, d.corps)).toBeGreaterThan(2.4);
      if (design.motif !== 'uni') expect(contrast(hexOf(design.second), hexOf(design.corps))).toBeGreaterThan(4.5);
    }
  });
});
