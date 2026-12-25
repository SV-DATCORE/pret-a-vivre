// Les rayons du vestiaire : pièces chargées à la demande, et ce que l'atelier montre en attendant.
import { describe, expect, it, vi } from 'vitest';
import { cleanCreation } from '../src/vestiaire/creation.js';
import { isLate, isMoulded, jackets, MODELS, partsOf, recuts, tucks, vesteDesign, vesteOf, VESTES } from '../src/garment/models.js';
import { actions, createStore, INITIAL } from '../src/state.js';
import { createDressing, createLeft, createPatience, isFetching, shownVeste } from '../src/studio/rayons.js';
import { createHistory } from '../src/vue/historique.js';

const files = { crayon: '/crayon', large: '/large', blouse: '/blouse', blazer: '/blazer' };
/** Un atelier de poche. `load` : lecture des fichiers. */
function dressing(load) {
  const geo = { garments: {} }, garments = {}, open = vi.fn((type) => { garments[type] = { type }; }), dress = vi.fn((type, part) => ({ type, part }));
  return { ...createDressing({ files, load, dress, geo, garments, open }), geo, garments, opened: open, dress };
}
const part = (url) => Promise.resolve({ url, sheet: [2.4] });

describe('rayons', () => {
  it('charge une pièce une seule fois, et la rend ensuite aussitôt', async () => {
    const load = vi.fn(part), { drapes } = dressing(load);
    expect(drapes.get('crayon')).toBeNull();
    const [a, b] = await Promise.all([drapes.open('crayon'), drapes.open('crayon')]);
    expect(a).toBe(b); expect(drapes.get('crayon')).toBe(a); expect(load).toHaveBeenCalledTimes(1);
    expect(drapes.all()).toEqual([a]);
  });
  it('la combinaison et le pantalon large partagent le même tissu', async () => {
    const load = vi.fn(part), { drapes } = dressing(load);
    expect(await drapes.open('combinaison')).toBe(await drapes.open('large'));
    expect(load).toHaveBeenCalledTimes(1);
  });
  it('un chargement raté se retente au choix suivant', async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error('réseau')).mockImplementation(part), { vestes } = dressing(load);
    await expect(vestes.open('blazer')).rejects.toThrow('Vérifiez la connexion');
    expect(vestes.get('blazer')).toBeNull();
    expect(await vestes.open('blazer')).toMatchObject({ type: 'veste-blazer' });
  });
  it('dit quand une pièce de la tenue se charge encore', async () => {
    const shelves = dressing(part), design = { ...INITIAL.design, type: 'blouse', bottom: 'crayon', veste: undefined };
    expect(isFetching(shelves, { ...design, type: 'chemise', bottom: 'trousers' })).toBe(false); expect(isFetching(shelves, design)).toBe(true);
    await shelves.tops.open('blouse'); expect(isFetching(shelves, design)).toBe(true);
    await shelves.drapes.open('crayon'); expect(isFetching(shelves, design)).toBe(false);
    const over = { ...design, type: 'chemise', veste: 'blazer' }; expect(isFetching(shelves, over)).toBe(true);
    await shelves.vestes.open('blazer'); expect(isFetching(shelves, over)).toBe(false);
  });
  it('un haut se range avec les autres avant son premier essayage', async () => {
    const { tops, geo, opened } = dressing(part);
    expect(await tops.open('blouse')).toBe(MODELS.blouse);
    expect(geo.garments.blouse.url).toBe('/blouse'); expect(opened).toHaveBeenCalledWith('blouse');
  });
  it('ne connaît que les pièces de son rayon', async () => {
    const load = vi.fn(part), { tops, drapes, vestes } = dressing(load);
    for (const [shelf, kind] of [[tops, 'tee'], [tops, 'constructor'], [drapes, 'trousers'], [drapes, undefined], [vestes, null], [vestes, 'toString']]) {
      expect(shelf.has(kind)).toBe(false); expect(shelf.get(kind)).toBeNull(); expect(await shelf.open(kind)).toBeNull();
    }
    expect(load).not.toHaveBeenCalled();
  });
  it('tant qu’un haut se charge, le mannequin garde ce qu’il porte', async () => {
    const shelves = dressing(part), base = { type: 'tee' }, patient = createPatience(({ type }) => shelves.tops.has(type) && !shelves.tops.get(type), base);
    const asked = { design: { type: 'blouse' }, set: 'salon' };
    expect(patient(asked)).toEqual({ design: base, set: 'salon' });
    const worn = { design: { type: 'polo' } };
    expect(patient(worn)).toBe(worn); expect(patient(asked).design).toBe(worn.design); expect(patient.worn).toBe(worn.design);
    await shelves.tops.open('blouse');
    expect(patient(asked)).toBe(asked);
  });
  it('une tenue prêtée au défilé ou à un export n’est jamais prise pour celle du visiteur', () => {
    const base = { type: 'tee' }, mine = { type: 'blouse' }, passage = { type: 'polo' }, late = { type: 'raglan' };
    const patient = createPatience(({ type }) => type === 'blouse' || type === 'raglan', base, (design) => design === mine);
    expect(patient({ design: passage }).design).toBe(passage); expect(patient({ design: late }).design).toBe(passage);
    expect(patient({ design: mine }).design).toBe(base); expect(patient.worn).toBe(base);
  });
});

