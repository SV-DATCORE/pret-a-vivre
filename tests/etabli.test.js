// L'établi à l'écran : un geste au curseur, une séance photo interrompue, la planche à tissus, et le clavier quand un bouton disparaît.
import { PerspectiveCamera, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPlank } from '../src/coupon/planche.js';
import { drapedDesign } from '../src/garment/models.js';
import { createStore, INITIAL } from '../src/state.js';
import { valueOf } from '../src/studio/epingles.js';
import { createBench } from '../src/ui/panels/etabli.js';
import { createCloths } from '../src/ui/panels/tissus.js';
import { createHold } from '../src/ui/tenir.js';
import { createCompare } from '../src/versions/comparer.js';
import { createHistory } from '../src/vue/historique.js';
import { openPage } from './page.js';

vi.mock('../src/dessin/image.js', () => ({ ACCEPTS: 'image/*', openDrawing: async (file) => ({ vue: file.vue }) }));
let page = null;
beforeEach(() => { page = openPage(); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const settled = () => new Promise((r) => { setTimeout(r, 0); });

describe('emprunter la scène', () => {
  const setup = (paused) => { const loop = { paused, pause: vi.fn(() => { loop.paused = true; }), resume: vi.fn(() => { loop.paused = false; }) }, house = { held: false }; return { loop, house, hold: createHold({ loop, house }) }; };
  it('arrête l’affichage, tient les commandes, puis rend les deux même après un échec', async () => {
    const { loop, house, hold } = setup(false);
    await expect(hold(async () => { expect(loop.paused).toBe(true); expect(house.held).toBe(true); throw new Error('raté'); })).rejects.toThrow('raté');
    expect(loop.paused).toBe(false); expect(house.held).toBe(false);
  });
  it('ne relance pas un affichage qu’une table ouverte avait arrêté', async () => { const { loop, house, hold } = setup(true); await hold(async () => {}); expect(loop.resume).not.toHaveBeenCalled(); expect(house.held).toBe(false); });
});

describe('comparer deux versions', () => {
  function setup() {
    const camera = new PerspectiveCamera(30, 4 / 3, 0.1, 20); camera.position.set(0, 1, 5); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
    const angles = { az: 0, el: 0 }, log = { left: [], failed: [], worn: [] }, state = { idle: false, broken: false };
    const studio = {
      renderer: { domElement: page.canvas }, render() {}, advance() {}, show: { direct() {} }, repose() {}, mannequin: { root: { position: new Vector3(), updateMatrixWorld() {} } }, rig: { angles, orbit: { zoom: 1 }, shot: 'tenue', camera, steady: vi.fn() },
      async borrow(next, work) { if (state.broken) throw new Error('pièce absente'); log.worn.push(next.name ?? 'en cours'); return work(); },
    };
    document.body.dataset.vue = 'matiere';
    const compare = createCompare({ studio, canvas: page.canvas, hold: async (work) => work(), idle: () => state.idle, onChange: (left) => { if (left) log.left.push(left); }, onFail: (e) => log.failed.push(e.message) });
    return { compare, studio, angles, log, state, kept: { name: 'gardée' } };
  }
  const until = (compare) => vi.waitFor(() => expect(compare.shooting).toBe(false));
  it('prend les deux photos, puis donne le fil au clavier', async () => {
    const { compare, kept, log, studio } = setup(); await compare.open(kept);
    expect(compare.on).toBe(true); expect(compare.shooting).toBe(false); expect(log.worn).toEqual(['gardée', 'en cours']); expect(document.activeElement.getAttribute('aria-label')).toContain('version gardée'); expect(studio.rig.steady).toHaveBeenCalledWith(true);
    document.activeElement.fire('keydown', { key: 'Escape' });
    expect(compare.on).toBe(false); expect(log.left).toEqual([true]); expect(studio.rig.steady).toHaveBeenLastCalledWith(false);
  });
  it('fermée pendant la séance, elle ne montre rien et reste fermée', async () => {
    const { compare, kept, log } = setup(), shooting = compare.open(kept);
    expect(compare.shooting).toBe(true); compare.close(); await shooting;
    expect(compare.on).toBe(false); expect(compare.shooting).toBe(false); expect(log.failed).toEqual([]); expect(page.body.find((n) => n.classes.has('vs-gardee')).kids).toEqual([]);
  });
  it('reprend les photos quand la vue tournée s’arrête, jamais quand la scène est à d’autres', async () => {
    const { compare, kept, log, angles, state } = setup(); await compare.open(kept);
    page.frame(0); state.idle = true; angles.az = 1; page.frame(100); page.frame(900); expect(log.worn).toHaveLength(2);
    state.idle = false; page.frame(1000); page.frame(1200); expect(compare.shooting).toBe(false); page.frame(1400); expect(compare.shooting).toBe(true);
    await until(compare); expect(log.worn).toHaveLength(4);
  });
  it('se ferme si une version ne peut plus être enfilée, et le dit une fois', async () => {
    const { compare, kept, log, state } = setup(); state.broken = true; await compare.open(kept);
    expect(compare.on).toBe(false); expect(log.failed).toEqual(['pièce absente']);
  });
  it('se ferme quand on passe à une autre vue', async () => { const { compare, kept } = setup(); await compare.open(kept); document.body.dataset.vue = 'fils'; page.frame(10); expect(compare.on).toBe(false); });
});

describe('les mesures au curseur', () => {
  function setup(patch = {}) {
    const store = createStore({ ...INITIAL, step: 'tenue', tab: 'etabli', outil: 'mesures', design: { ...INITIAL.design, type: 'tee', port: 'libre', coupe: 'droite', bottom: 'godets', zones: [], ...patch } });
    const history = createHistory({ store, now: () => 0 }), alone = { haut: (d) => d, bas: drapedDesign }; let asked = null;
    // Le tailleur recoupe à chaque pas, comme sur une machine rapide.
    const tailor = { subscribe() {}, get pulling() { return Boolean(asked); }, slide(piece, field, v) { asked = [piece, field, v]; store.dispatch('retouch', piece, { [field]: v }); }, drop: vi.fn(() => { asked = null; }) };
    const bench = createBench({ store, studio: { tailor, renderer: { domElement: page.canvas }, rig: { to() {}, steady() {} } }, view: () => ({ history, setMode() {} }), hold: async (work) => work(), idle: () => false, photo: async () => null, notify() {}, host: page.body });
    page.body.append(bench.root); store.subscribe((s, b) => bench.update(s, b)); bench.update(store.get());
    const slider = (id) => page.body.find(id), slide = (input, ...values) => values.forEach((v) => { input.value = String(v); input.fire('input'); });
    return { store, history, tailor, slider, slide, value: (piece, field) => valueOf(alone[piece](store.get().design), field) };
  }
  it('dix recoupes d’un même geste ne font qu’un pas à annuler', () => {
    const { history, slider, slide, value } = setup(), input = slider('retouche-haut-long');
    slide(input, -2, -4, -6, -8, -10); input.fire('change'); expect(value('haut', 'long')).toBeCloseTo(-0.05, 6);
    slide(input, -12); input.fire('change'); history.undo(); expect(value('haut', 'long')).toBeCloseTo(-0.05, 6); history.undo(); expect(value('haut', 'long')).toBe(0); expect(history.canUndo).toBe(false);
  });
  it('au clavier, des flèches rapprochées ne font qu’un pas à annuler', () => {
    const { history, slider, slide, value } = setup(), input = slider('retouche-haut-long');
    for (const v of [-1, -2, -3, -4]) { input.fire('keydown', { key: 'ArrowLeft' }); slide(input, v); input.fire('change'); }
    expect(value('haut', 'long')).toBeCloseTo(-0.02, 6); history.undo(); expect(value('haut', 'long')).toBe(0); expect(history.canUndo).toBe(false); history.redo();
    input.fire('pointerdown'); slide(input, -10); input.fire('change'); history.undo(); expect(value('haut', 'long')).toBeCloseTo(-0.02, 6);
  });
  it('revenu à son départ, le curseur ne dit pas qu’il a changé : la main levée termine le geste', () => {
    const { store, history, tailor, slider, slide, value } = setup(), input = slider('retouche-haut-long');
    slide(input, -6, 0); input.fire('pointerup'); expect(tailor.drop).toHaveBeenCalledTimes(1); input.fire('change'); expect(tailor.drop).toHaveBeenCalledTimes(1);
    const before = store.get().design; slide(input, -10); input.fire('change'); history.undo(); expect(store.get().design).toBe(before); expect(value('haut', 'long')).toBe(0);
  });
  it('chaque curseur dit sa pièce, et « Coupe d’origine » rend le clavier au premier', () => {
    const { slider, slide, value } = setup(), top = slider('retouche-haut-long'), skirt = slider('retouche-bas-long');
    expect(top.getAttribute('aria-label')).not.toBe(skirt.getAttribute('aria-label')); expect(top.getAttribute('aria-label')).toMatch(/^Longueur, /);
    slide(top, -6); top.fire('change'); const back = page.body.find((n) => n.tag === 'button' && n.textContent === 'Coupe d’origine' && n.offsetParent);
    back.focus(); back.click(); expect(value('haut', 'long')).toBe(0); expect(back.hidden).toBe(true); expect(document.activeElement).toBe(top);
  });
  it('« Tout enlever » rend le clavier au premier choix', () => {
    const { store } = setup(); store.dispatch('set', { outil: 'finitions' }); store.dispatch('trim', 'haut', { ourlet: 'volant' });
    const bare = page.body.find('Tout enlever'); bare.focus(); bare.click(); expect(store.get().design.garnitures?.haut ?? {}).toEqual({}); expect(document.activeElement.checked).toBe(true); expect(document.activeElement.offsetParent).not.toBeNull();
  });
});

describe('la planche à tissus', () => {
  const photo = (seed) => ({ vue: { width: 600, height: 400, seed } });
  function setup() {
    const store = createStore({ ...INITIAL, design: { ...INITIAL.design, type: 'chemise', bottom: 'godets' } }), cuts = [];
    const plank = createPlank({ host: page.body, onOpen() {}, onClose() {}, onCut: (cloth, piece) => { cuts.push(piece); const { sur = [] } = store.get().design.coupon ?? {}; store.dispatch('setCoupon', { ...cloth, sur: piece ? [...sur, piece] : sur }); } });
    const cloth = { open: vi.fn((piece, file = null, fresh = false) => plank.open(piece, file, fresh)), holds: (id) => Boolean(id) && plank.cut === id }, cloths = createCloths({ store, cloth });
    page.body.append(cloths.root); store.subscribe(cloths.update); cloths.update(store.get());
    const press = (label) => { const b = page.body.find((n) => n.tag === 'button' && n.textContent === label && n.offsetParent); b.focus(); b.click(); return b; }, picker = page.body.find((n) => n.getAttribute('type') === 'file');
    const lay = async (seed) => { picker.files = [photo(seed)]; picker.fire('change'); await settled(); }, share = () => page.body.find('tissu-decoupe').value;
    const cut = async () => { const sew = page.body.find('Couper dans ce tissu'); await vi.waitFor(() => expect(sew.disabled).toBe(false)); sew.click(); await settled(); };
    return { store, plank, cuts, press, lay, cut, share, sheet: () => page.body.find((n) => n.classes.has('pt-photo')).kids[0], coupon: () => store.get().design.coupon };
  }
  it('coupe la pièce regardée et passe le clavier à « Recadrer »', async () => {
    const { press, lay, cut, coupon, plank } = setup(); press('Photographier un tissu'); await lay(1); await cut();
    expect(coupon().sur).toEqual(['haut']); expect(plank.opened).toBe(false); expect(plank.cut).toBe(coupon().id); expect(document.activeElement.textContent).toBe('Recadrer');
  });
  it('recadrer garde les pièces déjà coupées, sans en ajouter', async () => {
    const { store, press, lay, cut, coupon, cuts } = setup(); press('Photographier un tissu'); await lay(1); await cut(); store.dispatch('setCoupon', { sur: ['bas'] });
    press('Recadrer'); await cut(); expect(cuts).toEqual(['haut', null]); expect(coupon().sur).toEqual(['bas']);
    store.dispatch('setCoupon', { sur: [] }); press('Recadrer'); await cut(); expect(coupon().sur).toEqual(['haut']); // sans aucune, celle qu'on regarde
  });
  it('« Autre photo » puis « Fermer » ne perd ni la photo, ni la découpe', async () => {
    const { press, lay, cut, share, sheet, plank, coupon } = setup(); press('Photographier un tissu'); await lay(1);
    const size = page.body.find('tissu-decoupe'); size.value = '40'; size.fire('input'); await cut();
    press('Autre photo'); expect(page.body.find((n) => n.classes.has('pt-accueil')).hidden).toBe(false); await lay(2); expect(sheet().seed).toBe(2); expect(share()).toBe('72'); press('Fermer'); await settled();
    press('Recadrer'); expect(sheet().seed).toBe(1); expect(share()).toBe('40'); expect(page.body.find((n) => n.classes.has('pt-accueil')).hidden).toBe(true);
    const { id } = coupon(); await cut(); expect(coupon().id).toBe(id); expect(plank.cut).toBe(id);
  });
  it('« Retirer » rend le clavier à « Photographier un tissu »', async () => { const { press, lay, cut, coupon } = setup(); press('Photographier un tissu'); await lay(1); await cut(); press('Retirer'); expect(coupon()).toBeUndefined(); expect(document.activeElement.textContent).toBe('Photographier un tissu'); });
});
