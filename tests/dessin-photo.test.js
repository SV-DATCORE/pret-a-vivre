import { describe, expect, it } from 'vitest';
import { alertesOf } from '../src/dessin/alertes.js';
import { axisOf } from '../src/dessin/contour.js';
import { isPhoto, sorted } from '../src/dessin/couleurs.js';
import { coupure } from '../src/dessin/coupure.js';
import { cutOut } from '../src/dessin/detourage.js';
import { tailler } from '../src/dessin/fiche.js';
import { overlap, pieces } from '../src/dessin/grille.js';
import { closer } from '../src/dessin/image.js';
import { jambesOf } from '../src/dessin/jambes.js';
import { propose } from '../src/dessin/reperes.js';
import { drawn, HIGH, maskOf, SCALE, SHAPES, WIDE } from './dessins.js';
import { CABINET, photographed, touch } from './photos.js';

const RED = [176, 24, 40], NAVY = [30, 34, 60];
const united = (...shapes) => shapes.map((s) => maskOf(s)).reduce((a, b) => a.map((v, i) => v | b[i]));
const cut = (data, ...touches) => coupure(data, WIDE, HIGH, touches);

// La mesure de couverture ralentit beaucoup le détourage.
describe('photo', { timeout: 30000 }, () => {
  const dress = photographed({ parts: [{ shape: SHAPES.bustier, fill: RED }] });
  const natureOf = (data) => { const { mask, ground } = cutOut(data, WIDE, HIGH), { labels, swatches } = sorted(data, mask, ground, WIDE, HIGH); return isPhoto(data, labels, swatches, WIDE); };

  it('se distingue d’un dessin', () => {
    expect(natureOf(dress)).toBe(true);
    for (const fill of [RED, null]) expect(natureOf(drawn(SHAPES.epaules, { fill }))).toBe(false);
  });
  it('attend qu’on touche la tenue', () => { expect(cut(dress)).toBeNull(); expect(cut(dress, touch(5, 5, false))).toBeNull(); });
  it('détache la tenue du décor en un point', () => {
    const { mask, ground } = cut(dress, touch(50, 70));
    expect(overlap(mask, maskOf(SHAPES.bustier))).toBeGreaterThan(0.95);
    expect(mask.every((v, i) => v + ground[i] === 1)).toBe(true);
  });
  it('comprend un doigt posé sur le bord de la tenue', () => { expect(overlap(cut(dress, touch(23.6, 76)).mask, maskOf(SHAPES.bustier))).toBeGreaterThan(0.95); });
  it('demande un point par couleur', () => {
    const skirt = [[36, 56], [64, 56], [76, 118], [24, 118]], both = photographed({ parts: [{ shape: SHAPES.epaules, fill: RED }, { shape: skirt, fill: NAVY }], furniture: false }), whole = united(SHAPES.epaules, skirt);
    expect(overlap(cut(both, touch(50, 45)).mask, whole)).toBeLessThan(0.6);
    expect(overlap(cut(both, touch(50, 45), touch(50, 90)).mask, whole)).toBeGreaterThan(0.95);
  });
  it('retire ce qu’on désigne en trop', () => {
    const own = maskOf(SHAPES.bustier, 1), cabinet = maskOf(CABINET).map((v, i) => v & (1 - own[i])), inside = ({ mask }) => mask.reduce((n, v, i) => n + (v & cabinet[i]), 0);
    const taken = cut(dress, touch(50, 70), touch(86, 105)), left = cut(dress, touch(50, 70), touch(86, 105), touch(86, 105, false));
    expect(inside(taken)).toBeGreaterThan(1500); expect(inside(left)).toBeLessThan(20);
  });
});