describe('règles du vestiaire', () => {
  it('sait quels hauts arrivent après coup', () => {
    expect(Object.keys(MODELS).filter(isLate)).toEqual(['chemisier', 'blouse', 'raglan', 'bustier']);
    expect(isLate('constructor')).toBe(false); expect(isLate(undefined)).toBe(false);
  });
  it('un bustier se porte dessus, sans manches, dans une seule coupe', () => {
    expect(isMoulded('bustier')).toBe(true); expect(isMoulded('tee')).toBe(false);
    expect(tucks('bustier')).toBe(false); expect(recuts('bustier')).toBe(false); expect(recuts('blouse')).toBe(true);
    expect(partsOf('bustier')).not.toContain('manches');
  });
  it('une veste ne va ni sur une robe, ni sur une manche ample', () => {
    const worn = (design) => vesteOf({ port: 'libre', veste: 'blazer', ...design });
    expect(worn({ type: 'chemise' })).toBe('blazer'); expect(worn({ type: 'bustier' })).toBe('blazer');
    for (const type of ['robe', 'blouse', 'chemisier']) { expect(jackets(type)).toBe(false); expect(worn({ type })).toBeNull(); }
    expect(worn({ type: 'chemise', veste: 'cape' })).toBeNull(); expect(worn({ type: 'chemise', veste: undefined })).toBeNull();
  });
  it('un manteau tombe sur un pantalon ou une jupe étroite, jamais sur une jupe ample', () => {
    const coat = (bottom) => vesteOf({ type: 'chemise', port: 'rentre', veste: 'manteau', bottom });
    expect(coat('trousers')).toBe('manteau'); expect(coat('large')).toBe('manteau'); expect(coat('crayon')).toBe('manteau');
    for (const wide of ['plissee', 'godets', 'etages', 'traine']) expect(coat(wide)).toBeNull();
  });
  it('la veste vue seule est d’une couleur unie, sans logo', () => {
    const seen = vesteDesign({ type: 'chemise', veste: 'blazer', surtout: 'encre', drap: 'mat', corps: 'craie', motif: 'rayures', coupe: 'ample', zones: ['coeur'] });
    expect(seen).toMatchObject({ type: 'veste-blazer', corps: 'encre', manches: 'encre', motif: 'uni', tissu: 'mat', coupe: 'droite', zones: [] });
  });
  it('la veste d’avant reste en place tant que la suivante se charge', () => {
    const design = { type: 'chemise', port: 'rentre', bottom: 'crayon', veste: 'manteau' }, none = () => false;
    expect(shownVeste(design, 'blazer', () => true)).toBe('manteau');
    expect(shownVeste(design, 'blazer', none)).toBe('blazer'); expect(shownVeste(design, null, none)).toBeNull();
    expect(shownVeste({ ...design, veste: undefined }, 'blazer', none)).toBeNull();
    expect(shownVeste({ ...design, bottom: 'plissee', veste: 'blazer' }, 'manteau', none)).toBeNull();
  });
  it('chaque veste se ferme au-dessus de son ouverture', () => {
    for (const { closed: [low, high], hem, sleeve, cuff } of Object.values(VESTES)) { expect(low).toBeGreaterThan(hem); expect(high).toBeGreaterThan(low); expect(cuff).toBeGreaterThan(sleeve); }
  });
});

