// Le grand défilé : six passages à la suite, un noir entre deux, et la création du visiteur rendue intacte.
import { describe, expect, it, vi } from 'vitest';
import { PASSAGES } from '../src/collection.js';
import { SETS } from '../src/config.js';
import { createPetals, fallOf, LANDING, PETALS, SETTLED } from '../src/scene/petales.js';
import { begin, EXIT, jump, next } from '../src/studio/deroule.js';
import { createParade } from '../src/studio/parade.js';

const SKIRT = .4; // la jupe ample, mesurée à l'ourlet, avec un peu d'aisance
const DT = 1 / 60, LAST = PASSAGES.length - 1;
// Une marche simplifiée : trois secondes d'aller, deux de pose, une de demi-tour, puis le retour.
const walkAt = (t) => (t < 3 ? { step: 'aller', z: -1 + t } : t < 5 ? { step: 'pose', z: 2, posed: t > 3.5 } : t < 6 ? { step: 'demi-tour', z: 2 } : { step: 'retour', z: 2 - (t - 6) });
function play({ seconds = 200, ready = () => true, act = () => {} } = {}) {
  let state = begin(), clock = 0; const log = [state];
  for (let i = 0; i < seconds / DT; i++) {
    const before = state;
    state = act(i * DT, state) ?? next(state, { dt: DT, last: LAST, ready: ready(i * DT), ...walkAt(clock) });
    clock = state.phase === 'noir' ? 0 : clock + DT;
    if (state.phase !== before.phase || state.index !== before.index) log.push(state);
  }
  return { log, state };
}

