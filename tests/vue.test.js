import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/state.js';
import { AXES, project, shortest, transform, typed, typing, VIEWS } from '../src/vue/calculs.js';
import { createHistory } from '../src/vue/historique.js';
import { actionOf, bindKeys } from '../src/vue/raccourcis.js';

describe('repère de la vue', () => {
  it('montre X à droite et Z en haut quand on regarde de face', () => {
    expect(project([1, 0, 0], 0, 0)).toMatchObject({ x: 1, y: 0 });
    expect(project([0, 1, 0], 0, 0)).toMatchObject({ x: 0, y: 1 });
    expect(project([0, 0, 1], 0, 0).depth).toBeCloseTo(1);
  });
  it('place l’axe touché face à l’œil, pour chaque bout du repère', () => {
    for (const { id, sign, dir, view } of AXES) {
      const { depth } = project(dir, view.az, view.el);
      // On ne passe pas sous le plancher : le bout bas de Z rase seulement le sol.
      if (id === 'z' && sign < 0) expect(depth).toBeGreaterThan(0); else expect(depth).toBeGreaterThan(0.99);
    }
  });
  it('tourne toujours par le plus court chemin', () => {
    expect(shortest(0.1, 2 * Math.PI - 0.1)).toBeCloseTo(-0.2);
    expect(shortest(-3, 3)).toBeCloseTo(6 - 2 * Math.PI);
    expect(Math.abs(shortest(0, VIEWS.dos.az))).toBeCloseTo(Math.PI);
  });
});

describe('transformer une griffe', () => {
  const start = { width: 0.1, angle: 10 }, centre = [100, 100];
  it('tourne dans le sens du geste', () => {
    expect(transform('tourner', start, { centre, from: [150, 100], to: [100, 150] }).angle).toBeCloseTo(100);
    expect(transform('tourner', start, { centre, from: [150, 100], to: [100, 50] }).angle).toBeCloseTo(-80);
  });
  it('accroche l’angle de cinq en cinq degrés', () => {
    expect(transform('tourner', start, { centre, from: [150, 100], to: [150, 106], snap: true }).angle % 5).toBeCloseTo(0);
  });
  it('agrandit selon la distance au centre, sans s’emballer près de lui', () => {
    expect(transform('agrandir', start, { centre, from: [150, 100], to: [200, 100] }).width).toBeCloseTo(0.2);
    expect(transform('agrandir', start, { centre, from: [100, 100], to: [108, 100] }).width).toBeCloseTo(0.1);
  });
  it('obéit au chiffre tapé plutôt qu’à la souris', () => {
    const move = { centre, from: [150, 100], to: [300, 300] };
    expect(transform('tourner', start, { ...move, text: '-45' }).angle).toBeCloseTo(-35);
    expect(transform('agrandir', start, { ...move, text: '1,5' }).width).toBeCloseTo(0.15);
  });
  it('compose un nombre touche par touche', () => {
    const text = ['1', ',', '5', '.'].reduce((t, k) => typing(t, k) ?? t, '');
    expect(text).toBe('1,5');
    expect(typing(text, '-')).toBe('-1,5'); expect(typing('-1,5', '-')).toBe('1,5'); expect(typing(text, 'Backspace')).toBe('1,');
    expect(typing('', ',')).toBe('0,'); expect(typing('', 'x')).toBeNull(); expect(typing('1234567', '8')).toBeNull();
    expect(typed('')).toBeNull(); expect(typed('-')).toBeNull(); expect(typed('-2,5')).toBe(-2.5);
  });
});

