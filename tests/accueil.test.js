// L'accueil : ce qu'il promet, le réveil du croquis, et la griffe rangée parmi les finitions.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createWaking, LENGTH } from '../src/monde/reveil.js';
import { toneAt } from '../src/monde/visite.js';
import { STOPS } from '../src/monde/voyage.js';
import { createStore, INITIAL } from '../src/state.js';
import { createKinds, createTrimmings, FINISHING, reopened, tabOf } from '../src/ui/panels/parure.js';
import { HOOP, STEPS } from '../src/ui/shell.js';
import { openPage } from './page.js';

const DT = 1 / 60;
const live = (waking, seconds, leaving) => { const seen = []; for (let i = 0; i < seconds / DT; i++) { waking.update(DT, leaving); seen.push([waking.traced, waking.life]); } return seen; };

describe('la page d’accueil', () => {
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8'), stops = page.split('<article class="halte"').slice(1).map((part) => part.split('</article>')[0]);
  const buttons = (part) => [...part.matchAll(/<button[^>]*class="bouton (\w+)"([^>]*)>([^<]*)</g)].map(([, look, more, label]) => ({ look, more: more.trim(), label }));
  it('a une légende par halte, dans l’ordre du fil', () => { expect(stops.map((s) => s.match(/data-halte="(\w+)"/)[1])).toEqual(STOPS); });
  it('promet d’abord que la création prend vie, et propose de coudre un dessin', () => {
    expect(stops[0]).toContain('<h2 class="voix">Votre création prend vie.</h2>'); expect(page.match(/name="description" content="([^"]*)"/)[1]).toMatch(/^Votre création prend vie\./);
    [stops[0], stops.at(-1)].forEach((stop) => expect(buttons(stop)[0]).toEqual({ look: 'lumiere', more: 'data-dessin', label: 'Coudre mon dessin' }));
  });
  it('laisse visiter la maison, ou entrer dans l’atelier sans dessin', () => { expect(stops[0]).toContain('data-vers="aiguille"'); expect(stops.at(-1)).toContain('data-etape="tenue"'); });
  it('ne parle ni de logo ni de griffe', () => { expect(stops.join('')).not.toMatch(/logo|griffe/i); });
  it('garde la signature exacte', () => { expect(page).toContain('Powered by <a href="https://svdatcore.com" target="_blank" rel="noopener">SV&nbsp;DATCORE</a>'); });
});

describe('le réveil', () => {
  it('attend le lever du rideau', () => { const w = createWaking(); live(w, 5); expect([w.traced, w.life, w.done]).toEqual([0, 0, false]); });
  it('trace tout le croquis avant que la couleur parte, puis finit en soie', () => {
    const w = createWaking(); w.start(); const seen = live(w, LENGTH + 0.1);
    expect(seen.every(([traced, life]) => life === 0 || traced === 1)).toBe(true);
    expect(seen.some(([traced, life]) => traced === 1 && life === 0)).toBe(true); // un instant pour le regarder
    expect(seen.every(([, life], i) => !i || life >= seen[i - 1][1])).toBe(true); expect([w.life, w.done]).toEqual([1, true]);
  });
  it('reste bref : personne n’attend plus de quatre secondes', () => { expect(LENGTH).toBeLessThan(4); });
  it('rattrape le visiteur qui part déjà', () => { const w = createWaking(); w.start(); live(w, 1.2, true); expect(w.done).toBe(true); });
  it('sans animation, la robe est déjà en soie', () => { const w = createWaking({ calm: true }); expect([w.traced, w.life, w.done]).toEqual([1, 1, true]); w.start(); w.update(1); expect(w.done).toBe(true); });
  it('écrit à l’encre tant que la feuille est blanche', () => { expect([toneAt(0, 0), toneAt(0, 0.3), toneAt(0, 0.9), toneAt(0), toneAt(2, 1)]).toEqual(['papier', 'papier', 'garance', 'garance', 'perle']); });
  it('prend tout de suite la couleur de la salle quand on quitte le seuil avant la fin', () => { expect([toneAt(2, 0.2), toneAt(5, 0)]).toEqual(['perle', 'nuit']); });
});

