// Deux tissus l'un sur l'autre, l'enjambée d'une jupe, et ce qu'on recopie d'une tenue.
import { describe, expect, it } from 'vitest';
import { HITS } from '../src/body/skeleton.js';
import { resting, volumes } from '../src/body/volumes.js';
import { coverOf } from '../src/garment/cover.js';
import { createCloth, depths } from '../src/garment/cloth.js';
import { edgeDistance, lasting, layered, mended, normalsOf, openButtons, pressCollar, sinkAt } from '../src/garment/couches.js';
import { createStride, sampled } from '../src/garment/enjambee.js';
import { batched, relax, unfold } from '../src/garment/liens.js';
import { shownIn, tuckedUnder, wornPieces } from '../src/garment/portees.js';
import { coarsestOf, enrollDraped, isDrapedType, MODELS } from '../src/garment/models.js';
import { isDraped } from '../src/garment/souples.js';
import { createSilhouette } from '../src/body/silhouettes.js';
import { wornCollar } from '../src/garment/garment.js';
import { all, at, geo, read } from './outils.js';

/** Tube vertical ouvert aux deux bouts, normales vers l'extérieur. */
function tube({ radius, low, high, around = 40, step = 0.02 }) {
  const rows = Math.round((high - low) / step) + 1, position = new Float32Array(3 * rows * around), tris = [];
  for (let r = 0; r < rows; r++) for (let k = 0; k < around; k++) {
    const a = (2 * Math.PI * k) / around;
    position.set([radius * Math.sin(a), low + r * step, radius * Math.cos(a)], 3 * (r * around + k));
    if (r === rows - 1) continue;
    const [p, q, s, t] = [r * around + k, r * around + ((k + 1) % around), (r + 1) * around + k, (r + 1) * around + ((k + 1) % around)];
    tris.push(p, q, t, p, t, s);
  }
  return { position, tris: Uint32Array.from(tris) };
}
const height = (position, i) => position[3 * i + 1], far = (position, i) => Math.hypot(position[3 * i], position[3 * i + 2]);

