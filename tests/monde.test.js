// Le voyage dans la maison : haltes, gestes, trajets et images clés.
import { describe, expect, it } from 'vitest';
import { createVoyage, readKeys, smooth, span, STOPS } from '../src/monde/voyage.js';
import { cageAt } from '../src/monde/crinoline.js';
import { fromDrag, fromKey, fromWheel } from '../src/monde/gestes.js';
import { toneAt } from '../src/monde/visite.js';

const DT = 1 / 60;
const play = (voyage, seconds) => { const seen = []; for (let i = 0; i < seconds / DT; i++) seen.push(voyage.update(DT)); return seen; };
const steepest = (seen) => Math.max(...seen.slice(1).map((v, i) => Math.abs(v - seen[i]) / DT));

describe('courbes', () => {
  it('adoucit et borne', () => {
    expect([smooth(-1), smooth(0), smooth(0.5), smooth(1), smooth(4)]).toEqual([0, 0, 0.5, 1, 1]);
    expect(span(2, 1, 3)).toBe(0.5);
  });
  it('passe par chaque image clé et s’y arrête quand c’est une halte', () => {
    const keys = [{ t: 0, at: [0, 1], fov: 30, rest: 1 }, { t: 1, at: [2, 3], fov: 40 }, { t: 3, at: [2, 0], fov: 20, rest: 1 }];
    keys.forEach((k) => { const v = readKeys(keys, k.t); expect(v.fov).toBeCloseTo(k.fov, 6); k.at.forEach((x, i) => expect(v.at[i]).toBeCloseTo(x, 6)); });
    expect(Math.abs(readKeys(keys, 0.01).at[0])).toBeLessThan(0.002);
    expect(readKeys(keys, 9)).toEqual(readKeys(keys, 3));
    expect(readKeys(keys, 1)).not.toHaveProperty('rest');
  });
});

describe('voyage', () => {
  it('part du seuil et compte six haltes', () => {
    const v = createVoyage();
    expect(STOPS).toHaveLength(6); expect([v.t, v.stop, v.moving]).toEqual([0, 0, false]);
  });
  it('un cran de molette suffit pour rejoindre la halte suivante, sans à-coup', () => {
    const v = createVoyage(); v.push(0.15);
    const seen = play(v, 7);
    expect(v.t).toBe(1); expect(v.moving).toBe(false);
    expect(steepest(seen)).toBeLessThan(0.8);
  });
  it('un effleurement ramène à la halte de départ', () => {
    const v = createVoyage({ start: 2 }); v.push(0.06); play(v, 5);
    expect(v.t).toBe(2);
  });
  it('recule aussi, et ne sort jamais du fil', () => {
    const v = createVoyage({ start: 1 }); v.push(-0.2); play(v, 7); expect(v.t).toBe(0);
    v.push(-3); play(v, 5); expect(v.t).toBe(0);
    v.push(40); play(v, 9); expect(v.t).toBe(5);
  });
  it('va droit à une halte lointaine', () => {
    const v = createVoyage(); v.go(4); expect(v.moving).toBe(true);
    const seen = play(v, 8);
    expect(v.t).toBe(4); expect(seen.every((x, i) => i === 0 || x >= seen[i - 1])).toBe(true);
    v.go(4); expect(v.moving).toBe(false);
  });
  it('en trajet, l’élan du même geste ne coupe rien ; le geste contraire reprend la main', () => {
    const v = createVoyage(); v.go(1); play(v, 1.5); v.push(0.05); play(v, 4); expect(v.t).toBe(1);
    v.go(2); play(v, 1.5); const here = v.t; v.push(-0.2); play(v, 0.2); expect(v.t).toBeLessThan(here); play(v, 7); expect(v.t).toBe(1);
  });
  it('en trajet, un geste appuyé dans le même sens continue plus loin', () => {
    const v = createVoyage(); v.go(1); play(v, 2.2); for (let i = 0; i < 4; i++) { v.push(0.15); v.update(DT); } play(v, 9);
    expect(v.t).toBeGreaterThanOrEqual(1);
  });
  it('sans animation, passe d’une halte à l’autre d’un coup, une par geste', () => {
    const v = createVoyage({ calm: true }); v.push(0.15); expect(v.t).toBe(1); v.push(0.15); expect(v.t).toBe(1);
    play(v, 1); v.push(0.15); expect(v.t).toBe(2); v.go(5); expect(v.t).toBe(5); v.go(99); expect(v.t).toBe(5);
  });
});

describe('gestes', () => {
  it('lit la molette quel que soit son pas', () => {
    expect(fromWheel({ deltaY: 100, deltaMode: 0 }, 900)).toBeCloseTo(0.15, 6);
    expect(fromWheel({ deltaY: 3, deltaMode: 1 }, 900)).toBeGreaterThan(0.12);
    expect(fromWheel({ deltaY: 9000, deltaMode: 0 }, 900)).toBeLessThan(0.5);
  });
  it('glisser vers le haut avance', () => { expect(fromDrag(-200, 800)).toBeGreaterThan(0.2); expect(fromDrag(200, 800)).toBeLessThan(-0.2); });
  it('traduit les touches', () => {
    expect([fromKey('ArrowDown', 2), fromKey('PageUp', 2), fromKey('End', 2), fromKey('Home', 2), fromKey('a', 2)]).toEqual([3, 1, 5, 0, null]);
    expect([fromKey('ArrowUp', 0), fromKey(' ', 5)]).toEqual([0, 5]);
  });
});

describe('tons', () => {
  it('suivent la lumière du décor', () => { expect([0, 1, 1.6, 3, 3.6, 5].map((t) => toneAt(t))).toEqual(['garance', 'garance', 'perle', 'perle', 'nuit', 'nuit']); });
});

describe('crinoline', () => {
  it('s’évase sans rupture de la taille à l’ourlet', () => {
    const radii = Array.from({ length: 60 }, (_, i) => cageAt(1.1 - i * 0.02));
    expect(cageAt(1.03)).toBeCloseTo(0.132, 6); expect(cageAt(2)).toBe(0.132); expect(cageAt(0.03)).toBeCloseTo(0.86, 6);
    expect(radii.every((r, i) => i === 0 || r >= radii[i - 1])).toBe(true);
    expect(Math.max(...radii.slice(1).map((r, i) => r - radii[i]))).toBeLessThan(0.05);
  });
});
