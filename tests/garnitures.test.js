// Les finitions : ce que chaque pièce accepte, comment elles se choisissent, se gardent et se disent.
import { describe, expect, it } from 'vitest';
import { CUT } from '../src/coupon/raccord.js';
import { resolveDesign } from '../src/garment/design.js';
import { FIELDS, finishesOf, named, sculpted, tints, trimmed } from '../src/garment/garnitures.js';
import { MODELS, trimmable, trimsOf } from '../src/garment/models.js';
import { BUTTONS, buttonOf, clothTile, plainOf, tintedBy } from '../src/garment/parure.js';
import { enrollTrims } from '../src/garment/passementerie.js';
import { unroll } from '../src/garment/coupon.js';
import { threadOf } from '../src/garment/surpiqures.js';
import { ORDER } from '../scripts/passementerie.mjs';
import { actions, INITIAL } from '../src/state.js';
import { pictureOf, VIGNETTES } from '../src/ui/panels/finitions.js';
import { cleanCreation } from '../src/vestiaire/creation.js';
import { read } from './outils.js';

const state = (patch = {}) => ({ ...INITIAL, design: { ...INITIAL.design, type: 'chemise', port: 'libre', bottom: 'godets', ...patch } }), own = (s, piece = 'haut') => s.design.garnitures?.[piece];

describe('ce que chaque pièce accepte', () => {
  it('une chemise a déjà son col et sa patte : ni garniture d’encolure, ni fermeture au dos', () => {
    const allowed = finishesOf('haut', MODELS.chemise);
    expect(allowed.encolure).toBeUndefined(); expect(allowed.fermeture).toEqual(['devant']); expect(allowed.boutons).toEqual(Object.keys(FIELDS.boutons.options)); expect(allowed.ourlet).toContain('volant');
  });
  it('un t-shirt n’a pas de boutons, une robe pas de poignets', () => { expect(finishesOf('haut', MODELS.tee).boutons).toBeUndefined(); expect(finishesOf('haut', MODELS.robe).poignets).toBeUndefined(); });
  it('un haut rentré cache son ourlet, et la jupe montre alors son dos', () => {
    expect(finishesOf('haut', MODELS.tee, { tucked: true }).ourlet).toBeUndefined(); expect(finishesOf('haut', MODELS.tee, { tucked: true }).noeud).toEqual(['encolure']);
    expect(finishesOf('bas', {}, { tucked: true }).noeud).toEqual(['dos']); expect(finishesOf('bas', {}).noeud).toBeUndefined(); expect(finishesOf('bas', undefined)).toEqual({});
  });
  it('un dessin importé garde ses propres coutures', () => { const allowed = finishesOf('haut', { imported: true, cuff: 1 }); expect(allowed.fermeture).toBeUndefined(); expect(allowed.piqures).toBeUndefined(); expect(allowed.ourlet).toHaveLength(3); });
  it('écarte tout ce qui n’est pas permis, sans rien lire d’autre', () => {
    const allowed = finishesOf('haut', MODELS.tee);
    expect(trimmed({ ourlet: 'volant', encolure: 'clous', boutons: 'or', autre: 1 }, allowed)).toEqual({ ourlet: 'volant' });
    for (const odd of [null, undefined, 'volant', 3, [], Object.create({ ourlet: 'volant' })]) expect(trimmed(odd, allowed)).toEqual({});
  });
  it('la couleur d’accent ne se propose que s’il y a de quoi la porter', () => {
    expect(tints({ ourlet: 'volant' })).toBe(true); expect(tints({ ourlet: 'perles', piqures: 'or' })).toBe(false); expect(tints({ boutons: 'tissu' })).toBe(true); expect(tints({ boutons: 'nacre' })).toBe(false);
    expect(sculpted({ piqures: 'or', ton: 'accent' })).toBe(false); expect(sculpted({ noeud: 'dos' })).toBe(true);
  });
  it('se dit en toutes lettres', () => {
    expect(named({ ourlet: 'volant', poignets: 'perles', noeud: 'dos', boutons: 'corne', piqures: 'accent', ton: 'accent' })).toEqual(['Volant à l’ourlet', 'Perles aux poignets', 'Nœud au dos', 'Boutons de corne', 'Surpiqûres d’accent']);
    expect(named({ boutons: 'strass', piqures: 'ecru' })).toEqual(['Boutons de strass', 'Surpiqûres écrues']); expect(named({})).toEqual([]);
    for (const [field, { options }] of Object.entries(FIELDS)) for (const id of Object.keys(options)) expect(named({ [field]: id }).join()).not.toMatch(/undefined/);
  });
});

