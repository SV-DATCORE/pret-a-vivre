// Ce que la fenêtre du patron annonce, les vêtements qu'elle trouve sur le mannequin, et les tenues dessinées.
import { describe, expect, it } from 'vitest';
import { resolveDesign } from '../src/garment/design.js';
import { apercu, impression, papierPour, tissus } from '../src/patron/annonce.js';
import { preparer, ranger, vetementsDe } from '../src/patron/index.js';
import { lisse } from '../src/patron/traits.js';
import { INITIAL } from '../src/state.js';
import { garments, geo, read } from './outils.js';
import { boiteDe, corps, porte } from './patrons.js';

describe('papier', () => {
  it('propose celui du pays', () => { expect(papierPour(['fr-HT', 'fr'])).toBe('lettre'); expect(papierPour(['en-US'])).toBe('lettre'); expect(papierPour(['fr', 'fr-FR', 'en-US'])).toBe('a4'); expect(papierPour(['fr'])).toBe('a4'); expect(papierPour()).toBe('a4'); });
  it('compte les pages et le tissu', () => {
    const list = [preparer(porte('chemise'), corps('elancee')), preparer(porte('crayon'), corps('elancee'))], a4 = ranger(list, 'a4'), roll = ranger(list, 'grand');
    expect(impression(a4, 'a4')).toBe(`${a4.feuille.pages.length} pages à assembler.`); expect(impression(roll, 'grand')).toMatch(/^Une feuille de 90 cm de large, 1,[5-9] m en tout\.$/); expect(impression({ feuille: null }, 'a4')).toMatch(/se trace sur le tissu/); expect(impression({ feuille: { ...a4.feuille, pages: [1] } }, 'a4')).toBe('Une seule page.'); expect(impression({ feuille: { hauts: [4.8, 1] } }, 'grand')).toMatch(/^2 feuilles .* 5,8 m/);
    expect(tissus(list)).toBe('Tissu : chemise, 1,5 m en 140 cm ; jupe crayon, 0,7 m en 140 cm.'); expect(tissus([{ nom: 'Robe', metrages: [null] }])).toMatch(/laize de 150 cm ou plus/);
    const view = apercu(a4, 'a4'); expect(view.pages.filter((p) => !p.vide)).toHaveLength(a4.feuille.pages.length); expect(view.pages[0].code).toBe('A1'); expect(view.pieces).toHaveLength(a4.vetements.flatMap((v) => v.pieces).length); expect([view.w, view.h]).toEqual([a4.feuille.colonnes * 190, a4.feuille.rangs * 254]);
    const numbers = view.pieces.flatMap(({ d }) => [...d.matchAll(/(-?\d+) (-?\d+)/g)].map((m) => [Number(m[1]), Number(m[2])])), [x0, y0, x1, y1] = boiteDe(numbers); expect(x0 >= 0 && y0 >= 0 && x1 <= view.w && y1 <= view.h).toBe(true);
    expect(apercu(roll, 'grand')).toMatchObject({ w: 880, pages: [{ code: '', vide: false }] }); expect(apercu({ vetements: [], feuille: null }, 'a4')).toBeNull();
  });
  it('numérote les pièces à la suite', () => { const { vetements } = ranger([preparer(porte('tee'), corps('elancee')), preparer(porte('shorts'), corps('elancee'))], 'a4'); expect(vetements.flatMap((v) => v.pieces.map((p) => p.numero))).toEqual([1, 2, 3, 4, 5]); });
});

describe('vêtements portés', () => {
  const file = (name) => read(`src/assets/vestiaire/${name}.bin`), studio = { geo, garments, drapes: new Map([['crayon', file('crayon')]]), vestes: new Map([['blazer', file('blazer')]]) }, roles = (more) => vetementsDe(studio, resolveDesign({ ...INITIAL.design, ...more })).map((w) => [w.role, w.kind]);
  it('les trouve tous, du haut à la veste', () => { expect(roles({ type: 'chemise', bottom: 'trousers' })).toEqual([['haut', null], ['bas', 'trousers']]); expect(roles({ type: 'chemise', bottom: 'crayon', veste: 'blazer' })).toEqual([['haut', null], ['bas', 'crayon'], ['veste', 'blazer']]); expect(roles({ type: 'robe' })).toEqual([['haut', null]]); });
});

describe('tenue dessinée', () => {
  const zigzag = Array.from({ length: 41 }, (_, k) => [k * 0.005, (k % 4 < 2 ? 0.003 : -0.003) + (k * 0.005) ** 2]);
  it('efface les dents, garde les bouts', () => {
    const smooth = lisse(zigzag), bumps = (path) => path.slice(1, -1).reduce((s, p, i) => s + Math.abs(p[1] - (path[i][1] + path[i + 2][1]) / 2), 0); expect(bumps(smooth)).toBeLessThan(bumps(zigzag) / 6); expect(smooth[0]).toEqual(zigzag[0]); smooth.at(-1).forEach((v, k) => expect(v).toBeCloseTo(zigzag.at(-1)[k], 6)); expect(lisse([[0, 0], [0.004, 0]])).toHaveLength(2);
  });
  it('garde un vrai angle', () => { const vee = [[0, 0], [0.1, -0.1], [0.2, 0]], low = Math.min(...lisse(vee).map((p) => p[1])); expect(low).toBeLessThan(-0.098); });
});
