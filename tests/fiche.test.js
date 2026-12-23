// La fiche designer nomme toutes les pièces portées, et rien d'autre.
import { describe as suite, expect, it } from 'vitest';
import { PASSAGES } from '../src/collection.js';
import { describe } from '../src/export/fiche.js';
import { MODELS } from '../src/garment/models.js';
import { resolveDesign } from '../src/garment/design.js';
import { TENUES } from '../scripts/tenues.mjs';

const sheet = (patch) => describe(resolveDesign({ ...PASSAGES[0].design, port: 'libre', bottom: undefined, veste: undefined, tissu: 'uni', toile: 'uni', drap: 'uni', ...patch }));

suite('Fiche designer', () => {
  it('un tailleur annonce sa veste, son haut et son bas, chacun avec sa matière', () => {
    const { title, palette, details } = sheet(TENUES.tailleur), named = Object.fromEntries(palette.map((p) => [p.part, p]));
    expect(title).toBe('Blazer, chemise et pantalon cigarette');
    expect(named.surtout).toMatchObject({ title: 'Blazer', cloth: 'Drap de laine' });
    expect(named.bas.title).toBe('Pantalon'); expect(named.bas.cloth).not.toBe('');
    expect(details).toContain('Blazer  ·  col tailleur, un bouton, coins arrondis');
    expect(details.some((s) => s.startsWith('Pantalon cigarette  ·  étroit'))).toBe(true);
  });
  it('un t-shirt et une jupe : ni veste ni ligne vide', () => {
    const { title, palette, details } = sheet(TENUES.plissee);
    expect(title).toBe('T-shirt et jupe plissée'); expect(palette.map((p) => p.part)).not.toContain('surtout');
    expect(palette.find((p) => p.part === 'bas').title).toBe('Jupe'); expect(details.every(Boolean)).toBe(true);
  });
  it('une robe est d’une seule pièce', () => {
    const { title, palette } = sheet({ type: 'robe' });
    expect(title).toBe('Robe'); expect(palette.map((p) => p.part)).not.toContain('bas');
  });
  it.each(Object.keys(MODELS))('%s : une fiche avec chaque bas, à plis ou non, avec ou sans veste', (type) => {
    for (const bottom of [undefined, 'trousers', 'shorts', 'plissee', 'large', 'combinaison']) for (const veste of [undefined, 'blazer', 'manteau']) {
      const { title, details } = sheet({ type, bottom, veste });
      expect(title.length).toBeGreaterThan(3); expect(details.every((s) => typeof s === 'string' && s && !/undefined|null/.test(s))).toBe(true);
    }
  });
  it('un pantalon droit et un short ont leur nom', () => {
    expect(sheet({ type: 'chemise', bottom: 'trousers' }).title).toBe('Chemise et pantalon'); expect(sheet({ type: 'tee', bottom: 'shorts' }).title).toBe('T-shirt et short');
  });
  it('une combinaison est taillée dans le tissu du haut : pas de seconde couleur annoncée', () => {
    const { title, palette } = sheet(TENUES.combinaison);
    expect(title).toMatch(/combinaison$/); expect(palette.map((p) => p.part)).not.toContain('bas');
  });
  it('un maillot floqué dit le nom, le numéro et la couleur sur une seule ligne', () => {
    const { details } = sheet({ type: 'maillot', nom: 'ANGE', numero: '10', bottom: 'plissee' }), named = details.filter((s) => s.startsWith('Flocage'));
    expect(named).toHaveLength(1); expect(named[0]).toMatch(/ANGE {2}\/ {2}10 {2}· {2}#[0-9A-F]{6}$/);
    expect(sheet({ type: 'maillot', nom: '', numero: '' }).details).toContain('Sans flocage nominatif');
  });
  it.each(Object.entries(TENUES))('%s : le titre tient, la construction reste lisible', (_, patch) => {
    const { title, palette, details } = sheet(patch);
    expect(title.length).toBeLessThan(48); expect(palette.length).toBeLessThanOrEqual(5); expect(details.length).toBeLessThanOrEqual(6);
    palette.forEach(({ title: name }) => expect(name.length).toBeLessThan(13));
  });
});