describe('choisir une finition', () => {
  it('l’ajoute, la remplace, puis l’enlève sans laisser de trace', () => {
    const one = actions.trim(state(), 'haut', { ourlet: 'volant' }), two = actions.trim(one, 'haut', { ourlet: 'perles', boutons: 'nacre' });
    expect(own(one)).toEqual({ ourlet: 'volant' }); expect(own(two)).toEqual({ ourlet: 'perles', boutons: 'nacre' });
    expect(own(actions.trim(two, 'haut', { ourlet: null }))).toEqual({ boutons: 'nacre' }); expect('garnitures' in actions.trim(two, 'haut', null).design).toBe(false);
  });
  it('ne change rien quand rien ne change, ni pour une pièce inconnue ou un choix interdit', () => {
    const one = actions.trim(state(), 'haut', { ourlet: 'volant' });
    expect(actions.trim(one, 'haut', { ourlet: 'volant' })).toBe(one); expect(actions.trim(one, 'chapeau', { ourlet: 'perles' })).toBe(one); expect(actions.trim(state({ type: 'tee' }), 'haut', { boutons: 'or' }).design.garnitures).toBeUndefined();
  });
  it('un haut rentré garde en mémoire le volant de son ourlet', () => {
    const tucked = actions.setDesign(actions.trim(state(), 'haut', { ourlet: 'volant' }), { port: 'rentre' });
    expect(trimsOf(tucked.design, 'haut')).toEqual({}); const next = actions.trim(tucked, 'haut', { boutons: 'corne' }); expect(own(next)).toEqual({ ourlet: 'volant', boutons: 'corne' });
    expect(trimsOf({ ...next.design, port: 'libre' }, 'haut').ourlet).toBe('volant');
  });
  it('se lit pièce par pièce', () => { const s = actions.trim(state(), 'bas', { ourlet: 'paillettes' }); expect(trimsOf(s.design, 'bas')).toEqual({ ourlet: 'paillettes' }); expect(trimsOf(s.design, 'haut')).toEqual({}); expect(trimmable(s.design, 'veste').poignets ?? []).toEqual([]); });
});

describe('garder une création finie', () => {
  const made = (garnitures) => cleanCreation({ ...INITIAL, design: { ...state().design, garnitures } })?.design ?? null;
  it('rend les finitions permises et jette le reste', () => {
    const design = made({ haut: { ourlet: 'volant', boutons: 'plastique' }, bas: { ourlet: 'perles' }, chaussures: { ourlet: 'volant' } });
    if (!design) throw new Error('création refusée');
    expect(design.garnitures).toEqual({ haut: { ourlet: 'volant' }, bas: { ourlet: 'perles' } });
  });
  it('garde ce que cache la façon de porter le haut : le nœud du dos sous un haut sorti, l’ourlet d’un haut rentré', () => {
    const kept = (port, garnitures) => cleanCreation({ ...INITIAL, design: { ...state().design, port, garnitures } }).design;
    expect(kept('libre', { bas: { noeud: 'dos' } }).garnitures).toEqual({ bas: { noeud: 'dos' } }); expect(kept('rentre', { haut: { ourlet: 'volant' } }).garnitures).toEqual({ haut: { ourlet: 'volant' } });
    expect(trimsOf(kept('libre', { bas: { noeud: 'dos' } }), 'bas')).toEqual({}); // caché tant qu'il est sorti
    expect(kept('libre', { bas: { noeud: 'encolure' } }).garnitures).toBeUndefined();
  });
  it.each([['texte', 'volant'], ['liste', ['volant']], ['vide', {}], ['nulle', null]])('une valeur %s ne laisse rien', (_, odd) => { expect(made(odd)?.garnitures).toBeUndefined(); });
});

