// La fiche designer nomme toutes les pièces portées, et rien d'autre.
import { describe as suite, expect, it } from 'vitest';
import { PASSAGES } from '../src/collection.js';
import { describe } from '../src/export/fiche.js';
import { MODELS } from '../src/garment/models.js';
import { resolveDesign } from '../src/garment/design.js';
import { flowed } from '../src/export/colonne.js';
import { measured, noted } from '../src/garment/retouches.js';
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
  it('ce qu’on a fait à l’établi se lit pièce par pièce, mesures puis finitions', () => {
    const { bench, details } = sheet({ type: 'chemise', bottom: 'godets', retouches: { haut: { long: -0.045, taille: -0.4 }, bas: { long: 0.1 } }, garnitures: { haut: { boutons: 'corne', piqures: 'accent' }, bas: { ourlet: 'volant' } } });
    expect(bench).toEqual([{ name: 'Chemise', notes: ['Longueur -4,5 cm, taille cintrée 40 %', 'Boutons de corne, surpiqûres d’accent'] }, { name: 'Jupe à godets', notes: ['Longueur +10 cm', 'Volant à l’ourlet'] }].map((b) => ({ ...b, notes: b.notes.map((s) => expect.stringMatching(new RegExp(`^${s.replace(/[-+]/g, '[-+−]').replace(/ /g, '\\s').replace(/\./g, '\\.')}$`))) })));
    expect(details.join()).not.toMatch(/Boutons dorés|surpiqûres/); expect(sheet({ type: 'tee' }).bench).toEqual([]);
  });
  it('la robe dit où est sa fermeture, et sa vraie longueur', () => {
    expect(sheet({ type: 'robe' }).details).toEqual(expect.arrayContaining(['Corsage baleiné, fermeture au dos', 'Jupe d’un seul tenant, longueur genou']));
    const changed = sheet({ type: 'robe', retouches: { haut: { long: 0.2 } }, garnitures: { haut: { fermeture: 'devant' } } }).details; expect(changed).toEqual(expect.arrayContaining(['Corsage baleiné, fermeture devant', 'Jupe d’un seul tenant']));
  });
  it('une mesure se dit avec son signe et son unité', () => {
    expect(measured('long', 0)).toBe('d’origine'); expect(measured('long', 0.12)).toMatch(/^\+12\scm$/); expect(measured('taille', 0)).toBe('droite'); expect(measured('taille', 0.5)).toMatch(/^ample 50\s%$/); expect(measured('ample', -0.2)).toMatch(/^[-−]20\s%$/);
    expect(noted({ taille: 0, long: 0.02 }).map((s) => s.replace(/\s/g, ' '))).toEqual(['Longueur +2 cm', 'Taille droite']); expect(noted({})).toEqual([]);
  });
  it('un texte long passe à la ligne, puis se resserre jusqu’à tenir', () => {
    const widthOf = (s, size) => s.length * size * 0.5, room = { width: 400, height: 246 }, short = flowed(widthOf, [{ text: 'Uni', weight: 650 }, { text: 'Porté sorti' }], room), long = flowed(widthOf, Array.from({ length: 4 }, () => ({ text: 'Volant à l’ourlet, perles aux poignets, boutons de corne' })), room);
    expect(short.size).toBe(35); expect(short.lines.map((l) => l.text)).toEqual(['Uni', 'Porté sorti']); expect(short.lines[0]).toMatchObject({ weight: 650, y: 0 });
    expect(long.size).toBeLessThan(35); expect(long.lines.at(-1).y).toBeLessThanOrEqual(room.height); long.lines.forEach(({ text }) => expect(widthOf(text, long.size)).toBeLessThanOrEqual(room.width)); expect(long.lines.map((l) => l.text).join(' ')).toBe(Array(4).fill('Volant à l’ourlet, perles aux poignets, boutons de corne').join(' '));
    expect(flowed(widthOf, [], room).lines).toEqual([]); expect(flowed(widthOf, [{ text: 'M'.repeat(80) }], room)).toMatchObject({ size: 35, lines: [{ y: 0 }] });
  });
  it.each(Object.entries(TENUES))('%s : le titre tient, la construction reste lisible', (_, patch) => {
    const { title, palette, details } = sheet(patch);
    expect(title.length).toBeLessThan(48); expect(palette.length).toBeLessThanOrEqual(5); expect(details.length).toBeLessThanOrEqual(6);
    palette.forEach(({ title: name }) => expect(name.length).toBeLessThan(13));
  });
});
