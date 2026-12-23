// Les retouches : ce qu'on peut raccourcir, allonger, élargir ou échancrer, et ce qui doit suivre.
import { describe, expect, it } from 'vitest';
import { armReach } from '../src/body/surface.js';
import { REGION } from '../src/garment/atlas.js';
import { loopsOf } from '../src/garment/couches.js';
import { bareUnder, coverOf } from '../src/garment/cover.js';
import { drapedDesign, drapedType, enrollDraped, hemOf, layoutOf, MODELS, retouchable, retouchOf, vesteDesign, vesteType } from '../src/garment/models.js';
import { panelsOf, recut } from '../src/garment/recoupe.js';
import { limitsOf, within } from '../src/garment/retouches.js';
import { JUPES, PANTALONS, SOUPLES } from '../src/garment/souples.js';
import { fitPattern } from '../src/garment/tailoring.js';
import { VESTES } from '../src/garment/vestes.js';
import { actions, INITIAL } from '../src/state.js';
import { cleanCreation } from '../src/vestiaire/creation.js';
import { all, at, gap, garments, read } from './outils.js';

const TOPS = Object.keys(MODELS), BOTTOMS = Object.keys(SOUPLES).filter((kind) => kind !== 'combinaison');
const lower = Object.fromEntries(BOTTOMS.map((kind) => { const part = read(`src/assets/vestiaire/${kind}.bin`); enrollDraped(kind, part); return [kind, part]; }));
const over = Object.fromEntries(Object.keys(VESTES).map((kind) => [kind, read(`src/assets/vestiaire/${kind}.bin`)]));
const base = { type: 'tee', port: 'libre', coupe: 'droite', bottom: 'trousers' };
const lowest = (position, wanted = () => true) => all(position).reduce((low, [, y], i) => (wanted(i) ? Math.min(low, y) : low), Infinity);
/** Allongement de chaque arête, dans l'ordre. */
const stretches = (before, after, tris) => {
  const long = (p, a, b) => Math.hypot(...[0, 1, 2].map((k) => p[3 * a + k] - p[3 * b + k])), out = [];
  for (let t = 0; t < tris.length; t += 3) for (let k = 0; k < 3; k++) { const [a, b] = [tris[t + k], tris[t + ((k + 1) % 3)]]; out.push(long(after, a, b) - long(before, a, b)); }
  return out.sort((a, b) => a - b);
};
/** Chaque pièce, chaque retouche, à ses deux bouts. */
const CASES = [
  ...TOPS.flatMap((type) => Object.entries(retouchable({ ...base, type }, 'haut')).flatMap(([field, ends]) => ends.filter(Boolean).map((v) => [type, field, v, garments[type], { ...base, type, retouches: { haut: { [field]: v } } }]))),
  ...BOTTOMS.flatMap((bottom) => Object.entries(retouchable({ ...base, bottom }, 'bas')).flatMap(([field, ends]) => ends.filter(Boolean).map((v) => [bottom, field, v, lower[bottom], drapedDesign({ ...base, bottom, retouches: { bas: { [field]: v } } })]))),
  ...Object.keys(VESTES).flatMap((veste) => Object.entries(retouchable({ ...base, veste }, 'veste')).flatMap(([field, ends]) => ends.filter(Boolean).map((v) => [veste, field, v, over[veste], vesteDesign({ ...base, veste, retouches: { veste: { [field]: v } } })]))),
];