describe('l’image des vignettes', () => {
  it('range ses cases dans l’ordre où Blender les a photographiées', () => { expect(VIGNETTES).toEqual(ORDER); });
  it('chaque choix en volume a la sienne', () => {
    for (const field of ['ourlet', 'encolure', 'poignets', 'noeud', 'fermeture', 'boutons']) for (const id of Object.keys(FIELDS[field].options)) expect(VIGNETTES).toContain(pictureOf(field, id));
    expect(pictureOf('piqures', 'or')).toBeNull(); expect(pictureOf('ton', 'accent')).toBeNull();
  });
});

describe('matières et couleurs', () => {
  const design = (garniture) => ({ ...resolveDesign({ ...state().design }), type: 'chemise', garniture });
  it('tant que rien n’est chargé ou choisi, la pièce garde ses boutons', () => { expect(buttonOf(design({ boutons: 'dore' })).key).toBe('origine'); enrollTrims(read('src/assets/passementerie/pieces.bin')); expect(buttonOf(design({})).key).toBe('origine'); });
  it.each(Object.entries(BUTTONS))('le bouton %s a sa forme et sa matière', (id, [, role]) => {
    enrollTrims(read('src/assets/passementerie/pieces.bin'));
    expect([...new Set(buttonOf(design({ boutons: id })).geometry().attributes.under.array)]).toEqual([-1]); // recouvert de tissu, il ne recule pas avec lui
    const small = buttonOf(design({ boutons: id })), large = buttonOf(design({ boutons: id }), true), wide = (b) => { const g = b.geometry(); g.computeBoundingBox(); return g.boundingBox.max.x - g.boundingBox.min.x; };
    expect(small.role).toBe(role); expect(small.key).not.toBe(large.key); expect(wide(small)).toBeGreaterThan(0.008); expect(wide(small)).toBeLessThan(0.02); expect(wide(large) / wide(small)).toBeCloseTo(1.35, 2);
  });
  it('un volant prend le tissu, ou l’accent', () => { const d = design({}); expect(tintedBy(d)).toBe(d.corps); expect(tintedBy({ ...d, garniture: { ton: 'accent' } })).toBe(d.second); });
  it('le ruban d’une fermeture est plus sombre que le tissu ; une perle ne prend pas sa couleur', () => {
    const d = design({}), light = (hex) => parseInt(hex.slice(1, 3), 16) + parseInt(hex.slice(3, 5), 16) + parseInt(hex.slice(5), 16);
    expect(light(plainOf('ruban', { ...d, corps: '#c0c0c0' }).color)).toBeLessThan(3 * 0xc0); expect(plainOf('nacre', d).color).not.toBe(d.corps); expect(plainOf('bouton', d).vertexColors).toBe(true); expect(plainOf('or', d).metalness).toBe(1);
  });
  it('dans un fichier 3D, un volant garde le tissu photographié de sa pièce, ou au moins sa teinte', () => {
    const coupon = { id: 'volant123', teinte: '#8896ab', large: 0.25, sur: ['haut'] }, d = { ...design({}), coupon }, accent = { ...d, garniture: { ton: 'accent' } };
    expect(plainOf('tissu', d).color).toBe(coupon.teinte); expect(clothTile(d)).toBeNull(); expect(plainOf('tissu', accent).color).toBe(d.second);
    const tile = { width: 256, height: 512 }; unroll(coupon.id, tile);
    expect(clothTile(d)).toEqual({ tile, repeat: [CUT / 256 / 0.25, CUT / 512 / 0.25] }); expect(clothTile(accent)).toBeNull(); expect(clothTile(design({}))).toBeNull();
  });
  it('un fil de surpiqûre, seulement s’il est demandé', () => { const d = design({}); expect(threadOf(d)).toBeNull(); expect(threadOf({ ...d, garniture: { piqures: 'accent' } })).toBe(d.second); expect(threadOf({ ...d, garniture: { piqures: 'or' } })).toMatch(/^#/); });
});