describe('couches', () => {
  const inner = tube({ radius: 0.14, low: 0.7, high: 1.1 }), outer = tube({ radius: 0.15, low: 0.9, high: 1.3 });
  it('trouve des normales de longueur 1, tournées dehors', () => {
    const n = normalsOf(inner.position, inner.tris);
    for (let i = 0; i < n.length; i += 3) { expect(Math.hypot(n[i], n[i + 1], n[i + 2])).toBeCloseTo(1, 5); expect(n[i] * inner.position[i] + n[i + 2] * inner.position[i + 2]).toBeGreaterThan(0); }
  });
  it('mesure la distance au bord libre', () => {
    const away = edgeDistance(outer.position, outer.tris);
    away.forEach((d, i) => { const real = Math.min(height(outer.position, i) - 0.9, 1.3 - height(outer.position, i)); expect(d).toBeCloseTo(Math.min(0.12, real), 2); });
  });
  it('ne cache du dessous que ce qui passe sous l’autre', () => {
    const { hidden, bind } = layered(inner, outer);
    hidden.forEach((d, i) => { const y = height(inner.position, i); if (y < 0.86) expect(d).toBeCloseTo(-0.12, 6); if (y > 0.885 && y < 0.899) { expect(d).toBeLessThan(0); expect(d).toBeGreaterThan(-0.03); } if (y > 0.97) expect(d).toBeGreaterThan(0.04); });
    bind.forEach((j, i) => { if (height(outer.position, i) < 1.05) expect(j).toBeGreaterThanOrEqual(0); if (height(outer.position, i) > 1.15) expect(j).toBe(-1); });
  });
  it('une veste ajustée plaque le haut ample qui la dépasse, et lui seul', () => {
    const loose = tube({ radius: 0.18, low: 0.7, high: 1.2 }), jacket = tube({ radius: 0.15, low: 0.9, high: 1.3 }), { press, hidden } = layered(loose, jacket, { tight: true });
    expect(layered(loose, jacket).press).toBeNull();
    press.forEach((v, i) => { const y = height(loose.position, i); if (y < 0.8) expect(v).toBeLessThan(1e-6); if (y > 1 && y < 1.15) { expect(v).toBeGreaterThan(0.034); expect(v).toBeLessThan(0.0375); expect(hidden[i]).toBeGreaterThan(0); } });
    // Un haut qui tient déjà dessous n'est pas serré davantage.
    layered(inner, outer, { tight: true }).press.forEach((v, i) => { if (height(inner.position, i) < 1) expect(v).toBeLessThan(0.002); });
  });
  it('une veste ne s’accroche pas à la manche de chemise qui la frôle, tournée dans l’autre sens', () => {
    const jacket = tube({ radius: 0.15, low: 0.9, high: 1.3 }), arm = tube({ radius: 0.05, low: 0.8, high: 1.25 }), sleeve = { ...arm, position: arm.position.map((v, k) => (k % 3 ? v : v + 0.23)) };
    expect(layered(sleeve, jacket, { tight: true }).bind.every((j) => j === -1)).toBe(true);
    // Le haut ample qu'elle recouvre, lui, la porte toujours.
    const { bind, press, give } = layered(tube({ radius: 0.18, low: 0.7, high: 1.35 }), jacket, { tight: true });
    expect(bind.every((j) => j >= 0)).toBe(true); give.forEach((v, i) => expect(v).toBeLessThanOrEqual(press[i]));
  });
  it('un pli resté en relief près de l’ouverture s’aligne sur ses voisins plaqués', () => {
    const loose = tube({ radius: 0.17, low: 0.7, high: 1.2 }), jacket = tube({ radius: 0.15, low: 0.9, high: 1.3 }), { press, hidden } = layered(loose, jacket, { tight: true }), row = (i) => i - (i % 40);
    for (let i = 0; i < press.length; i++) if (hidden[i] > 0 && hidden[i] < 0.02) { const mates = Array.from({ length: 40 }, (_, k) => press[row(i) + k]); expect(Math.max(...mates) - press[i]).toBeLessThan(0.012); }
  });
  it('un tissu couvert recule vers le corps, mais sans entrer dans la poitrine', () => {
    expect(sinkAt(-0.12, 1)).toBe(0); expect(sinkAt(0, 1)).toBe(0);
    expect(sinkAt(0.03, 1)).toBeCloseTo(0.014, 6); expect(sinkAt(0.2, 1)).toBeCloseTo(0.014, 6);
    expect(sinkAt(0.2, 1.3)).toBeLessThan(0.0055); expect(sinkAt(0.2, 1.3)).toBeGreaterThan(0);
  });
  it('l’arête d’un pli suit ses voisins couverts, le bord reste visible', () => {
    const fan = [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 1]; // un point entouré de quatre autres
    expect(mended(Float32Array.from([-0.02, 0.02, 0.04, 0.03, 0.03]), fan)[0]).toBeCloseTo(0.03, 6);
    expect(mended(Float32Array.from([-0.02, 0.02, 0.04, -0.01, -0.01]), fan)[0]).toBeCloseTo(-0.02, 6);
    expect(mended(Float32Array.from([0, 0.02, 0.04, 0.03, 0.03]), fan)[0]).toBe(0);
  });
  it('près de l’ouverture d’une veste, le haut reste entier sous la taille', () => {
    const low = [0, 0.95, 0.1], high = [0, 1.3, 0.1], [near, far, chest] = lasting(Float32Array.from([0.04, 0.12, 0.04]), [...low, ...low, ...high]);
    expect(near).toBeLessThan(0); expect(far).toBeCloseTo(0.06, 6); expect(chest).toBeCloseTo(0.04, 6);
  });
  it('un tissu posé sur deux autres n’en traverse aucun', () => {
    const jacket = tube({ radius: 0.145, low: 0.8, high: 1.3 }), below = [inner, tube({ radius: 0.142, low: 0.95, high: 1.3 })], n = jacket.position.length / 3;
    const cloth = createCloth({ position: jacket.position, tris: jacket.tris, slack: new Float32Array(n).fill(0.05), groups: new Uint8Array(n), params: {} });
    cloth.goal.set(jacket.position.map((v, k) => (k % 3 === 1 ? v : v * 0.9))); // le corps rétrécit : la veste voudrait passer dessous
    cloth.layOn(below.map((under) => ({ pos: under.position, normal: normalsOf(under.position, under.tris), bind: layered(under, jacket).bind })));
    for (let i = 0; i < 30; i++) cloth.step(1 / 60, []);
    for (let i = 0; i < n; i++) if (height(cloth.pos, i) > 0.97 && height(cloth.pos, i) < 1.25) expect(far(cloth.pos, i)).toBeGreaterThan(0.1425);
  });
});