describe('retoucher une pièce', () => {
  it.each(CASES)('%s, %s %f : rien ne se déchire', (name, field, by, source, design) => {
    const { position, skinWeight, slack, uv, simIndex } = fitPattern(source, design), plain = fitPattern(source, { ...design, retouches: undefined, ...('retouche' in design && { retouche: {} }) });
    expect(position.every(Number.isFinite) && uv.every(Number.isFinite) && slack.every((v) => Number.isFinite(v) && v >= 0)).toBe(true);
    for (let i = 0; i < skinWeight.length; i += 4) if (skinWeight[i] + skinWeight[i + 1] + skinWeight[i + 2] + skinWeight[i + 3] !== 255) throw new Error(`poids du point ${i / 4}`);
    // Une arête s'allonge avec le tissu, jamais au point d'ouvrir une couture.
    expect(stretches(plain.position, position, source.simTris).at(-1)).toBeLessThan(0.028);
    expect(Math.max(...simIndex)).toBeLessThan(position.length / 3);
  });

  it.each(TOPS.filter((type) => retouchable({ ...base, type }, 'haut').long))('l’ourlet de %s va où on le tire', (type) => {
    const [short, long] = retouchable({ ...base, type }, 'haut').long, skirt = type === 'robe';
    for (const by of [short, long]) {
      const design = { ...base, type, retouches: { haut: { long: by } } }, trunk = (i) => Math.abs(garments[type].position[3 * i]) < 0.2 || skirt, gone = lowest(fitPattern(garments[type], { ...design, retouches: undefined }).position, trunk) - lowest(fitPattern(garments[type], design).position, trunk);
      expect(Math.abs(gone - by)).toBeLessThan(skirt ? 0.03 : 0.02);
      expect(hemOf(design)[0] - hemOf({ ...design, retouches: undefined })[0]).toBeCloseTo(-by, 6);
    }
  });

  it('raccourcir coupe le motif, allonger une robe l’étire', () => {
    const { layout } = MODELS.robe, low = ({ uv }) => { let out = 0; for (let i = 0; i < uv.length; i += 2) if (layout.find([uv[i], uv[i + 1]])?.id === REGION.skirt) out = Math.max(out, Math.hypot(uv[i] * 2 - 1, uv[i + 1] * 2 - 0.895)); return out; };
    const robe = (long) => low(fitPattern(garments.robe, { ...base, type: 'robe', retouches: { haut: { long } } }));
    expect(robe(-0.2)).toBeCloseTo(low(garments.robe) - 0.2, 2); expect(robe(0.2)).toBeCloseTo(low(garments.robe), 5);
  });

  it.each(TOPS.filter((type) => retouchable({ ...base, type }, 'haut').long && retouchable({ ...base, type }, 'haut').manche))('allongé à fond, %s ne mord pas sur ses manches, et on peut encore les couper', (type) => {
    const { long: [, long], manche: [manche] } = retouchable({ ...base, type }, 'haut'), layout = layoutOf(type), cut = (retouches) => fitPattern(garments[type], { ...base, type, retouches: { haut: retouches } });
    const ids = (part) => panelsOf(part, layout).panels.map((p) => p.id), arm = (part) => Math.max(...panelsOf(part, layout).panels.filter((p) => [REGION.sleeveL, REGION.sleeveR].includes(p.id)).flatMap((p) => p.points.map((i) => armReach([0, 1, 2].map((k) => part.position[3 * part.simIndex[i] + k])))));
    expect(ids(cut({ long }))).toEqual(ids(garments[type])); expect(long).toBeGreaterThan(0.12);
    expect(arm(cut({ long, manche }))).toBeCloseTo(arm(cut({ manche })), 2); expect(arm(garments[type]) - arm(cut({ long, manche }))).toBeGreaterThan(0.04);
  });

  it('une manche raccourcie ne touche ni au buste, ni à l’emmanchure', () => {
    const plain = fitPattern(garments.chemise, { ...base, type: 'chemise' }).position, cut = fitPattern(garments.chemise, { ...base, type: 'chemise', retouches: { haut: { manche: -0.3 } } }).position;
    const farthest = (p) => all(p).reduce((far, [x]) => Math.max(far, x), 0);
    expect(farthest(plain) - farthest(cut)).toBeGreaterThan(0.15);
    all(plain).forEach((p, i) => { if (Math.abs(p[0]) < 0.12) expect(cut[3 * i + 1]).toBeCloseTo(p[1], 5); });
  });

  it('descend l’encolure au milieu, pas aux épaules, et le bord-côte la suit', () => {
    const source = garments.tee, part = fitPattern(source, { ...base, retouches: { haut: { col: 0.05 } } }), front = (p) => all(p).filter(([x, y, z]) => Math.abs(x) < 0.015 && z > 0 && y > 1.3).reduce((top, [, y]) => Math.max(top, y), 0);
    expect(front(source.position) - front(part.position)).toBeGreaterThan(0.03);
    expect(front(source.collar.position) - front(part.collar.position)).toBeGreaterThan(0.03);
    const shoulders = (p) => all(p).reduce((top, [, y]) => Math.max(top, y), 0);
    expect(shoulders(part.position)).toBeCloseTo(shoulders(source.position), 3);
  });

  it.each(['tee', 'raglan', 'blouse', 'maillot'])('le bord-côte de %s reste cousu à l’encolure descendue', (type) => {
    const source = garments[type], plain = fitPattern(source, { ...base, type }), cut = fitPattern(source, { ...base, type, retouches: { haut: { col: 0.06 } } });
    const height = (loop) => loop.reduce((s, i) => s + plain.position[3 * i + 1], 0) / loop.length, rim = loopsOf(source.simTris).reduce((top, loop) => (height(loop) > height(top) ? loop : top));
    /** Distance d'un point au bord de l'encolure, pris comme une ligne. */
    const away = (cloth, p) => Math.min(...rim.map((a, n) => {
      const b = rim[(n + 1) % rim.length], from = [0, 1, 2].map((k) => cloth[3 * a + k]), way = from.map((v, k) => cloth[3 * b + k] - v), to = from.map((v, k) => p[k] - v);
      const t = Math.min(1, Math.max(0, way.reduce((s, v, k) => s + v * to[k], 0) / (way.reduce((s, v) => s + v * v, 0) || 1)));
      return Math.hypot(...to.map((v, k) => v - way[k] * t));
    }));
    const was = all(source.collar.position).map((p) => away(plain.position, p)), now = all(cut.collar.position).map((p) => away(cut.position, p)), foot = was.flatMap((d, i) => (d < 0.005 ? [now[i] - d] : []));
    expect(foot.length).toBeGreaterThan(30); expect(Math.max(...foot)).toBeLessThan(0.002);
    // Attaché aux mêmes os que le tissu où il est cousu, il ne s'en écarte pas quand le buste tourne : le même point, porté par l'un ou par l'autre, reste au même endroit.
    const turnOf = (part, i) => { const by = new Map(); for (let k = 0; k < 4; k++) by.set(part.skinIndex[4 * i + k], (by.get(part.skinIndex[4 * i + k]) ?? 0) + part.skinWeight[4 * i + k] / 255); return by; };
    const apart = was.flatMap((d, i) => { if (d >= 0.005) return []; const p = at(cut.collar.position, i), near = rim.reduce((best, a) => (gap(p, at(cut.position, a)) < gap(p, at(cut.position, best)) ? a : best)), [a, b] = [turnOf(cut.collar, i), turnOf(cut, near)]; return [[...new Set([...a.keys(), ...b.keys()])].reduce((s, bone) => s + Math.abs((a.get(bone) ?? 0) - (b.get(bone) ?? 0)), 0) / 2]; });
    expect(Math.max(...apart)).toBeLessThan(0.2);
    rim.forEach((i) => expect(cut.slack[i]).toBe(plain.slack[i])); // aussi tenu qu'avant : sinon il s'en écarte en marchant
  });

  it('entre deux coupes, la taille passe de l’une à l’autre', () => {
    const wide = (taille, coupe = 'droite') => { const { position } = fitPattern(garments.tee, { ...base, coupe, retouches: { haut: { taille } } }); return all(position).filter(([x, y]) => Math.abs(x) < 0.26 && Math.abs(y - 1.03) < 0.03).reduce((s, [x, , z]) => s + Math.hypot(x, z), 0); };
    expect(wide(-1)).toBeCloseTo(wide(undefined, 'cintree'), 6); expect(wide(1, 'cintree')).toBeCloseTo(wide(undefined, 'ample'), 6); expect(wide(0, 'ample')).toBeCloseTo(wide(undefined), 6);
    expect(wide(0.5)).toBeGreaterThan(wide(0)); expect(wide(-0.5)).toBeLessThan(wide(0));
  });

  it('une jupe s’évase sans bouger aux hanches', () => {
    const cut = fitPattern(lower.godets, drapedDesign({ ...base, bottom: 'godets', retouches: { bas: { ample: 0.3 } } })).position, plain = lower.godets.position, radius = (p, i) => Math.hypot(p[3 * i], p[3 * i + 2]);
    let hem = 0, hips = 0;
    for (let i = 0; i < plain.length / 3; i++) { const grown = radius(cut, i) / radius(plain, i); if (plain[3 * i + 1] < 0.5) hem = Math.max(hem, grown); if (plain[3 * i + 1] > 0.96) hips = Math.max(hips, Math.abs(grown - 1)); }
    expect(hem).toBeCloseTo(1.3, 1); expect(hips).toBeLessThan(0.001);
  });

  it('sans retouche, la pièce reste celle de Blender', () => {
    const { tee } = garments;
    expect(recut(tee, layoutOf('tee'), {})).toBe(tee); expect(fitPattern(tee, { ...base, retouches: { haut: {} } }).uv).toBe(tee.uv);
    expect(panelsOf(tee, layoutOf('tee'))).toBe(panelsOf(tee, layoutOf('tee')));
  });
});