describe('tenue portée', () => {
  // Le bras gauche pend contre le corps, l'autre s'écarte : la silhouette seule ne montre qu'une aisselle.
  const BUST = [[50, 25], [44, 20], [34, 23], [36, 40], [38, 54], [35, 84], [65, 84], [62, 54], [64, 40], [66, 23], [56, 20]], HANGING = [[34, 23], [27, 30], [26, 58], [38, 58], [40, 30]], AWAY = [[66, 23], [82, 52], [76, 56], [64, 40]];
  const mask = united(BUST, HANGING, AWAY), read = propose(mask, WIDE, HIGH), at = (name) => read.pins[name].map((v) => v / SCALE);

  it('devine l’aisselle cachée d’après l’autre bras', () => {
    expect(read.manches).toBe(true);
    expect(at('aisselleG')[1]).toBeCloseTo(at('aisselleD')[1], 1); expect(50 - at('aisselleG')[0]).toBeCloseTo(at('aisselleD')[0] - 50, -0.5);
    expect(at('tailleG')[0]).toBeGreaterThan(33);
  });
  it('trouve le bout de la manche qui pend', () => { const [x, y] = at('poignetG'); expect(y).toBeGreaterThan(54); expect(y).toBeLessThan(60); expect(x).toBeLessThan(38); });
  it('taille le buste et les deux manches sur le côté dégagé', () => {
    const { dessin: { bras, centre }, profil, manches } = tailler({ ...read, mask, w: WIDE, h: HIGH });
    expect(bras.gauche.side).toBe(1); expect(bras.gauche).toEqual(bras.droite);
    expect(centre.at(-1) / SCALE).toBeCloseTo(50, -0.3); expect(profil.gauche.at(-1)).toBeCloseTo(profil.droite.at(-1), 5); expect(manches.longueur).toBeGreaterThan(0.1);
  });
  it('voit un pantalon même au-dessus de souliers écartés, pour quelqu’un qui pose', () => {
    const top = [[34, 20], [66, 20], [64, 66], [36, 66]], legs = [[[37, 66], [50, 66], [46, 122], [36, 122]], [[50, 66], [63, 66], [60, 122], [50.5, 122]]], shoes = [[[26, 122], [46, 122], [46, 128], [26, 128]], [[50.5, 122], [58, 122], [58, 125], [50.5, 125]]];
    const data = photographed({ parts: [{ shape: top, fill: RED }, ...[...legs, ...shoes].map((shape) => ({ shape, fill: NAVY }))], furniture: false }), worn = united(top, ...legs, ...shoes);
    const [{ box }] = pieces(worn, WIDE, HIGH), found = jambesOf(worn, data, WIDE, box, axisOf(worn, WIDE, HIGH, box));
    expect(found).not.toBeNull(); expect(found.taille / SCALE).toBeCloseTo(66, -0.7); expect(found.court).toBe(false); expect(found.uni).toBe(false);
  });
});

describe('cadrage et alertes', () => {
  it('s’approche d’une tenue petite dans sa page, et d’elle seule', () => {
    expect(closer([0.1, 0.05, 0.9, 0.95], 0.7)).toBeNull();
    const [x0, y0, x1, y1] = closer([0.4, 0.4, 0.6, 0.7], 0.7);
    expect([x0, y0, x1, y1].every((v) => v >= 0 && v <= 1)).toBe(true); expect(y1 - y0).toBeCloseTo(0.36, 5); expect(x0).toBeLessThan(0.4); expect(x1).toBeGreaterThan(0.6);
    expect(closer([0, 0, 0.3, 0.3], 1)[0]).toBe(0);
  });
  it('prévient d’une asymétrie, d’une prise penchée et de jours dans le tissu', () => {
    const mask = maskOf(SHAPES.epaules), { pins } = propose(mask, WIDE, HIGH), swatches = [{ hex: '#b01828', on: true, share: 1 }], told = (m, more = {}) => alertesOf({ mask: m, w: WIDE, h: HIGH, pins, swatches, ...more });
    expect(told(mask)).toEqual([]);
    const half = mask.map((v, i) => (i % WIDE < WIDE * 0.42 && i > WIDE * HIGH * 0.5 ? 0 : v));
    expect(told(half)).toContain('asymetrique'); expect(told(half, { photo: true })).not.toContain('asymetrique');
    expect(told(mask, { pins: { ...pins, epauleG: [pins.epauleG[0], pins.epauleG[1] + 30] } })).toContain('penchee');
    expect(told(mask.map((v, i) => (Math.floor(i / WIDE) % 9 < 2 && i % 9 < 5 && i % WIDE > 120 && i % WIDE < 180 ? 0 : v)))).toContain('ajouree');
    expect(told(mask, { legs: { hex: '#b21a2a' } })).toContain('combinaison');
  });
});
