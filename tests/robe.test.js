// La robe : sa feuille de patron, ce qu'elle laisse voir du corps, sa place sur le mannequin et ses motifs.
import { describe, expect, it } from 'vitest';
import { shoesOf } from '../src/body/souliers.js';
import { restPos, BONE_INDEX, HITS } from '../src/body/skeleton.js';
import { resting, volumes } from '../src/body/volumes.js';
import { forgeGarment } from '../src/forge/index.js';
import { DRESS, hitsOf, REGION, ROBE } from '../src/garment/atlas.js';
import { createCloth, depths } from '../src/garment/cloth.js';
import { bareUnder, coverOf } from '../src/garment/cover.js';
import { isFull, pieceAt, regionAt, resolvePlacements } from '../src/garment/design.js';
import { bottomsOf, isWhole, MODELS } from '../src/garment/models.js';
import { DRESS_SHEET, trimDress } from '../src/garment/robe.js';
import { fitPattern, weaveOf } from '../src/garment/tailoring.js';
import { actions, INITIAL } from '../src/state.js';
import { all, at, gap, geo, outside, sewn } from './outils.js';

const robe = geo.garments.robe, uvAt = (i) => [robe.uv[2 * i], robe.uv[2 * i + 1]], place = (i) => at(robe.position, robe.simIndex[i]);
const { skirt, bodice, waist, length, size } = DRESS;

describe('patron de la robe', () => {
  it('range chaque point du tissu dans sa pièce', () => {
    const seen = new Set();
    robe.simIndex.forEach((_, i) => { const [, y, z] = place(i), id = regionAt(uvAt(i), ROBE); seen.add(id); if (y < waist - .02) expect(id).toBe(REGION.skirt); if (y > waist + .02 && Math.abs(z) > .05) expect(id).toBe(z > 0 ? REGION.front : REGION.back); });
    expect([...seen].sort()).toEqual([REGION.front, REGION.back, REGION.skirt].sort());
  });
  it('déroule la jupe autour de sa pointe : la taille et l’ourlet sont deux arcs', () => {
    const radius = (i) => gap([uvAt(i)[0] * size, uvAt(i)[1] * size, 0], [...skirt.at, 0]);
    robe.simIndex.forEach((_, i) => { if (regionAt(uvAt(i), ROBE) === REGION.skirt) { expect(radius(i)).toBeGreaterThan(skirt.inner - .002); expect(radius(i)).toBeLessThan(skirt.outer + .002); } });
    expect(skirt.outer - skirt.inner).toBeCloseTo(length);
  });
  it('garde le corsage à sa hauteur sur la feuille', () => {
    robe.simIndex.forEach((_, i) => { if (regionAt(uvAt(i), ROBE) !== REGION.skirt) expect(Math.abs(uvAt(i)[1] * size - bodice.waist - (place(i)[1] - waist))).toBeLessThan(.03); });
  });
  it('laisse la jupe buter contre les jambes, et tient le corsage sur le buste', () => {
    const hits = hitsOf(robe, ROBE);
    all(robe.position).forEach(([, y], i) => { if (y < waist - .03) expect(hits[i]).toBe(HITS.buste | HITS.cuisses); if (y > waist + .03) expect(hits[i]).toBe(0); });
  });
  it('propose des emplacements qui tiennent dans un seul panneau', () => {
    const panel = sewn().hauts.robe, spots = resolvePlacements({ type: 'robe', zones: ['coeur', 'torse', 'dos'] });
    for (const { id, at: [u, v], width } of spots) {
      const under = new Set();
      for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) {
        const x = u * size + (i / 4 - .5) * width, y = v * size + (j / 4 - .5) * width;
        const near = panel.piece.reduce((best, piece, k) => { const d = Math.hypot(panel.pattern[2 * k] - x, panel.pattern[2 * k + 1] - y); return d < best.d ? { d, piece } : best; }, { d: 1 });
        expect([id, near.d < .012]).toEqual([id, true]);
        under.add(near.piece);
      }
      expect([id, under.size]).toEqual([id, 1]);
    }
  });
  it('accepte un logo sur chaque pièce, et propose le cœur, le buste et le dos', () => {
    expect(pieceAt([.25, .6], ROBE)).toMatchObject({ label: 'Bustier devant', max: .16, center: .25 });
    expect(pieceAt([.5, .2], ROBE)).toMatchObject({ label: 'Jupe', center: .5 });
    const design = { type: 'robe', zones: ['coeur', 'manche', 'dos', 'mien'] }, saved = { mien: { at: [.5, .2], width: 3, sheet: 'robe' }, coeur: { at: [.3, .8], sheet: 'hauts' } };
    const spots = resolvePlacements(design, saved);
    expect(spots.map((p) => [p.id, regionAt(p.at, ROBE), p.moved])).toEqual([['coeur', REGION.front, false], ['dos', REGION.back, false], ['mien', REGION.skirt, true]]);
    expect(spots[2].width).toBe(.36);
    // De retour sur un haut, chaque logo retrouve la place qu'on lui avait donnée, et celui de la jupe attend.
    expect(resolvePlacements({ ...design, type: 'tee' }, saved).map((p) => [p.id, p.at[0]])).toEqual([['coeur', .3], ['manche', expect.any(Number)], ['dos', expect.any(Number)]]);
  });
});

