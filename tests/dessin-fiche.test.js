import { describe, expect, it } from 'vitest';
import { mainColors, neckOf, sorted, worn } from '../src/dessin/couleurs.js';
import { cutOut } from '../src/dessin/detourage.js';
import { HEMS, hemName, onDrawing, readAt, tailler, through } from '../src/dessin/fiche.js';
import { overlap } from '../src/dessin/grille.js';
import { BODY, propose } from '../src/dessin/reperes.js';
import { drawn, HIGH, maskOf, SCALE, SHAPES, WIDE } from './dessins.js';

const read = (name, wish) => { const mask = maskOf(SHAPES[name]); return tailler({ mask, w: WIDE, h: HIGH, ...propose(mask, WIDE, HIGH) }, wish); };

// Une figurine : tête, cou, bras et jambes couleur de peau sous une robe colorée.
const FIGURE = { head: [[44, 4], [56, 4], [57, 14], [50, 19], [43, 14]], body: [[48, 16], [52, 16], [52, 22], [64, 24], [70, 60], [66, 60], [60, 34], [58, 60], [56, 132], [52, 132], [50, 70], [48, 132], [44, 132], [42, 60], [40, 34], [34, 60], [30, 60], [36, 24], [48, 22]], dress: [[50, 31], [45, 28], [40, 30], [43.5, 48], [30, 96], [70, 96], [56.5, 48], [60, 30], [55, 28]] };
const SKIN = [214, 160, 128], HAIR = [70, 40, 28];
function figure({ dress = [40, 70, 150] } = {}) {
  const data = drawn(FIGURE.body, { fill: SKIN, ink: null });
  for (const [shape, color] of [[FIGURE.head, HAIR], [FIGURE.dress, dress]]) maskOf(shape).forEach((v, i) => { if (v) data.set(color, i * 4); });
  return data;
}

describe('couleurs', () => {
  it('sépare la robe de la peau et des cheveux d’une figurine', () => {
    const data = figure(), { mask, ground } = cutOut(data, WIDE, HIGH), { labels, swatches, neck } = sorted(data, mask, ground, WIDE, HIGH);
    expect(neck / SCALE).toBeGreaterThan(14); expect(neck / SCALE).toBeLessThan(24);
    expect(swatches.filter((s) => s.on)).toHaveLength(1);
    expect(overlap(worn(labels, swatches, WIDE, HIGH).mask, maskOf(FIGURE.dress))).toBeGreaterThan(0.97);
    expect(mainColors(swatches)[0].toLowerCase()).toBe('#284696');
  });
  it('ne voit pas de tête sur une robe seule', () => { for (const shape of Object.values(SHAPES)) expect(neckOf(maskOf(shape), WIDE, HIGH)).toBeNull(); expect(neckOf(new Uint8Array(WIDE * HIGH), WIDE, HIGH)).toBeNull(); });
  it('prend le papier pour le tissu d’un dessin sans couleur', () => {
    const data = drawn(SHAPES.epaules, { fill: null }), { mask, ground } = cutOut(data, WIDE, HIGH), { labels, swatches } = sorted(data, mask, ground, WIDE, HIGH);
    expect(swatches.find((s) => s.kind === 'papier').on).toBe(true);
    // Le bord de la tenue passe au milieu du trait.
    expect(overlap(worn(labels, swatches, WIDE, HIGH).mask, maskOf(SHAPES.epaules))).toBeGreaterThan(0.97);
  });
});

describe('fiche de coupe', () => {
  it('passe par ses points et continue tout droit', () => { const f = through([[0, 0], [10, 5], [20, 25]]); expect([f(-2), f(5), f(15), f(30)]).toEqual([-1, 2.5, 15, 45]); });
  it('lit une robe à épaules', () => {
    const f = read('epaules');
    expect(f.piece).toBe('robe');
    expect(f.encolure.forme).toBe('v');
    expect(f.encolure.creux).toBeGreaterThan(1.32); expect(f.encolure.creux).toBeLessThan(1.42);
    expect(f.manches).toBeNull();
    expect(readAt(f.profil.gauche, f.profil, f.ourlet)).toBeGreaterThan(readAt(f.profil.gauche, f.profil, BODY.waist) * 1.9);
    expect(f.profil.gauche).toEqual(f.profil.droite);
    expect(f.sources.dos).toBe('supposé');
  });
  it('lit un bustier en cœur', () => { const f = read('bustier'); expect(f.bustier).toBe(true); expect(f.encolure.forme).toBe('coeur'); expect(f.piece).toBe('robe'); });
  it('mesure des manches courtes et des manches longues', () => {
    const short = read('tshirt'), long = read('manches');
    expect(short.piece).toBe('haut');
    expect(short.manches.longueur).toBeGreaterThan(0.12); expect(short.manches.longueur).toBeLessThan(0.3);
    expect(long.manches.longueur).toBeGreaterThan(0.42); expect(long.manches.longueur).toBeLessThanOrEqual(BODY.reach);
    expect(short.manches.poignet).toBeGreaterThan(0.03);
  });
  it('lit la longueur d’après les pieds de la figurine, ou selon la demande', () => {
    const f = read('epaules', { sol: 136 * SCALE });
    expect(f.ourlet).toBeCloseTo(BODY.waist * ((136 - 118) / (136 - 56)), 1);
    expect(f.sources.longueur).toBe('lu d’après les pieds');
    const mini = read('epaules', { ourlet: HEMS[0].y, encolure: 'carre', ampleur: 1.1 });
    expect(mini.ourlet).toBe(HEMS[0].y); expect(hemName(mini.ourlet)).toBe('Mini'); expect(mini.encolure.forme).toBe('carre'); expect(mini.sources).toMatchObject({ longueur: 'corrigé', encolure: 'corrigé', largeur: 'corrigé' });
    expect(read('epaules', { encolure: 'coeur' }).encolure.forme).toBe('v');
  });
  it('garde les deux côtés d’une tenue asymétrique', () => {
    const mask = maskOf([[43, 20], [34, 23], [37, 34], [35, 42], [39.5, 56], [34, 118], [92, 118], [60.5, 56], [65, 42], [63, 34], [66, 23], [57, 20], [50, 34]]);
    const f = tailler({ mask, w: WIDE, h: HIGH, ...propose(mask, WIDE, HIGH) }, { symetrie: false });
    expect(f.profil.droite[0]).toBeGreaterThan(f.profil.gauche[0] * 1.8);
  });
  it('retrouve sur le dessin le bord de la tenue', () => {
    const f = read('epaules'), on = onDrawing(f, (side, y) => readAt(f.profil[side], f.profil, y)), [x, y] = on(readAt(f.profil.droite, f.profil, 0.6), 0.6);
    expect(maskOf(SHAPES.epaules)[Math.round(y) * WIDE + Math.round(x) - 5]).toBe(1);
    expect(maskOf(SHAPES.epaules)[Math.round(y) * WIDE + Math.round(x) + 5]).toBe(0);
    expect(on(0, BODY.shoulder)[1] / SCALE).toBeCloseTo(23, 0);
  });
});
