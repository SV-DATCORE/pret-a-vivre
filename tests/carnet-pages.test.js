// Le carnet à l'écran : l'ordre des doubles pages, ce qui sépare deux versions, et la page qui tourne.
import { describe, expect, it } from 'vitest';
import raw from '../src/assets/carnet/tourne.json';
import { changesBetween, GRID, placeOf, spreadsOf } from '../src/carnet/feuillets.js';
import { onto, poseAt, readTurn } from '../src/carnet/tourne.js';
import { INITIAL } from '../src/state.js';
import { cleanCreation, creationOf } from '../src/vestiaire/creation.js';

const pages = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}` }));

describe('doubles pages', () => {
  it('ouvre sur un sommaire, même vide', () => { expect(spreadsOf([])).toEqual([{ key: 'sommaire', left: [], right: [] }]); });
  it('donne une double page à chaque création, numérotée', () => {
    const spreads = spreadsOf(pages(3));
    expect(spreads.map((s) => s.key)).toEqual(['sommaire', 'p0', 'p1', 'p2']);
    expect(spreads.map((s) => s.folio)).toEqual([undefined, 1, 2, 3]);
  });
  it('continue un long sommaire sur les pages suivantes, sans perdre personne', () => {
    const spreads = spreadsOf(pages(40)), contents = spreads.filter((s) => !s.page), shown = contents.flatMap((s) => [...s.left, ...s.right]);
    expect(contents).toHaveLength(3); expect(shown).toEqual(pages(40));
    expect(contents.every((s) => s.left.length <= GRID && s.right.length <= GRID)).toBe(true);
    expect(new Set(spreads.map((s) => s.key)).size).toBe(spreads.length);
  });
  it('tient d’un bloc sur un téléphone', () => { expect(spreadsOf(pages(40), true).filter((s) => !s.page)).toHaveLength(1); });
  it('garde sa place quand la liste change, et passe à la voisine d’une page supprimée', () => {
    const spreads = spreadsOf(pages(4));
    expect(placeOf(spreads, 'p2')).toBe(3); expect(placeOf(spreads, 'perdue', 2)).toBe(2); expect(placeOf(spreads, 'perdue', 99)).toBe(4); expect(placeOf(spreads, 'perdue', -1)).toBe(0);
  });
});

describe('ce qui sépare deux versions', () => {
  const version = (patch = {}, design = {}, mark = '') => { const base = cleanCreation(creationOf(INITIAL)); return { creation: { ...base, ...patch, design: { ...base.design, ...design } }, mark }; };
  it('ne dit rien de deux versions pareilles', () => { expect(changesBetween(version(), version())).toEqual([]); });
  it('nomme les couleurs, la salle et le mannequin', () => {
    expect(changesBetween(version(), version({}, { corps: 'nuit-autre' }))).toEqual(['couleurs']);
    expect(changesBetween(version(), version({ set: 'autre', silhouette: 'autre' }))).toEqual(['mannequin', 'salle']);
  });
  it('voit un logo remplacé par un autre', () => { expect(changesBetween(version({}, {}, 'a'), version({}, {}, 'b'))).toEqual(['griffe']); });
  it('appelle « coupe » la retouche d’un dessin, et « pièces » un vrai changement', () => {
    expect(changesBetween(version({}, { type: 'dessin-aaaaaaaa' }), version({}, { type: 'dessin-bbbbbbbb' }))).toEqual(['coupe']);
    expect(changesBetween(version(), version({}, { type: 'dessin-bbbbbbbb' }))).toEqual(['pièces']);
  });
});

describe('la page qui tourne', () => {
  const turn = readTurn(raw), near = (a, b, d) => { a.forEach((v, i) => expect(Math.abs(v - b[i])).toBeLessThan(d)); };
  it('part de la page de droite et arrive sur celle de gauche', () => {
    const start = poseAt(turn, 0), end = poseAt(turn, turn.seconds), n = turn.strips;
    start.strips.forEach((s, k) => { expect(s.right).toBe(true); near(s.corners[0], [k / n, 0.5], 0.006); near(s.corners[2], [(k + 1) / n, -0.5], 0.006); expect(s.light).toBeCloseTo(1, 5); });
    end.strips.forEach((s, k) => { expect(s.right).toBe(false); near(s.corners[0], [-(k + 1) / n, 0.5], 0.012); near(s.corners[2], [-k / n, -0.5], 0.012); expect(s.light).toBeCloseTo(1, 5); });
  });
  it('fait le même geste à l’envers pour revenir', () => {
    const there = poseAt(turn, 0.4), back = poseAt(turn, 0.4, true);
    back.strips.forEach((s, k) => { expect(s.right).toBe(!there.strips[k].right); expect(s.light).toBeCloseTo(there.strips[k].light, 6); expect(s.corners[0][0]).toBeCloseTo(-there.strips[k].corners[1][0], 6); });
    expect(back.floor).toEqual([...there.floor].reverse());
  });
  it('ne déchire jamais la feuille : chaque bande touche la suivante', () => {
    for (let t = 0; t <= turn.seconds; t += 0.037) {
      const { strips } = poseAt(turn, t);
      strips.slice(1).forEach((s, k) => { const before = strips[k], outer = before.corners[before.right ? 1 : 0], inner = s.corners[s.right ? 0 : 1]; near(outer, inner, 1e-9); });
    }
  });
  it('reste sage hors du temps du geste, et garde l’ombre entre rien et tout', () => {
    expect(poseAt(turn, -1)).toEqual(poseAt(turn, 0)); expect(poseAt(turn, 99)).toEqual(poseAt(turn, turn.seconds));
    for (let t = 0; t <= turn.seconds; t += 0.1) poseAt(turn, t).floor.forEach((v) => { expect(v).toBeGreaterThan(0.2); expect(v).toBeLessThanOrEqual(1); });
  });
  const put = ([a, b, c, d, e, f], x, y) => [a * x + c * y + e, b * x + d * y + f];
  it('pose les quatre coins d’une bande exactement où il faut, même tordue', () => {
    const corners = [[10, 20], [90, 5], [110, 300], [-4, 260]], [high, low] = onto(40, 200, corners);
    [[0, 0], [40, 0], null, [0, 200]].forEach((p, i) => p && near(put(high, ...p), corners[i], 1e-9));
    [null, [40, 0], [40, 200], [0, 200]].forEach((p, i) => p && near(put(low, ...p), corners[i], 1e-9));
    near(put(high, 20, 100), put(low, 20, 100), 1e-9); // la diagonale est à eux deux
  });
  it('raccorde le texte d’une bande à la suivante, point par point', () => {
    const { strips } = poseAt(turn, 0.25), w = 30, tall = 800;
    strips.slice(1).forEach((s, k) => {
      if (s.right !== strips[k].right) return;
      const before = onto(w, tall, strips[k].corners), after = onto(w, tall, s.corners), [l, r] = s.right ? [before[1], after[0]] : [after[1], before[0]];
      [0, 0.3, 0.7, 1].forEach((v) => near(put(l, w, v * tall), put(r, 0, v * tall), 1e-9));
    });
  });
  it('supporte une bande vue par la tranche', () => { expect(onto(40, 200, [[5, 0], [5, 0], [5, 200], [5, 200]]).flat().every(Number.isFinite)).toBe(true); });
  it('se contente de moitié moins de bandes sur un téléphone, avec le même geste', () => {
    const half = readTurn(raw, 2), few = poseAt(half, 0.3).strips, many = poseAt(turn, 0.3).strips;
    expect(half.strips).toBe(turn.strips / 2);
    few.forEach((s, k) => { const outer = many[2 * k + 1]; near(s.corners[s.right ? 1 : 0], outer.corners[outer.right ? 1 : 0], 1e-9); });
  });
});