describe('logos d’un modèle à l’autre', () => {
  const start = { ...INITIAL, design: { ...INITIAL.design, type: 'chemise', port: 'libre', zones: [] }, placements: {} };
  it('ne compte que les logos visibles sur la tenue portée', () => {
    const full = [0, 1, 2, 3, 4, 5].reduce((s, i) => actions.addLogo(s, [.2 + i * .02, .8]), start), dressed = actions.setDesign(full, { type: 'robe' });
    expect(actions.addLogo(full, [.3, .8])).toBe(full);
    expect(isFull(full.design, full.placements)).toBe(true); expect(isFull(dressed.design, dressed.placements)).toBe(false);
    const worn = actions.toggleZone(actions.addLogo(dressed, [.5, .2]), 'coeur');
    expect(resolvePlacements(worn.design, worn.placements).map((p) => p.id)).toEqual(['libre-7', 'coeur']);
    // Retirer le dernier logo sélectionne celui qui reste visible.
    expect(actions.removeLogo(worn, 'coeur').logoId).toBe('libre-7');
    // De retour sur la chemise, jamais plus que le nuanceur n'en sait peindre.
    expect(resolvePlacements({ ...worn.design, type: 'chemise' }, worn.placements)).toHaveLength(6);
  });
  it('garde la place choisie sur chaque feuille', () => {
    const shirt = actions.adjustLogo(actions.toggleZone(start, 'coeur'), 'coeur', { at: [.3, .8], angle: 20 });
    const dress = actions.adjustLogo(actions.setDesign(shirt, { type: 'robe' }), 'coeur', { at: [.25, .6], angle: -10 });
    const again = actions.adjustLogo(dress, 'coeur', { angle: 5 }), spot = (s, type) => resolvePlacements({ ...s.design, type }, s.placements)[0];
    expect(spot(again, 'robe')).toMatchObject({ at: [.25, .6], angle: 5 });
    expect(spot(again, 'chemise')).toMatchObject({ at: [.3, .8], angle: 20 });
    expect(shirt.placements.coeur.others).toBeUndefined();
  });
});