describe('déroulé du grand défilé', () => {
  it('fait passer les six tenues dans l’ordre et finit sur la dernière', () => {
    const { log, state } = play();
    expect(log.filter((s) => s.phase === 'noir').map((s) => s.index)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(state).toMatchObject({ phase: 'fin', index: LAST, dark: 0 });
    expect(log.slice(-3).map((s) => s.phase)).toEqual(['marche', 'salut', 'fin']);
  });
  it('ne change de tenue que dans le noir complet', () => {
    let state = begin(), clock = 0;
    for (let i = 0; i < 9000; i++) {
      const before = state;
      state = next(state, { dt: DT, last: LAST, ready: true, ...walkAt(clock) }); clock = state.phase === 'noir' ? 0 : clock + DT;
      if (state.index !== before.index) expect(state.dark).toBe(1);
      expect(Math.abs(state.dark - before.dark)).toBeLessThan(.06);
    }
  });
  it('garde le noir tant que la tenue n’est pas prête', () => {
    const { log } = play({ seconds: 5.5, ready: (t) => t > 5 });
    expect(log.map((s) => s.phase)).toEqual(['baisse', 'noir', 'lever']);
    expect(play({ seconds: 4, ready: () => false }).state).toMatchObject({ phase: 'noir', dark: 1 });
  });
  it('attend que le dos se soit montré avant d’éteindre', () => {
    const lit = { ...begin(), phase: 'marche', index: 0, dark: 0 }, at = (step, z) => next(lit, { dt: DT, last: LAST, ready: true, step, z }).phase;
    expect(at('demi-tour', EXIT - 1)).toBe('marche'); expect(at('retour', EXIT + .1)).toBe('marche'); expect(at('retour', EXIT - .1)).toBe('baisse');
  });
  it('saute à un passage sans à-coup de lumière, même pendant que la salle se rallume', () => {
    const rising = { phase: 'lever', index: 1, next: 1, time: .3, dark: .6 }, moved = jump(rising, 4);
    expect(moved).toMatchObject({ phase: 'baisse', next: 4, index: 1 }); expect(moved.dark).toBeCloseTo(.6);
    expect(next(moved, { dt: DT, last: LAST, ready: true, step: 'aller', z: 0 }).dark).toBeGreaterThan(.6);
    expect(jump({ ...rising, phase: 'fin', dark: 0 }, 0)).toMatchObject({ phase: 'baisse', next: 0 });
  });
  it('dans le noir, un saut remplace la tenue attendue', () => {
    const moved = jump({ phase: 'noir', index: 1, next: 1, time: .3, dark: 1 }, 3);
    expect(next(moved, { dt: DT, last: LAST, ready: true, step: 'aller', z: 0 })).toMatchObject({ phase: 'noir', index: 3, dark: 1 });
  });
});

describe('passages', () => {
  it('ont chacun un décor connu, et la salle change au fil du défilé', () => {
    PASSAGES.forEach((p) => expect(Object.keys(SETS)).toContain(p.decor));
    expect(new Set(PASSAGES.map((p) => p.decor)).size).toBeGreaterThan(1);
  });
});

describe('pétales', () => {
  it('tombent, se posent au sol et y restent', () => {
    for (let i = 0; i < PETALS; i++) {
      const early = fallOf(i, 0), late = fallOf(i, 60), later = fallOf(i, 80);
      expect(early.y).toBeGreaterThan(2.5); expect(late.y).toBeCloseTo(LANDING, 3); expect(later).toEqual(late);
    }
  });
  it('ne coûtent plus rien une fois au sol', () => {
    const petals = createPetals(); petals.start(1.8); petals.update(SETTLED + 1);
    const { version } = petals.mesh.instanceMatrix; petals.update(1); expect(petals.mesh.instanceMatrix.version).toBe(version); expect(petals.mesh.visible).toBe(true);
    for (let i = 0; i < PETALS; i++) expect(fallOf(i, SETTLED)).toEqual(fallOf(i, SETTLED + 30));
  });
  it('ne traversent pas la mariée', () => {
    for (let i = 0; i < PETALS; i++) for (let t = 0; t < 16; t += .25) { const p = fallOf(i, t); if (p.y < 1.8) expect(Math.hypot(p.x, p.z)).toBeGreaterThan(SKIRT); }
  });
});

describe('scène prêtée au défilé', () => {
  const mine = { design: { type: 'tee' }, logo: { kind: 'texte' }, placements: { coeur: {} }, set: 'craie', mannequin: 'lin' };
  function setup({ dressed = true, calm = false } = {}) {
    let open = [];
    const looks = [], wardrobe = { dressed, wear: vi.fn(() => { looks.push(parade.look ?? mine); wardrobe.dressed = true; return new Promise((r) => { open.push(r); }); }), hide: vi.fn() };
    const show = { enter: vi.fn(), salute: vi.fn(), direct: vi.fn(), state: { step: 'aller', z: 0 } }, stage = { setMood: vi.fn() }, mannequin = { setFinish: vi.fn() }, dark = { set: vi.fn() }, petals = { start: vi.fn(), stop: vi.fn(), update: vi.fn() }, emit = vi.fn();
    const parade = createParade({ show, wardrobe, stage, mannequin, dark, petals, emit, calm, prepare: async () => {}, refit: vi.fn(), base: () => mine });
    const flush = async () => { for (let i = 0; i < 4; i++) { open.forEach((r) => r()); open = []; await new Promise((r) => setTimeout(r, 0)); } };
    const run = (seconds) => { for (let i = 0; i < seconds / DT; i++) parade.update(DT); };
    return { parade, wardrobe, show, stage, mannequin, dark, petals, emit, looks, flush, run };
  }
  it('habille le mannequin de la collection, dans son décor, puis rend la création et sa salle', async () => {
    const t = setup(); t.parade.start(); t.run(1); await t.flush();
    expect(t.looks[0]).toMatchObject({ design: PASSAGES[0].design, logo: PASSAGES[0].logo, placements: {}, set: PASSAGES[0].decor });
    expect(t.stage.setMood).toHaveBeenLastCalledWith(PASSAGES[0].decor); expect(t.show.enter).toHaveBeenCalledTimes(1);
    const left = t.parade.leave(); expect(t.parade.look).toBeNull(); await t.flush(); await left;
    expect(t.looks.at(-1)).toBe(mine); expect(t.stage.setMood).toHaveBeenLastCalledWith('craie'); expect(t.show.direct).toHaveBeenCalledWith('poser'); expect(t.petals.stop).toHaveBeenCalled();
    expect(t.wardrobe.hide).not.toHaveBeenCalled();
  });
  it('montre chaque griffe de près, du côté où elle est brodée', async () => {
    const t = setup(); t.parade.start(); t.run(1); await t.flush();
    const shots = async (i) => { t.parade.goTo(i); t.run(1.5); await t.flush(); return t.show.enter.mock.calls.at(-1)[0]; };
    expect(await shots(0)).toMatchObject({ pose: 'passage-griffe', retour: 'defile-face' });
    expect(await shots(2)).toMatchObject({ pose: 'defile-face', retour: 'passage-griffe' });
    // Un tour sur soi se filme en pied : de près, la jupe sortirait du cadre.
    expect(await shots(4)).toMatchObject({ pose: 'defile-face', retour: 'defile-face' });
    expect(await shots(5)).toMatchObject({ pose: 'passage-salut' });
  });
  it('change de mannequin quand la robe a la couleur du corps, puis remet celui du visiteur', async () => {
    const t = setup(); t.parade.start(); t.run(1); await t.flush();
    expect(t.mannequin.setFinish).toHaveBeenLastCalledWith('lin');
    t.parade.goTo(LAST); t.run(1.5); await t.flush();
    expect(PASSAGES[LAST].mannequin).toBeTruthy(); expect(t.mannequin.setFinish).toHaveBeenLastCalledWith(PASSAGES[LAST].mannequin);
    const left = t.parade.leave(); await t.flush(); await left;
    expect(t.mannequin.setFinish).toHaveBeenLastCalledWith('lin');
  });
  it('laisse le mannequin nu si rien n’était encore cousu', async () => {
    const t = setup({ dressed: false }); t.parade.start(); t.run(1); await t.flush();
    const left = t.parade.leave(); await t.flush(); await left;
    expect(t.wardrobe.hide).toHaveBeenCalledTimes(1);
  });
  it('quitter pendant que la tenue s’habille ne la fait pas entrer', async () => {
    const t = setup({ dressed: false }); t.parade.start(); t.run(1); await new Promise((r) => setTimeout(r, 0));
    expect(t.wardrobe.wear).toHaveBeenCalledTimes(1); expect(t.show.enter).not.toHaveBeenCalled();
    const left = t.parade.leave(); await t.flush(); await left;
    expect(t.show.enter).not.toHaveBeenCalled(); expect(t.looks.at(-1)).toBe(mine); expect(t.wardrobe.hide).toHaveBeenCalledTimes(1);
  });
  it('rallume la salle même si une griffe ne se charge pas', async () => {
    const t = setup(); t.wardrobe.wear.mockRejectedValue(new Error('griffe perdue')); t.parade.start(); t.run(1); await t.flush(); t.run(1.6);
    expect(t.emit).toHaveBeenCalledWith('error', expect.any(Error)); expect(t.dark.set).toHaveBeenLastCalledWith(0);
    await t.parade.leave(); t.run(1.2); expect(t.dark.set).toHaveBeenLastCalledWith(0); expect(t.stage.setMood).toHaveBeenLastCalledWith('craie');
  });
  it('garde une caméra fixe quand le visiteur préfère moins de mouvement', async () => {
    const t = setup({ calm: true }); t.parade.start(); t.run(1); await t.flush();
    expect(new Set(Object.values(t.show.enter.mock.calls[0][0]))).toEqual(new Set(['passage-fixe']));
  });
  it('quitter pendant un changement n’affiche jamais la tenue suivante', async () => {
    const t = setup(); t.parade.start(); t.run(1); // la première tenue est encore en cours d'habillage
    const left = t.parade.leave(); await t.flush(); await left;
    expect(t.show.enter).not.toHaveBeenCalled(); expect(t.parade.look).toBeNull();
    t.run(3); expect(t.show.enter).not.toHaveBeenCalled();
  });
  it('revenir au défilé avant la fin du départ le relance proprement', async () => {
    const t = setup(); t.parade.start(); t.run(1); await t.flush();
    const left = t.parade.leave(); t.parade.start(); await t.flush(); await left;
    expect(t.show.direct).not.toHaveBeenCalled();
    t.run(1); await t.flush(); expect(t.parade.look.design).toBe(PASSAGES[0].design);
  });
  it('annonce chaque passage', async () => {
    const t = setup(); t.parade.start(); t.run(1); await t.flush(); t.run(2);
    expect(t.emit.mock.calls.filter(([name]) => name === 'passage').map(([, v]) => [v.index, v.phase])).toEqual([[-1, 'baisse'], [0, 'noir'], [0, 'lever'], [0, 'marche']]);
  });
});