describe('bornes des retouches', () => {
  it('n’offre que ce que la pièce permet', () => {
    expect(retouchable({ ...base, type: 'chemisier' }, 'haut').manche).toBeUndefined(); expect(retouchable({ ...base, type: 'chemise' }, 'haut').col).toBeUndefined();
    expect(retouchable({ ...base, port: 'rentre' }, 'haut').long).toBeUndefined(); expect(retouchable(base, 'bas')).toEqual({}); expect(retouchable(base, 'veste')).toEqual({});
    expect(retouchable({ ...base, bottom: 'traine' }, 'bas').long).toBeUndefined(); expect(limitsOf('haut', 'dessin-1', { imported: true })).toEqual({});
    for (const kind of Object.keys(PANTALONS)) expect(limitsOf('bas', kind, PANTALONS[kind]).ample).toBeUndefined();
  });
  it('garde un ourlet de jupe au-dessus du sol', () => { for (const [kind, sheet] of Object.entries(JUPES)) { const { long } = limitsOf('bas', kind, sheet); if (long) expect((sheet.low ?? sheet.hem) - long[1]).toBeGreaterThan(0.03); } });
  it('ramène une mesure dans ses bornes et oublie le reste', () => {
    const limits = { long: [-0.1, 0.1], taille: [-1, 1] };
    expect(within({ long: 3, taille: 0, col: 1 }, limits)).toEqual({ long: 0.1, taille: 0 }); expect(within({ long: 0.0001 }, limits)).toEqual({});
    for (const odd of [null, 'x', [], { long: 'a' }, { long: NaN }]) expect(within(odd, limits)).toEqual({});
    expect(within(Object.create({ long: 0.1 }), limits)).toEqual({});
  });
});