describe('pièces recopiées', () => {
  const skirt = tube({ radius: 0.15, low: 0.5, high: 1.04 }), shirt = tube({ radius: 0.152, low: 0.9, high: 1.4 });
  it('range un tissu sous un autre sans déplacer ce qui se voit', () => {
    const { position, hidden } = tuckedUnder({ position: skirt.position, simTris: skirt.tris }, [{ position: shirt.position, simTris: shirt.tris }]);
    for (let i = 0; i < hidden.length; i++) {
      if (!hidden[i]) expect(far(position, i)).toBeCloseTo(0.15, 6);
      if (hidden[i] > 0.03) expect(far(position, i)).toBeCloseTo(0.144, 3);
    }
    expect(Math.max(...hidden)).toBeGreaterThan(0.03);
    expect(tuckedUnder({ position: skirt.position, simTris: skirt.tris }, []).position).toBe(skirt.position);
  });
  it('ne montre pas un bouton couvert, même en partie', () => {
    const buttons = Uint32Array.from([0, 1, 2, 3, 4, 5]), hidden = Float32Array.from([0, 0, 0.001, 0, 0.01, 0]);
    expect([...openButtons(buttons, hidden)]).toEqual([0, 1, 2]); expect(openButtons(buttons, null)).toBe(buttons);
  });
  it('retire ce qui ne se verra jamais, et coupe un haut rentré à la ceinture', () => {
    const seen = shownIn({ depth: (i) => [0, 0.05, 0.06, 0.07][i], height: (i) => [0.9, 0.95, 1.2, 1][i], wide: () => 0.1, trunk: null });
    expect(seen([0, 1, 2])).toBe(true); expect(seen([1, 2, 3])).toBe(false);
    const tucked = shownIn({ depth: () => 0, height: (i) => [0.9, 0.95, 1.2][i], wide: (i) => [0.1, 0.1, 0.1, 0.5][i], trunk: 0.25 });
    expect(tucked([0, 1, 1])).toBe(false); expect(tucked([0, 1, 2])).toBe(true); expect(tucked([0, 1, 3])).toBe(true);
  });
  it('liste les pièces de la plus couverte à la plus visible', () => {
    const shelf = (kinds) => ({ get: (kind) => (kinds.includes(kind) ? { kind } : null) }), studio = { garments: { chemise: { kind: 'chemise' } }, drapes: shelf(['crayon']), vestes: shelf(['blazer']) };
    const roles = (design) => wornPieces(studio, { type: 'chemise', corps: '#fff', bas: '#111', ...design }).map((p) => p.role);
    expect(roles({ port: 'rentre', bottom: 'crayon', veste: 'blazer' })).toEqual(['haut', 'bas', 'veste']);
    expect(roles({ port: 'libre', bottom: 'crayon' })).toEqual(['bas', 'haut']);
    expect(roles({ port: 'libre', bottom: 'trousers' })).toEqual(['haut']);
    expect(roles({ port: 'libre', bottom: 'plissee', veste: 'manteau' })).toEqual(['haut']); // rien n'est chargé
  });
});