describe('la griffe, une finition parmi d’autres', () => {
  beforeEach(() => { openPage(); }); afterEach(() => { vi.unstubAllGlobals(); });
  it('n’est plus une étape de l’atelier, mais garde son tambour', () => { expect(STEPS.map((s) => s.label)).toEqual(['Tenue', 'Défilé', 'Collection']); expect(HOOP).toBe('logo'); });
  it('se range avec les garnitures et le flocage', () => {
    expect(Object.values(FINISHING)).toEqual(['Garnitures', 'Griffe', 'Flocage']);
    expect(['couleurs', 'style', 'etabli', 'garnitures', 'logo', 'flocage'].map(tabOf)).toEqual(['couleurs', 'style', 'etabli', 'finitions', 'finitions', 'finitions']);
  });
  it('rouvre la dernière finition regardée, mais jamais le flocage sur une autre pièce qu’un maillot', () => {
    expect([reopened('logo', { type: 'tee' }), reopened('garnitures', { type: 'maillot' }), reopened('flocage', { type: 'maillot' }), reopened('flocage', { type: 'tee' })]).toEqual(['logo', 'garnitures', 'flocage', 'garnitures']);
  });
  it('montre le choix du genre dans cet onglet seulement, et le flocage au maillot seulement', () => {
    const picked = vi.fn(), kinds = createKinds(picked), item = (label) => kinds.root.find((n) => n.tag === 'label' && n.textContent.trim() === label); document.body.append(kinds.root);
    kinds.update({ design: { type: 'tee' }, tab: 'couleurs' }); expect(kinds.root.hidden).toBe(true);
    kinds.update({ design: { type: 'tee' }, tab: 'logo' }); expect([kinds.root.hidden, item('Flocage').hidden, item('Griffe').find((n) => n.tag === 'input').checked]).toEqual([false, true, true]);
    kinds.update({ design: { type: 'maillot' }, tab: 'garnitures' }); expect(item('Flocage').hidden).toBe(false);
    item('Flocage').find((n) => n.tag === 'input').fire('change'); expect(picked.mock.calls[0][0]).toBe('flocage');
  });
  function setup(patch = {}) {
    const store = createStore({ ...INITIAL, step: 'tenue', tab: 'garnitures', design: { ...INITIAL.design, type: 'chemise', bottom: 'godets', zones: [], ...patch } }), rig = { to: vi.fn() }, trims = createTrimmings({ store, studio: { rig } });
    document.body.append(trims.root); store.subscribe(trims.update); trims.update(store.get());
    const group = (legend) => document.body.find((n) => n.tag === 'fieldset' && n.textContent.startsWith(legend)), pick = (legend, label) => { const input = group(legend).find((n) => n.tag === 'label' && n.textContent.trim() === label).find((n) => n.tag === 'input'); input.checked = true; input.fire('change'); };
    return { store, rig, group, pick };
  }
  it('borde la tenue et lui ajoute une poche', () => {
    const { store, group, pick } = setup(); pick('Bords', 'Passepoil'); expect(store.get().design.galon).toBe('filet'); expect(group('Poche').hidden).toBe(false);
    store.dispatch('setDesign', { type: 'tee' }); expect(group('Poche').hidden).toBe(true);
  });
  it('« Tout enlever » rend le clavier au premier choix', () => {
    const { store } = setup(); store.dispatch('trim', 'haut', { ourlet: 'volant' });
    const bare = document.body.find('Tout enlever'); bare.focus(); bare.click();
    expect(store.get().design.garnitures?.haut ?? {}).toEqual({}); expect(document.activeElement.checked).toBe(true); expect(document.activeElement.offsetParent).not.toBeNull();
  });
});