describe('ce que les retouches découvrent du corps', () => {
  const navel = [0.02, 1.08, 0.1];
  it('un haut court laisse voir la taille, un haut allongé ne montre rien', () => {
    const short = coverOf({ ...base, retouches: { haut: { long: -0.18 } } }), plain = coverOf(base);
    expect(short.crop).toBe(true); expect(bareUnder(short)(navel)).toBe(true); expect(plain.crop).toBe(false); expect(bareUnder(plain)(navel)).toBe(false);
    expect(coverOf({ ...base, port: 'rentre', retouches: { haut: { long: -0.18 } } }).crop).toBe(false);
  });
  it('une jupe raccourcie montre plus de jambe', () => { const legs = (retouches) => coverOf({ ...base, bottom: 'crayon', retouches }).legs; expect(legs({ bas: { long: -0.25 } })).toBeGreaterThan(legs()); expect(legs({ bas: { long: 0.2 } })).toBe(legs()); expect(coverOf({ ...base, bottom: 'large', retouches: { bas: { long: -0.3 } } }).legs).toBeGreaterThan(0.3); });
  it('une manche raccourcie découvre le bras, une encolure descendue la gorge', () => {
    expect(coverOf({ ...base, type: 'chemise', retouches: { haut: { manche: -0.2 } } }).sleeve).toBeCloseTo(MODELS.chemise.sleeve - 0.2, 6);
    expect(coverOf({ ...base, veste: 'blazer', retouches: { veste: { manche: -0.1 } } }).cuff).toBeCloseTo(VESTES.blazer.cuff - 0.1, 6);
    // Sous une manche de veste raccourcie, celle de la chemise couvre encore le bras : la peau ne reparaît pas entre les deux.
    expect(coverOf({ ...base, type: 'chemise', veste: 'blazer', retouches: { veste: { manche: -0.16 } } }).sleeve).toBeCloseTo(MODELS.chemise.sleeve, 6);
    const throat = [0.02, 1.35, 0.1]; expect(bareUnder(coverOf(base))(throat)).toBe(false); expect(bareUnder(coverOf({ ...base, retouches: { haut: { col: 0.05 } } }))(throat)).toBe(true);
  });
});