describe('enjambée', () => {
  const skirt = tube({ radius: 0.2, low: 0.3, high: 1.04 }), bodies = resting(volumes({ shins: true })), stride = createStride(skirt.position, bodies);
  const rest = Float64Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  it('ne touche pas à une jupe au repos', () => {
    const goal = skirt.position.slice();
    stride.clear(goal, rest, bodies);
    goal.forEach((v, k) => expect(v).toBeCloseTo(skirt.position[k], 4));
  });
  it('s’écarte devant une jambe qui avance, sans bouger la taille', () => {
    const goal = skirt.position.slice(), ahead = bodies.map((c) => (c.ax > 0.05 && c.ay < 0.95 && c.group ? { ...c, bz: c.bz + 0.22, az: c.az + (c.ay < 0.7 ? 0.22 : 0) } : c));
    stride.clear(goal, rest, ahead);
    let most = 0;
    for (let i = 0; i < goal.length; i += 3) { if (skirt.position[i + 1] > 1) expect(goal[i + 2]).toBeCloseTo(skirt.position[i + 2], 6); most = Math.max(most, goal[i + 2] - skirt.position[i + 2]); }
    expect(most).toBeGreaterThan(0.05);
  });
  it('suit la cuisse jusqu’au pli de l’aine, sans la laisser dépasser', () => {
    const tight = tube({ radius: 0.13, low: 0.4, high: 1.04 }), hips = createStride(tight.position, bodies), goal = tight.position.slice();
    const ahead = bodies.map((c) => (c.group === HITS.cuisses ? { ...c, az: c.az + 0.08 } : c)), before = all(tight.position), reach = Math.max(...ahead.filter((c) => c.group === HITS.cuisses).map((c) => c.az + c.ra));
    hips.clear(goal, rest, ahead);
    const crease = all(goal).filter((p, i) => Math.abs(before[i][1] - 0.88) < 0.02 && before[i][2] > 0.125);
    expect(crease.length).toBeGreaterThan(0);
    crease.forEach(([, , z]) => expect(z).toBeGreaterThan(reach - 0.006));
  });

  it('laisse passer la pointe d’un soulier sous l’ourlet, mais s’écarte d’un talon levé derrière', () => {
    const long = tube({ radius: 0.2, low: 0.06, high: 1.04 }), before = all(long.position);
    const heel = (z) => ({ group: HITS.pieds, ax: 0.1, ay: 0.12, az: z, bx: 0, by: 0, bz: 0.02, ll: 0.0004, ra: 0.045, rb: 0.045 }), hem = createStride(long.position, [...bodies, heel(0)]), moved = (z) => { const goal = long.position.slice(); hem.clear(goal, rest, [...bodies, heel(z)]); return Math.max(...all(goal).map((p, i) => Math.hypot(p[0] - before[i][0], p[2] - before[i][2]))); };
    expect(moved(0.25)).toBeLessThan(0.001);
    expect(moved(-0.25)).toBeGreaterThan(0.05);
  });
  it('ne tolère aucun débord contre un soulier, alors qu’il en tolère contre la jambe', () => {
    const at = { ax: 0, ay: 0, az: 0, bx: 0, by: 1, bz: 0, ll: 1, ra: 0.1, rb: 0.1 }, [leg, shoe] = depths(Float32Array.from([0.06, 0.5, 0]), [{ ...at, group: HITS.mollets }, { ...at, group: HITS.pieds }]);
    expect(leg).toBeCloseTo(0.04, 6); expect(shoe).toBe(0);
  });

  // Un manteau par-dessus un pantalon : deux jambes de tissu, écartées d'un grand pas.
  const leg = (x, z) => { const { position } = tube({ radius: 0.09, low: 0.2, high: 1.0 }); return Float32Array.from(position, (v, k) => v + [x, 0, z * Math.max(0, (0.95 - position[3 * Math.floor(k / 3) + 1]) / 0.75)][k % 3]); };
  const trousers = { pos: Float32Array.from([...leg(0.09, 0.3), ...leg(-0.09, -0.3)]) }, trunk = new Uint8Array(skirt.position.length / 3).fill(HITS.cuisses), coat = createStride(skirt.position, bodies, trunk);
  /** De combien un point rentre dans l'enveloppe tendue autour du pantalon, à sa hauteur. */
  const TURNS = Array.from({ length: 48 }, (_, k) => [Math.cos(k * Math.PI / 24), Math.sin(k * Math.PI / 24)]), cloth = all(trousers.pos), spans = new Map();
  const spanAt = (y) => {
    const key = Math.round(y / 0.02);
    if (!spans.has(key)) { const near = cloth.filter((p) => Math.abs(p[1] - key * 0.02) < 0.03); spans.set(key, TURNS.map(([c, s]) => near.reduce((m, p) => Math.max(m, p[0] * c + p[2] * s), -Infinity))); }
    return spans.get(key);
  };
  const inside = ([x, y, z]) => Math.min(...spanAt(y).map((far, k) => far - x * TURNS[k][0] - z * TURNS[k][1]));
  it('tend le manteau autour du pantalon porté dessous, pas de la jambe nue', () => {
    const goal = skirt.position.slice(), before = all(skirt.position), low = before.map((p, i) => i).filter((i) => before[i][1] < 0.85);
    expect(Math.max(...low.map((i) => inside(before[i])))).toBeGreaterThan(0.03);
    coat.clear(goal, rest, bodies, trousers);
    const after = all(goal);
    expect(Math.max(...low.map((i) => inside(after[i])))).toBeLessThan(0.004);
    // Chaque point s'éloigne dans sa propre direction : deux voisins le restent.
    for (const i of low) expect(Math.abs(after[i][0] * before[i][2] - after[i][2] * before[i][0])).toBeLessThan(1e-3);
  });
  it('un manteau fait aussi le tour d’un short, puis pend droit au-dessous', () => {
    const short = tube({ radius: 0.17, low: 0.62, high: 1.0 }), bound = { position: Float32Array.from(short.position, (v, k) => (k % 3 === 2 ? v + 0.09 : v)), skinIndex: new Uint8Array(short.position.length / 3 * 4), skinWeight: Uint8Array.from({ length: short.position.length / 3 * 4 }, (_, k) => (k % 4 ? 0 : 255)) };
    const under = sampled(bound, skirt.position), goal = skirt.position.slice(), long = createStride(skirt.position, bodies, trunk);
    expect(under.hangs).toBe(true); expect(under.pos.length).toBeLessThan(bound.position.length); expect(Math.max(...under.skinWeight)).toBe(1); expect(under.pos).not.toBe(under.rest);
    long.clear(goal, rest, bodies, under);
    const front = (y) => Math.max(...all(goal).filter((p) => Math.abs(p[1] - y) < 0.011).map((p) => p[2]));
    expect(front(0.72)).toBeGreaterThan(0.255); expect(front(0.4)).toBeGreaterThan(0.2); expect(Math.abs(front(0.5) - front(0.4))).toBeLessThan(0.02);
    expect(sampled({ ...bound, position: tube({ radius: 0.17, low: 0.1, high: 0.48 }).position }, skirt.position).hangs).toBe(false);
  });
  it('la jambe avancée compte encore là où l’ourlet du short se relève sur elle', () => {
    // Ourlet à 62 cm derrière, à 74 cm devant ; la cuisse gauche part en avant.
    const short = tube({ radius: 0.17, low: 0.62, high: 1.0 }), pos = Float32Array.from(short.position, (v, k) => (k % 3 === 1 && short.position[k + 1] > 0 ? Math.max(v, 0.74) : v));
    const ahead = bodies.map((c) => (c.group & HITS.cuisses && c.ax > 0 ? { ...c, az: c.az + 0.16 } : c)), goal = skirt.position.slice();
    createStride(skirt.position, bodies, trunk).clear(goal, rest, ahead, { pos, hangs: true });
    const front = Math.max(...all(goal).filter((p) => Math.abs(p[1] - 0.66) < 0.011).map((p) => p[2]));
    const knee = Math.max(...ahead.filter((c) => c.group & HITS.cuisses).map((c) => { const t = Math.min(1, Math.max(0, (0.66 - c.ay) / (c.by || -1e-6))); return Math.abs(c.ay + c.by * t - 0.66) < 0.02 ? c.az + c.bz * t + c.ra + (c.rb - c.ra) * t : 0; }));
    expect(knee).toBeGreaterThan(0.21); expect(front).toBeGreaterThan(knee - 0.01);
  });
  it('dit de combien un point peut revenir, et laisse les manches tranquilles', () => {
    const goal = skirt.position.slice(); coat.clear(goal, rest, bodies, trousers);
    all(goal).forEach((p, i) => { if (p[1] >= 0.85) return; const back = coat.room[i] + 1e-4, n = at(coat.out, i); expect(inside(p.map((v, k) => v - n[k] * back))).toBeLessThan(0.006); });
    const sleeves = createStride(skirt.position, bodies, new Uint8Array(trunk.length).fill(HITS.brasG)), still = skirt.position.slice();
    sleeves.clear(still, rest, bodies, trousers); expect(still).toEqual(skirt.position);
  });
});