describe('état et mémoire', () => {
  const worn = actions.setDesign(INITIAL, { type: 'chemise', veste: 'blazer' });
  it('une veste choisie prend une couleur, et la garde', () => {
    expect(worn.design.surtout).toBe('noir');
    const red = actions.setDesign(worn, { surtout: 'garance' });
    expect(actions.setDesign(actions.setDesign(red, { veste: undefined }), { veste: 'manteau' }).design.surtout).toBe('garance');
  });
  it('la couleur de la veste ne se choisit que si elle est portée', () => {
    expect(partsOf('chemise', worn.design)).toContain('surtout'); expect(partsOf('chemise', { ...worn.design, veste: undefined })).not.toContain('surtout');
    const chosen = actions.set(worn, { part: 'surtout' });
    expect(actions.setDesign(chosen, { veste: undefined }).part).toBe('corps');
  });
  it('une pièce qui ne se charge pas laisse la place à celle qui est portée', () => {
    expect(actions.refuse(worn, 'veste', 'blazer', undefined).design.veste).toBeUndefined();
    expect(actions.refuse(worn, 'veste', 'manteau', undefined)).toBe(worn);
    expect(actions.refuse(actions.setDesign(INITIAL, { type: 'blouse' }), 'type', 'blouse', 'tee').design.type).toBe('tee');
  });
  it('une combinaison absente rend le short sorti d’avant', () => {
    const shorts = actions.setDesign(INITIAL, { type: 'chemise', port: 'libre', bottom: 'shorts' }), asked = actions.setDesign(shorts, { bottom: 'combinaison' });
    expect(asked.design.port).toBe('rentre');
    expect(actions.refuse(asked, 'bottom', 'combinaison', 'shorts').design).toMatchObject({ bottom: 'shorts', port: 'libre' });
    expect(actions.refuse(asked, 'bottom', 'combinaison', 'crayon').design).toMatchObject({ bottom: 'crayon', port: 'rentre' });
  });
  it('une combinaison ou un bustier absents rendent le haut rentré ou sorti comme il était', () => {
    const tucked = actions.setDesign(INITIAL, { type: 'chemise', port: 'rentre', bottom: 'crayon' }), loose = actions.setDesign(tucked, { port: 'libre' });
    const bustier = actions.setDesign(tucked, { type: 'bustier' }); expect(bustier.design.port).toBe('libre');
    expect(actions.refuse(bustier, 'type', 'bustier', 'chemise', 'rentre').design).toMatchObject({ type: 'chemise', port: 'rentre' });
    expect(actions.refuse(actions.setDesign(loose, { bottom: 'combinaison' }), 'bottom', 'combinaison', 'crayon', 'libre').design).toMatchObject({ bottom: 'crayon', port: 'libre' });
    // Le porté choisi pendant qu'une autre pièce se chargeait reste au visiteur.
    expect(actions.refuse(actions.setDesign(actions.setDesign(loose, { bottom: 'godets' }), { port: 'rentre' }), 'bottom', 'godets', 'crayon', 'libre').design).toMatchObject({ bottom: 'crayon', port: 'rentre' });
  });
  describe('une pièce absente rend celle d’avant avec son travail d’établi', () => {
    const own = { haut: { long: 0.05 }, bas: { long: -0.1 }, veste: { long: 0.02 } }, trims = { haut: { ourlet: 'volant' }, bas: { ourlet: 'perles' }, veste: { boutons: 'dore' } };
    const sewn = { ...worn, design: { ...worn.design, port: 'libre', bottom: 'crayon', garnitures: trims, retouches: own } };
    /** Un atelier où tout ce qu'on choisit manque : `fail` rend la pièce portée, comme le studio. */
    const shop = (start = sewn) => { let clock = 0; const store = createStore(start), left = createLeft(store), history = createHistory({ store, now: () => (clock += 1000) }); return { store, history, design: () => store.get().design, pick: (patch) => store.dispatch('setDesign', patch), fail: (key, asked, was) => store.dispatch('refuse', key, asked, was, 'libre', left.all) }; };
    it.each([['type', 'blouse', 'chemise'], ['bottom', 'godets', 'crayon'], ['veste', 'manteau', 'blazer']])('%s', (key, asked, was) => {
      const { pick, fail, design, history } = shop(); pick({ [key]: asked }); expect(design().retouches).not.toEqual(own);
      fail(key, asked, was); expect(design()).toMatchObject({ [key]: was, retouches: own, garnitures: trims }); expect(history.canUndo).toBe(false);
    });
    it('un haut absent qui avait emporté le bas le rend aussi, avec le sien', () => {
      const { pick, fail, design } = shop(); pick({ type: 'robe' }); expect(design().retouches?.bas).toBeUndefined(); fail('type', 'robe', 'chemise'); expect(design()).toMatchObject({ retouches: own, garnitures: trims });
    });
    it('deux pièces absentes à la suite rendent le dernier travail, pas un plus ancien', () => {
      const { store, pick, fail, design } = shop(); pick({ veste: 'manteau' }); store.dispatch('retouch', 'bas', { long: -0.2 }); pick({ bottom: 'godets' });
      fail('veste', 'manteau', 'blazer'); fail('bottom', 'godets', 'crayon'); expect(design().retouches).toEqual({ ...own, bas: { long: -0.2 } });
    });
    it('sans toucher à ce que le visiteur a changé ailleurs pendant l’attente', () => {
      const busy = shop(); busy.pick({ type: 'blouse' }); busy.store.dispatch('retouch', 'bas', { long: -0.2 }); busy.fail('type', 'blouse', 'chemise'); expect(busy.design().retouches).toEqual({ ...own, bas: { long: -0.2 } });
      const bare = shop(); bare.pick({ type: 'blouse' }); bare.store.dispatch('retouch', 'bas', null); bare.fail('type', 'blouse', 'chemise'); expect(bare.design().retouches.bas).toBeUndefined();
    });
    it('« Annuler » retrouve la pièce d’avant avec son travail, même après un autre changement', () => {
      const { pick, fail, design, history } = shop(); pick({ type: 'blouse' }); pick({ corps: 'garance' }); fail('type', 'blouse', 'chemise'); expect(design()).toMatchObject({ corps: 'garance', retouches: own });
      history.undo(); expect(design()).toMatchObject({ type: 'chemise', corps: sewn.design.corps, retouches: own, garnitures: trims }); expect(history.canUndo).toBe(false);
    });
    it('une combinaison sortie puis rentrée garde ses jambes retouchées', () => {
      const legs = { ...worn, design: { ...worn.design, port: 'rentre', bottom: 'combinaison', retouches: { bas: own.bas }, garnitures: { bas: trims.bas } } }, out = actions.setDesign(legs, { port: 'libre' });
      expect(actions.setDesign(out, { port: 'rentre' }).design).toMatchObject({ retouches: { bas: own.bas }, garnitures: { bas: trims.bas } });
      expect(actions.setDesign(legs, { bottom: 'crayon' }).design.retouches).toBeUndefined();
    });
    it('sans rien inventer pour une pièce qui n’en avait pas', () => {
      const { pick, fail, design } = shop({ ...sewn, design: { ...sewn.design, retouches: undefined, garnitures: undefined } }); pick({ type: 'blouse' }); fail('type', 'blouse', 'chemise');
      expect(design().retouches).toBeUndefined(); expect(design().garnitures).toBeUndefined();
    });
  });
  it('« Annuler » oublie une pièce qui n’a pas pu être chargée, et rend la bonne couleur à choisir', () => {
    let clock = 0;
    const store = createStore({ ...INITIAL }), history = createHistory({ store, now: () => (clock += 1000) });
    store.dispatch('setDesign', { type: 'chemise' }); store.dispatch('setDesign', { veste: 'blazer' }); store.dispatch('setDesign', { corps: 'encre' });
    store.dispatch('refuse', 'veste', 'blazer', undefined);
    expect(store.get().design).toMatchObject({ type: 'chemise', corps: 'encre' }); expect(store.get().design.veste).toBeUndefined();
    history.undo(); expect(store.get().design.veste).toBeUndefined();
    store.dispatch('setDesign', { veste: 'manteau' }); store.dispatch('set', { part: 'surtout' });
    history.undo(); expect(store.get().design.veste).toBeUndefined(); expect(store.get().part).toBe('corps');
    history.redo(); expect(store.get().design.veste).toBe('manteau');
  });
  it('« Annuler » oublie aussi une étoffe qui n’a pas pu être chargée : aucun pas ne reste sans effet', () => {
    let clock = 0; const store = createStore({ ...INITIAL }), history = createHistory({ store, now: () => (clock += 1000) });
    for (const [slot, id] of [['tissu', 'denim'], ['toile', 'tweed'], ['drap', 'cuir']]) {
      const before = store.get().design[slot]; store.dispatch('setDesign', { [slot]: id }); expect(history.canUndo).toBe(true);
      store.dispatch('refuse', slot, id, before); expect(store.get().design[slot]).toBe(before); expect(history.canUndo).toBe(false);
    }
  });
  it('un haut qui ne se rentre pas reste sorti, même si un lien dit le contraire', () => {
    const read = (type) => cleanCreation({ design: { ...worn.design, type, port: 'rentre' }, logo: INITIAL.logo }).design.port;
    expect(read('bustier')).toBe('libre'); expect(read('robe')).toBe('libre'); expect(read('chemise')).toBe('rentre');
  });
  it('une création gardée retrouve sa veste ; un nom inconnu disparaît', () => {
    const kept = cleanCreation({ design: { ...worn.design, drap: 'mat' }, logo: INITIAL.logo });
    expect(kept.design).toMatchObject({ veste: 'blazer', surtout: 'noir', drap: 'mat' });
    const odd = cleanCreation({ design: { ...worn.design, veste: 'constructor', surtout: 'or massif', drap: 'papier' }, logo: INITIAL.logo }).design;
    expect(odd.veste).toBeUndefined(); expect(odd.surtout).toBeUndefined(); expect(odd.drap).toBeUndefined();
  });
});
