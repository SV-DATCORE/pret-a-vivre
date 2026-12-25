// La recette d'une tenue dessinée : de quoi rouvrir la table de coupe là où on l'avait laissée.
import { describe, expect, it } from 'vitest';
import { planOf, resorted, resumed, wishOf } from '../src/dessin/recette.js';

const seen = (patch = {}) => ({ swatches: [{ on: true }, { on: false }], pins: { col: [0.5, 0.1], ourlet: [0.5, 0.9] }, bustier: false, manches: true, dos: null, ...patch });

describe('recette', () => {
  it('part de ce qu’on lit dans l’image', () => {
    expect(planOf(seen())).toMatchObject({ on: [true, false], touches: [], symetrie: true, ampleur: 1, verso: null, dos: 'copie' });
    expect(planOf(seen({ dos: {} })).dos).toBe('dessin');
  });
  it('ne demande pas de manches à un bustier', () => {
    expect(wishOf({ ...planOf(seen()), bustier: true }).manches).toBe(false);
    expect(wishOf(planOf(seen())).manches).toBe(true);
  });
  it('trie de nouveau si une couleur ou une touche a changé', () => {
    const fresh = planOf(seen());
    expect(resorted(fresh, fresh)).toBe(false); expect(resorted(null, fresh)).toBe(false);
    expect(resorted({ ...fresh, on: [true, true] }, fresh)).toBe(true); expect(resorted({ ...fresh, touches: [{ at: [0.5, 0.5] }] }, fresh)).toBe(true);
  });
  it('remet chaque réglage à sa place', () => {
    const kept = { ...planOf(seen()), ampleur: 1.4, ourlet: 0.6, pins: { col: [0.4, 0.12], ourlet: [0.5, 0.8] }, moved: true };
    expect(resumed(kept, seen())).toEqual(kept);
  });
  it('complète une recette d’avant un nouveau réglage', () => {
    const { traits: _, ...old } = planOf(seen());
    expect(resumed(old, seen()).traits).toBe(true);
  });
  it('préfère l’image à une recette qui ne lui va plus', () => {
    const fresh = planOf(seen());
    for (const kept of [null, {}, { ...fresh, on: [true] }, { ...fresh, pins: { col: [0.5, 0.1] } }, { ...fresh, pins: { col: [0.5, 0.1], ourlet: 'loin' } }, { ...fresh, pins: { col: [0.5, 0.1], ourlet: [NaN, 0] } }]) expect(resumed(kept, seen())).toEqual(fresh);
  });
});