describe('col sous une veste', () => {
  const nape = (part) => all(part.position).filter(([x, y, z]) => Math.abs(x) < 0.02 && y > 1.565 && y < 1.62 && z < 0), neck = (y) => Math.min(...nape(geo.body.figure).filter((p) => Math.abs(p[1] - y) < 0.009).map((p) => p[2]));
  /** Recul du dehors du col derrière la nuque, à une hauteur. */
  const out = (collar, y) => neck(y) - Math.min(...nape(collar).filter((p) => Math.abs(p[1] - y) < 0.009).map((p) => p[2]));
  it.each([['tunique', 0], ['chemisier', 0.002], ['raglan', 0.002], ['polo', 0.008], ['chemise', 0.009]])('%s : plaqué contre la nuque sans s’y enfoncer', (type, least) => {
    const { collar } = geo.garments[type] ?? read(`src/assets/vestiaire/${type}.bin`), pressed = pressCollar(collar), heights = [1.575, 1.59, 1.6].filter((h) => Math.max(...nape(collar).map((p) => p[1])) > h);
    expect(heights.length).toBeGreaterThan(0);
    for (const y of heights) expect(out(pressed, y)).toBeGreaterThan(0.001);
    expect(out(collar, 1.575) - out(pressed, 1.575)).toBeGreaterThanOrEqual(least);
  });
  it.each(['muscle', 'costaud', 'ronde'])('sur le corps %s, le col garde sa place sur l’encolure', (id) => {
    const shape = createSilhouette(id, geo, read(`src/assets/silhouettes/${id}.bin`)), { collar } = geo.garments.chemise, worn = shape.worn(collar), under = wornCollar(collar, { type: 'chemise', veste: 'blazer' }, shape, geo.garments.chemise);
    const moved = all(under.position).map((p, i) => Math.hypot(...p.map((v, k) => v - worn.position[3 * i + k])));
    expect(Math.max(...moved)).toBeCloseTo(0.011, 3); // la poussée dans la nuque, et rien d'autre
    expect(all(under.position).every(([x, y], i) => x === worn.position[3 * i] && y === worn.position[3 * i + 1])).toBe(true);
  });
});