describe('retouches dans l’état', () => {
  const state = { ...INITIAL, design: { ...INITIAL.design, ...base, zones: [] } }, retouches = (s) => s.design.retouches;
  it('se rangent par pièce et disparaissent à zéro', () => {
    const one = actions.retouch(state, 'haut', { long: -0.1 });
    expect(retouches(one)).toEqual({ haut: { long: -0.1 } }); expect(retouches(actions.retouch(one, 'haut', { col: 0.02 }))).toEqual({ haut: { long: -0.1, col: 0.02 } });
    expect('retouches' in actions.retouch(one, 'haut', { long: 0 }).design).toBe(false); expect('retouches' in actions.retouch(one, 'haut', null).design).toBe(false);
    expect(actions.retouch(state, 'cape', { long: 1 })).toBe(state); expect(actions.retouch(state, 'haut', { long: 0 })).toBe(state); expect(actions.retouch(one, 'haut', { long: -0.1 })).toBe(one);
  });
  it('ne passent pas d’une pièce à l’autre', () => {
    const all3 = actions.retouch(actions.retouch(actions.retouch({ ...state, design: { ...state.design, bottom: 'crayon', veste: 'blazer', surtout: 'noir' } }, 'haut', { long: -0.05, taille: 0.4 }), 'bas', { long: -0.1 }), 'veste', { long: 0.05 });
    expect(Object.keys(retouches(all3)).sort()).toEqual(['bas', 'haut', 'veste']);
    expect(retouches(actions.setDesign(all3, { type: 'polo' })).haut).toBeUndefined(); expect(retouches(actions.setDesign(all3, { type: 'polo' })).bas).toEqual({ long: -0.1 });
    expect(retouches(actions.setDesign(all3, { bottom: 'godets' })).bas).toBeUndefined(); expect(retouches(actions.setDesign(all3, { veste: 'manteau' })).veste).toBeUndefined();
    expect(retouches(actions.setDesign(all3, { coupe: 'ample' })).haut).toEqual({ long: -0.05 }); expect(retouches(actions.setDesign(all3, { motif: 'rayures' }))).toEqual(retouches(all3));
  });
  it('gardent l’ourlet d’un haut qu’on rentre, et le rendent en le sortant', () => {
    const tucked = actions.setDesign(actions.retouch(state, 'haut', { long: -0.1 }), { port: 'rentre' });
    expect(retouchOf(tucked.design, 'haut')).toEqual({}); expect(retouchOf(actions.setDesign(actions.retouch(tucked, 'haut', { col: 0.03 }), { port: 'libre' }).design, 'haut')).toEqual({ long: -0.1, col: 0.03 });
  });
  it('survivent au vestiaire et aux liens, dans leurs bornes', () => {
    const saved = (more, design = {}) => cleanCreation({ design: { ...state.design, ...design, retouches: more } }).design.retouches;
    expect(saved({ haut: { long: -0.1, autre: 2 }, bas: { long: 1 }, cape: { long: 1 } })).toEqual({ haut: { long: -0.1 } }); expect(saved({ haut: { long: -9 } }).haut.long).toBeCloseTo(retouchable(base, 'haut').long[0], 9);
    expect(saved({ haut: { long: -0.1 } }, { port: 'rentre' })).toEqual({ haut: { long: -0.1 } }); for (const odd of ['x', 3, null, [], { haut: 'x' }, { haut: { long: 'a' } }]) expect(saved(odd)).toBeUndefined();
  });
  it('chaque pièce ne lit que les siennes', () => {
    const design = { ...base, bottom: 'crayon', veste: 'blazer', retouches: { haut: { long: -0.05 }, bas: { long: -0.1 }, veste: { manche: -0.05 } } };
    expect(drapedDesign(design)).toMatchObject({ type: drapedType('crayon'), retouche: { long: -0.1 } }); expect(vesteDesign(design)).toMatchObject({ type: vesteType('blazer'), retouche: { manche: -0.05 } });
  });
});
