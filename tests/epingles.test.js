// Les épingles de l'établi : où elles se piquent, et ce que leur geste demande.
import { Bone, Group, PerspectiveCamera, Scene } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { BONES } from '../src/body/skeleton.js';
import { beltHidden } from '../src/garment/cover.js';
import { loopsOf } from '../src/garment/couches.js';
import { drapedDesign, enrollDraped, MODELS, retouchable } from '../src/garment/models.js';
import { createTailor, handlesOf, valueOf } from '../src/studio/epingles.js';
import { createStore, INITIAL } from '../src/state.js';
import { at, garments, read } from './outils.js';

const base = { type: 'tee', port: 'libre', coupe: 'droite', bottom: 'godets' };
const godets = read('src/assets/vestiaire/godets.bin'), blazer = read('src/assets/vestiaire/blazer.bin'); enrollDraped('godets', godets);
const placesOf = (part, design, piece) => Object.groupBy(handlesOf(part, retouchable(design, piece)).map((h) => ({ ...h, p: at(part.position, h.at) })), (h) => h.field);

describe('les bords d’une pièce', () => {
  it('un tee a quatre bords : encolure, ourlet et deux manches, chacun fermé', () => {
    const loops = loopsOf(garments.tee.simTris); expect(loops).toHaveLength(4);
    for (const loop of loops) { expect(new Set(loop).size).toBe(loop.length); expect(Math.hypot(...at(garments.tee.position, loop[0]).map((v, k) => v - at(garments.tee.position, loop.at(-1))[k]))).toBeLessThan(0.05); }
  });
});

describe('où se piquent les épingles', () => {
  it('sur le tee : l’ourlet et l’encolure devant, une par manche et une de chaque côté de la taille', () => {
    const { long, col, manche, taille } = placesOf(garments.tee, base, 'haut');
    expect(long).toHaveLength(1); expect(long[0].p[2]).toBeGreaterThan(0); expect(col[0].p[1]).toBeGreaterThan(1.4); expect(Math.abs(col[0].p[0])).toBeLessThan(0.02);
    expect(manche.map((h) => Math.sign(h.p[0]))).toEqual(manche.map((h) => h.side)); expect(new Set(manche.map((h) => h.side)).size).toBe(2);
    expect(taille.map((h) => Math.sign(h.p[0])).sort()).toEqual([-1, 1]); taille.forEach((h) => expect(h.p[1]).toBeCloseTo(1.133, 1));
  });
  it('sur une jupe : l’ourlet devant, l’ampleur de part et d’autre', () => {
    const { long, ample } = placesOf(godets, base, 'bas');
    expect(long[0].p[2]).toBeGreaterThan(0); expect(ample.map((h) => Math.sign(h.p[0])).sort()).toEqual([-1, 1]); expect(Math.min(...ample.map((h) => Math.abs(h.p[0])))).toBeGreaterThan(0.15);
  });
  it('sur une veste ouverte : au bas du devant, pas sur le revers', () => {
    const { long, manche } = placesOf(blazer, { ...base, veste: 'blazer' }, 'veste');
    expect(long[0].p[1]).toBeLessThan(1); expect(long[0].p[2]).toBeGreaterThan(0); expect(manche).toHaveLength(2);
  });
  it('aucune sur ce qui ne se retouche pas', () => { expect(handlesOf(garments.tee, {})).toEqual([]); });
  it('la taille part de la coupe choisie', () => { expect(valueOf({ ...base, coupe: 'ample' }, 'taille')).toBe(1); expect(valueOf({ ...base, retouches: { haut: { taille: -0.4 } } }, 'taille')).toBe(-0.4); expect(valueOf(base, 'long')).toBe(0); });
});