describe('annuler et rétablir', () => {
  const setup = () => { let time = 0; const store = createStore(), history = createHistory({ store, now: () => time }); return { store, history, wait: (ms) => { time += ms; } }; };
  it('revient pas à pas, puis repart', () => {
    const { store, history, wait } = setup(), first = store.get().design.corps;
    store.dispatch('setColor', 'corps', 'garance'); store.dispatch('set', { mannequin: 'chrome' });
    const mixed = store.get();
    wait(1000); store.dispatch('set', { set: 'nuit' });
    expect(history.canUndo).toBe(true); expect(history.canRedo).toBe(false);
    expect(history.undo()).toBe(true); expect(store.get().set).toBe(mixed.set); expect(store.get().mannequin).toBe('chrome');
    history.undo(); expect(store.get().design.corps).toBe(first); expect(history.undo()).toBe(false);
    history.redo(); history.redo(); expect(store.get().set).toBe('nuit'); expect(history.redo()).toBe(false);
  });
  it('compte un curseur glissé comme un seul pas', () => {
    const { store, history, wait } = setup(), before = store.get().design;
    for (let i = 0; i < 20; i++) { wait(30); store.dispatch('setDesign', { numero: String(i) }); }
    history.undo(); expect(store.get().design).toBe(before); expect(history.canUndo).toBe(false);
  });
  it('compte un geste tenu comme un seul pas, même lent', () => {
    const { store, history, wait } = setup(), before = store.get().design;
    history.hold(true);
    for (let i = 0; i < 4; i++) { wait(2000); store.dispatch('setDesign', { numero: String(i) }); }
    history.hold(false); wait(10); store.dispatch('setDesign', { numero: '99' });
    history.undo(); expect(store.get().design.numero).toBe('3');
    history.undo(); expect(store.get().design).toBe(before);
  });
  it('oublie l’avenir dès qu’on change autre chose, et ignore la navigation', () => {
    const { store, history, wait } = setup();
    store.dispatch('set', { set: 'nuit' }); wait(1000); history.undo();
    store.dispatch('set', { step: 'logo', tab: 'style' }); expect(history.canRedo).toBe(true);
    store.dispatch('set', { set: 'craie' }); expect(history.canRedo).toBe(false);
  });
  it('ne garde jamais choisie une griffe qui n’existe plus', () => {
    const { store, history } = setup();
    store.dispatch('addLogo', [0.5, 0.5]);
    const { logoId } = store.get();
    history.undo();
    expect(store.get().logoId).not.toBe(logoId); expect(store.get().design.zones).not.toContain(logoId);
  });
  it('prévient l’interface à chaque pas', () => {
    const { store, history } = setup(); let calls = 0;
    const stop = history.subscribe(() => { calls += 1; });
    store.dispatch('set', { set: 'nuit' }); history.undo(); history.redo(); stop(); history.undo();
    expect(calls).toBe(3);
  });
  it('oublie un geste abandonné, et garde ce qu’on pouvait rétablir', () => {
    const { store, history, wait } = setup();
    store.dispatch('set', { mannequin: 'laque' }); wait(1000); store.dispatch('set', { set: 'nuit' }); wait(1000); history.undo();
    const before = store.get().placements;
    history.hold(true); store.dispatch('set', { placements: { a: 1 } }); store.dispatch('set', { placements: { a: 2 } }); expect(history.canRedo).toBe(false);
    store.dispatch('set', { placements: before }); history.revert(); history.hold(false);
    expect(history.canRedo).toBe(true); history.redo(); expect(store.get().set).toBe('nuit');
    history.undo(); history.undo(); expect(store.get().mannequin).not.toBe('laque'); expect(history.canUndo).toBe(false);
  });
  it('ne renie pas un autre changement survenu pendant le geste', () => {
    const { store, history } = setup(), before = store.get().placements;
    history.hold(true); store.dispatch('set', { placements: { a: 1 }, mannequin: 'laque' }); store.dispatch('set', { placements: before }); history.revert(); history.hold(false);
    expect(history.canUndo).toBe(true);
  });
  it('quitte l’onglet Flocage quand la tenue ramenée n’est plus un maillot', () => {
    const { store, history, wait } = setup(), { design } = store.get();
    store.dispatch('set', { design: { ...design, type: 'maillot' } }); wait(1000); store.dispatch('set', { tab: 'flocage' });
    history.undo(); expect(store.get().design.type).toBe(design.type); expect(store.get().tab).toBe('logo');
  });
  it('ne laisse pas choisie une partie que la robe ramenée n’a pas', () => {
    for (const part of ['manches', 'bas']) {
      const { store, history, wait } = setup();
      store.dispatch('setDesign', { type: 'robe' }); wait(1000); store.dispatch('setDesign', { type: 'polo' }); store.dispatch('set', { part });
      history.undo(); expect(store.get().design.type).toBe('robe'); expect(store.get().part).toBe('corps');
      store.dispatch('set', { part: 'second' }); history.redo(); expect(store.get().part).toBe('second');
    }
  });
});