describe('liens', () => {
  it('ramène un lien à sa longueur, en partageant selon les masses', () => {
    const pos = Float32Array.from([0, 0, 0, 2, 0, 0]), link = batched(Uint32Array.from([0, 1]), Float32Array.from([1]), Float32Array.from([1, 1]));
    relax(pos, link, 1, 1); expect(pos[0]).toBeCloseTo(0.5); expect(pos[3]).toBeCloseTo(1.5);
    const held = Float32Array.from([0, 0, 0, 2, 0, 0]);
    relax(held, batched(Uint32Array.from([0, 1]), Float32Array.from([1]), Float32Array.from([0, 1])), 1, 1); expect(held[0]).toBe(0); expect(held[3]).toBeCloseTo(1);
  });
  it('un lien entre deux points épinglés disparaît', () => {
    expect(batched(Uint32Array.from([0, 1]), Float32Array.from([1]), new Float32Array(2)).rest).toHaveLength(0);
  });
  it('ne laisse pas un pli se retourner', () => {
    const pos = Float32Array.from([0, 0, 0, 0.1, 0, 0]);
    unfold(pos, batched(Uint32Array.from([0, 1]), Float32Array.from([1]), Float32Array.from([1, 1])), 0.1, 0.8);
    expect(pos[3] - pos[0]).toBeCloseTo(0.8, 5);
  });
});

describe('ce que la tenue cache', () => {
  it('l’encolure s’arrête au premier bouton', () => { for (const type of ['chemise', 'polo']) expect(coverOf({ type, port: 'libre' }).open).toBe(MODELS[type].open); });
  it('la jambe recule sous une jupe, pas sous un pantalon', () => {
    expect(coverOf({ type: 'tee', port: 'libre', bottom: 'plissee' }).skirt).toBe(true); expect(coverOf({ type: 'tee', port: 'libre', bottom: 'trousers' }).skirt).toBe(false);
  });
  it('sous une veste, la manche cache le bras jusqu’à son bord à elle', () => {
    const tee = coverOf({ type: 'tee', port: 'libre' }), over = coverOf({ type: 'tee', port: 'libre', veste: 'blazer' });
    expect(over.sleeve).toBeGreaterThan(tee.sleeve + 0.2); expect(coverOf({ type: 'bustier', port: 'libre', veste: 'manteau' }).cuff).toBeGreaterThan(0.5);
  });
  it('reconnaît un bas souple', () => { expect(isDraped('crayon')).toBe(true); expect(isDraped('trousers')).toBe(false); expect(isDrapedType('bas-large')).toBe(true); expect(isDrapedType('tee')).toBe(false); });
});

it('sur un appareil lent, une jupe longue garde un calcul plus fin que les autres pièces', () => {
  expect(['sirene', 'traine', 'etages', 'large'].map((kind) => coarsestOf(enrollDraped(kind, read(`src/assets/vestiaire/${kind}.bin`))))).toEqual([3, 3, 3, 3]);
  expect(['veste-blazer', 'veste-manteau', 'chemise', enrollDraped('plissee', read('src/assets/vestiaire/plissee.bin'))].map(coarsestOf)).toEqual([2, 2, 2, 2]);
});