function bench() {
  const store = createStore({ ...INITIAL, design: { ...INITIAL.design, ...base, zones: [] } }), camera = new PerspectiveCamera(30, 1, 0.1, 20); camera.position.set(0, 1.2, 4); camera.lookAt(0, 1.2, 0); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  const cloth = (part) => ({ pos: part.position, normal: Float32Array.from(part.position, (v, i) => (i % 3 === 1 ? 0 : v)) }), top = { type: 'tee', fit: 'a', tailored: garments.tee, cloth: cloth(garments.tee), drafting: false }, skirt = { type: 'bas-godets', fit: 'b', tailored: godets, cloth: cloth(godets), drafting: false };
  const mannequin = { root: new Group(), bones: BONES.map(() => new Bone()) }, refresh = vi.fn(), look = () => store.get().design;
  const worn = { top };
  const tailor = createTailor({ scene: new Scene(), rig: { camera }, mannequin, store, refresh, size: () => ({ w: 800, h: 800 }), pieces: () => [{ piece: 'haut', garment: worn.top, design: look(), look: look() }, { piece: 'bas', garment: skirt, design: drapedDesign(look()), look: look() }] });
  tailor.update(true);
  const head = (piece, field) => tailor.heads().find((h) => h.piece === piece && h.field === field);
  return { store, tailor, top, skirt, worn, refresh, head };
}
describe('tirer une épingle', () => {
  it('vers le haut raccourcit, au demi-centimètre, et n’écrit qu’une pièce', () => {
    const { store, tailor, top, head } = bench(), [x, y] = head('haut', 'long').at;
    expect(tailor.take(x + 5, y, 'mouse')).toMatchObject({ piece: 'haut', field: 'long' }); expect(top.drafting).toBe(true);
    tailor.pull(x + 5, y - 40); tailor.update(true);
    const { retouches } = store.get().design; expect(retouches.haut.long).toBeLessThan(-0.05); expect((retouches.haut.long * 200) % 1).toBeCloseTo(0, 6); expect(retouches.bas).toBeUndefined();
    expect(tailor.drop()).toBe(true); expect(top.drafting).toBe(false); expect(tailor.pulling).toBe(false);
  });
  it('ne dépasse jamais les bornes de la pièce, et revenir au départ efface la retouche', () => {
    const { store, tailor, head } = bench(), [x, y] = head('bas', 'long').at, [short] = retouchable(store.get().design, 'bas').long;
    tailor.take(x, y, 'mouse'); tailor.pull(x, y - 700); tailor.drop(); expect(store.get().design.retouches.bas.long).toBeCloseTo(short, 6);
    const again = bench(), [u, v] = again.head('bas', 'long').at; again.tailor.take(u, v, 'mouse'); again.tailor.pull(u, v - 60); again.tailor.update(true); again.tailor.pull(u, v); expect(again.tailor.drop()).toBe(false); expect(again.store.get().design.retouches).toBeUndefined();
  });
  it('au doigt, l’épingle s’attrape de plus loin ; ailleurs, on tourne la scène', () => {
    const { tailor, head } = bench(), [x, y] = head('haut', 'long').at;
    expect(tailor.under(x, y + 26, 'mouse')).toBeNull(); expect(tailor.under(x, y + 26, 'touch')?.field).toBe('long'); expect(tailor.take(20, 20, 'touch')).toBeNull(); expect(tailor.drop()).toBe(false);
  });
  it('cachées par le rendu réaliste, elles laissent le curseur du panneau finir son geste au brouillon', () => {
    const { store, tailor, top, head } = bench(), [x, y] = head('haut', 'long').at; tailor.slide('haut', 'long', -0.1); tailor.update(true, true);
    expect(tailor.pulling).toBe(true); expect(top.drafting).toBe(true); expect(tailor.root.visible).toBe(false); expect(store.get().design.retouches.haut.long).toBeCloseTo(-0.1, 6);
    tailor.drop(); expect(tailor.take(x, y, 'mouse')).toBeNull(); tailor.update(true); expect(tailor.root.visible).toBe(true);
  });
  it('cachées (rendu réaliste, tenue en vol), les épingles ne s’attrapent plus : on tourne la scène', () => {
    const { tailor, head } = bench(), [x, y] = head('haut', 'long').at; tailor.update(false);
    expect(tailor.take(x, y, 'touch')).toBeNull(); expect(tailor.hover(x, y, 'mouse')).toBeNull(); tailor.update(true); expect(tailor.under(x, y, 'mouse')?.field).toBe('long');
  });
  it('le curseur du panneau fait la même chose, et reposer sans changer ne recoupe pas deux fois', () => {
    const { store, tailor, refresh } = bench(); tailor.slide('haut', 'long', -0.1); tailor.update(true); expect(store.get().design.retouches.haut.long).toBeCloseTo(-0.1, 6);
    tailor.drop(); expect(refresh).toHaveBeenCalledTimes(1); expect(store.get().design.retouches.haut.long).toBeCloseTo(-0.1, 6);
  });
  it('une pièce changée en plein geste n’en reste pas au brouillon', () => {
    const { tailor, top, skirt, head, worn } = bench(); tailor.take(...head('haut', 'long').at, 'mouse'); expect(top.drafting && skirt.drafting).toBe(true);
    const other = { ...top, drafting: false }; worn.top = other; tailor.drop(); expect([top, skirt, other].map((g) => g.drafting)).toEqual([false, false, false]);
  });
  it('fermer l’établi en plein geste repique l’épingle', () => {
    const { tailor, top, head } = bench(), shown = []; tailor.subscribe((v) => shown.push(v)); tailor.take(...head('haut', 'long').at, 'mouse'); tailor.update(true); expect(shown.at(-1)).toMatchObject({ field: 'long', held: true });
    tailor.update(false); expect(top.drafting).toBe(false); expect(tailor.pulling).toBe(false); expect(shown.at(-1)).toBeNull();
  });
});

it('sous une veste raccourcie, la ceinture se voit tout entière', () => {
  const worn = { type: 'chemise', port: 'rentre', bottom: 'trousers', veste: 'blazer' };
  expect(beltHidden(worn)).toBe(true); expect(beltHidden({ ...worn, retouches: { veste: { long: -0.14 } } })).toBe(false); expect(beltHidden({ ...worn, veste: undefined })).toBe(false); expect(MODELS.chemise).toBeDefined();
});