describe('touches', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('reprend celles de Blender', () => {
    expect(actionOf({ code: 'Digit1', key: '&' }).view).toBe(VIEWS.face); expect(actionOf({ code: 'Numpad1', key: '1', ctrlKey: true }).view).toBe(VIEWS.dos);
    expect(actionOf({ code: 'Digit3', key: '3' }).view).toBe(VIEWS.profil); expect(actionOf({ code: 'Digit7', key: '7' }).view).toBe(VIEWS.dessus);
    expect(actionOf({ code: 'Digit0', key: '0' }).do).toBe('recadrer'); expect(actionOf({ key: 'z' }).do).toBe('mode'); expect(actionOf({ key: 'G' })).toEqual({ do: 'transformer', mode: 'deplacer' });
    expect(actionOf({ key: 'z', ctrlKey: true }).do).toBe('annuler'); expect(actionOf({ key: 'Z', metaKey: true, shiftKey: true }).do).toBe('retablir'); expect(actionOf({ key: 'y', ctrlKey: true }).do).toBe('retablir');
    for (const e of [{ key: 'g', ctrlKey: true }, { key: 'z', altKey: true }, { key: 'k' }]) expect(actionOf(e)).toBeNull();
  });
  const setup = ({ focused = null, live = false } = {}) => {
    let press = null; const scene = {}, page = { activeElement: focused, body: {} }, actions = { annuler: vi.fn(), mode: vi.fn(), transformer: vi.fn(() => false) }, transform = { live, key: vi.fn(() => true) };
    vi.stubGlobal('addEventListener', (_, fn) => { press = fn; }); vi.stubGlobal('document', page);
    bindKeys({ active: () => true, scene, bar: { contains: () => false }, transform, actions });
    return { actions, transform, hit: (e) => { const event = { target: {}, preventDefault: vi.fn(), ...e }; press(event); return event.preventDefault.mock.calls.length; } };
  };
  it('se taisent dans un champ et dans le panneau, sauf Ctrl Z', () => {
    const typing = setup({ focused: { matches: () => true } }); expect(typing.hit({ key: 'z', ctrlKey: true })).toBe(0); expect(typing.actions.annuler).not.toHaveBeenCalled();
    const panel = setup({ focused: { matches: () => false } }); panel.hit({ key: 'z' }); expect(panel.actions.mode).not.toHaveBeenCalled(); expect(panel.hit({ key: 'z', ctrlKey: true })).toBe(1); expect(panel.actions.annuler).toHaveBeenCalledOnce();
  });
  it('laissent la touche au navigateur quand l’action n’a rien pu faire', () => { expect(setup().hit({ key: 'g' })).toBe(0); expect(setup().hit({ key: 'z' })).toBe(1); });
  it('vont au geste en cours, sauf Entrée sur un bouton', () => {
    const { transform, hit } = setup({ live: true }); expect(hit({ key: '4' })).toBe(1); expect(transform.key).toHaveBeenCalledOnce();
    expect(hit({ key: 'Enter', target: { closest: () => ({}) } })).toBe(0); expect(transform.key).toHaveBeenCalledOnce();
  });
});
