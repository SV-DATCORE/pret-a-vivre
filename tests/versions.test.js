// Comparer deux versions : ce qui les distingue, et comment la scène est prêtée le temps de deux photos.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { alike, differences, versionOf } from '../src/versions/ecart.js';
import { shootPair } from '../src/versions/photos.js';
import { actions, INITIAL } from '../src/state.js';

const state = { ...INITIAL, design: { ...INITIAL.design, type: 'chemise', port: 'libre', bottom: 'godets' } };
const with_ = (patch) => ({ ...state, design: { ...state.design, ...patch } });

describe('une version', () => {
  it('garde la tenue et sa griffe, ni le corps ni la salle', () => {
    expect(Object.keys(versionOf(state))).toEqual(['design', 'placements', 'logo']);
    expect(alike(versionOf(state), { ...state, mannequin: 'laque', silhouette: 'ronde', set: 'nuit' })).toBe(true);
  });
  it('se reconnaît à son contenu, pas à sa place en mémoire', () => {
    expect(alike(versionOf(state), structuredClone(versionOf(state)))).toBe(true);
    expect(alike(versionOf(state), versionOf(with_({ veste: undefined })))).toBe(true); // un champ sans valeur compte pour absent
    expect(alike(versionOf(state), versionOf(with_({ corps: 'sapin' })))).toBe(false); expect(alike({ ...state, placements: { coeur: { at: [0, 1] } } }, { ...state, placements: { coeur: { at: [0, 2] } } })).toBe(false);
  });
  it('dit ce qui a changé, dans l’ordre où on coud', () => {
    const a = versionOf(state), changed = (s) => differences(a, versionOf(s));
    expect(changed(state)).toEqual([]);
    expect(changed(with_({ corps: 'sapin', motif: 'rayures' }))).toEqual(['couleurs']); expect(changed(with_({ tissu: 'dentelle', type: 'robe' }))).toEqual(['pièces', 'tissu']);
    expect(changed(actions.trim(actions.retouch(state, 'haut', { long: 0.04 }), 'haut', { ourlet: 'volant' }))).toEqual(['mesures', 'finitions']);
    expect(changed({ ...state, placements: { coeur: { at: [0, 1] } } })).toEqual(['griffe']); expect(changed({ ...with_({ nom: 'IRIS', coupe: 'ample' }), logo: { kind: 'demo', id: 'soleil' } })).toEqual(['griffe', 'flocage', 'coupe']);
  });
});

describe('la séance photo', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  function stage() {
    const steps = [], drawn = []; let worn = 'en cours';
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => ({ drawImage: () => { drawn.push(worn); } }) }) });
    const studio = {
      renderer: { domElement: { width: 640, height: 360 } }, render: () => { steps.push(`photo ${worn}`); }, advance: () => { if (steps.at(-1) !== 'le tissu tombe') steps.push('le tissu tombe'); }, show: { direct: (pose) => { steps.push(pose); } }, repose: () => { steps.push('tissu remis'); },
      async borrow(next, work) { worn = next.design ?? 'en cours'; try { return await work(); } finally { worn = 'en cours'; steps.push('rendue'); } },
    };
    return { studio, steps, drawn };
  }
  it('prend les deux dans la même pose, tissu posé, et rend la scène', async () => {
    const { studio, steps, drawn } = stage(), { kept, current } = await shootPair(studio, { design: 'gardée' });
    // Remis à sa place une fois la pose prise : en la rattrapant, le tissu traverserait les jambes.
    const taking = ['poser', 'tissu remis', 'le tissu tombe']; expect(steps).toEqual([...taking, 'photo gardée', 'rendue', ...taking, 'photo en cours', 'rendue']);
    expect(drawn).toEqual(['gardée', 'en cours']); expect([kept.width, kept.height, current.width, current.height]).toEqual([640, 360, 640, 360]); expect(kept).not.toBe(current);
  });
  it('rend la scène même si une version ne peut plus être enfilée', async () => {
    const { studio, steps } = stage(); studio.show.direct = () => { throw new Error('pièce absente'); };
    await expect(shootPair(studio, { design: 'gardée' })).rejects.toThrow('pièce absente'); expect(steps).toEqual(['rendue']);
  });
});

describe('reprendre la version gardée', () => {
  it('oublie la griffe choisie et la partie qui n’existe plus', async () => {
    const { wearing, sinceThen } = await import('../src/ui/panels/versions.js'), dress = versionOf(with_({ type: 'robe' }));
    expect(wearing(dress, { part: 'manches' })).toMatchObject({ logoId: null, part: 'corps' }); expect(wearing(versionOf(state), { part: 'manches' }).part).toBe('manches'); expect(wearing(dress, { part: 'second' }).design).toBe(dress.design);
    expect(sinceThen(['mesures', 'tissu', 'couleurs'])).toBe('Changé depuis : mesures, tissu et couleurs.'); expect(sinceThen(['griffe'])).toBe('Changé depuis : griffe.');
  });
});