describe('robe portée', () => {
  it('se porte seule, avec des escarpins, et ne se rentre jamais', () => {
    expect(isWhole('robe')).toBe(true); expect(isWhole('tee')).toBe(false); expect(isWhole('inconnu')).toBe(false);
    expect(bottomsOf({ type: 'robe', port: 'rentre', bottom: 'shorts' })).toBeNull();
    expect(shoesOf(null)).toBe('escarpin');
    const tucked = actions.setDesign({ ...INITIAL, part: 'manches' }, { port: 'rentre' }), dressed = actions.setDesign(tucked, { type: 'robe' });
    expect(dressed).toMatchObject({ part: 'corps', design: { type: 'robe', port: 'libre' } });
    expect(actions.setDesign(dressed, { port: 'rentre' }).design.port).toBe('libre');
  });
  it('laisse voir les épaules, les bras et les jambes', () => {
    const bare = bareUnder(coverOf({ type: 'robe' }));
    expect([[0, 1.7, 0], [.05, 1.42, .06], restPos('foreL'), [.1, .4, 0]].map(bare)).toEqual([true, true, true, true]);
    expect([[0, 1.28, .1], [0, 1.0, .1], [.1, .8, 0]].map(bare)).toEqual([false, false, false]);
    // Le corps livré avec la robe n'a pas de trou au-dessus du bustier, ni en haut de l'épaule où la longueur de bras vaut zéro.
    expect(all(geo.body.figure.position).filter(([, y]) => y > MODELS.robe.top).every(bare)).toBe(true);
  });
  it('s’arrête où le registre le dit, dans ses trois ampleurs', () => {
    const { hem, top } = coverOf({ type: 'robe' });
    for (const coupe of ['droite', 'ample', 'cintree']) {
      const y = all(fitPattern(robe, { type: 'robe', coupe }).position).map((p) => p[1]);
      expect(Math.abs(Math.min(...y) - hem[0])).toBeLessThan(.02);
      expect(Math.min(...all(robe.position).filter(([, h, z]) => h > 1.3 && z > .06).map(([, h]) => Math.abs(h - MODELS.robe.top)))).toBeLessThan(.02);
      expect(Math.max(...y)).toBeGreaterThan(top);
    }
  });
  it('garde à l’arrêt la forme cousue, sans que les volumes simplifiés du corps la repoussent', () => {
    const bodies = resting(volumes(MODELS.robe)), groups = hitsOf(robe, ROBE);
    for (const coupe of ['droite', 'ample', 'cintree']) {
      const { position, slack } = fitPattern(robe, { type: 'robe', coupe }), cloth = createCloth({ position, tris: robe.simTris, slack, groups, inner: depths(position, bodies), params: weaveOf({ type: 'robe', tissu: 'uni' }).cloth });
      cloth.goal.set(position); cloth.reset();
      for (let k = 0; k < 20; k++) cloth.step(1 / 60, bodies);
      expect([coupe, Math.max(...all(cloth.pos).map((p, i) => gap(p, at(position, i)))) < .012]).toEqual([coupe, true]);
    }
  }, 20000);
  it('épouse le corps sans y entrer', () => {
    const skin = outside(geo.body.figure);
    for (const coupe of ['droite', 'ample', 'cintree']) {
      const away = all(fitPattern(robe, { type: 'robe', coupe }).position).filter(([, y]) => y > waist).map(skin);
      expect([coupe, Math.min(...away) > -.001, Math.max(...away) < .02]).toEqual([coupe, true, true]);
    }
  });
  it('ne suit pas les bras, et laisse la jupe plus libre que le corsage', () => {
    const arms = ['armL', 'foreL', 'handL', 'armR', 'foreR', 'handR'].map((name) => BONE_INDEX[name]);
    robe.skinIndex.forEach((bone, i) => { if (robe.skinWeight[i]) expect(arms).not.toContain(bone); });
    all(robe.position).forEach(([, y], i) => { if (y > waist) expect(robe.slack[i]).toBeLessThan(.002); });
    expect(Math.max(...robe.slack)).toBeGreaterThan(.1);
  });
  it('refait la robe livrée à l’identique, et la refuse si Blender ne l’a pas cousue', () => {
    expect(forgeGarment('robe', sewn())).toEqual(robe);
    expect(() => forgeGarment('robe', {})).toThrow('Vêtement inconnu : robe');
  });
  it('a sa propre matière', () => { expect(weaveOf({ type: 'robe' }).label).toBe('Crêpe'); expect(weaveOf({ type: 'robe', tissu: 'brillant' }).label).toBe('Satin'); });
});

describe('peinture de la robe', () => {
  const pencil = () => { const calls = [], note = (name) => (...args) => calls.push([name, ...args]); return { calls, ...Object.fromEntries(['save', 'restore', 'beginPath', 'rect', 'clip', 'arc', 'stroke'].map((n) => [n, note(n)])) }; };
  it('dessine dans trois pièces, et passe du corsage à la jupe sans saut', () => {
    const ctx = pencil(), pieces = [];
    DRESS_SHEET.each(ctx, (cx, Y, dir, low) => pieces.push({ cx, Y, dir, low }));
    expect(pieces).toHaveLength(3);
    expect(ctx.calls.filter(([n]) => n === 'clip')).toHaveLength(3);
    const seam = waist - .045, [jupe, devant] = pieces, px = DRESS_SHEET.px;
    // À la taille, le motif tombe sur le bord de chaque pièce.
    expect(px * size - devant.Y(seam)).toBeCloseTo(bodice.waist * px);
    expect(px * size - jupe.Y(seam)).toBeCloseTo((skirt.at[1] - skirt.inner) * px);
    expect(jupe.low).toBeLessThan(seam - length + .01);
  });
  it('trace les finitions à la taille et à l’ourlet', () => {
    const drawn = (galon) => { const ctx = pencil(); trimDress(ctx, { galon, second: '#fff' }); return ctx.calls.filter(([n]) => n === 'arc').map(([, , , r]) => r / DRESS_SHEET.px); };
    expect(drawn('simple')).toEqual([]);
    for (const galon of ['filet', 'contraste']) { const [high, low] = drawn(galon); expect(Math.abs(high - skirt.inner)).toBeLessThan(.02); expect(skirt.outer - low).toBeLessThan(.04); }
  });
});
