// Volumes que le tissu évite : au plus juste, mais aucune jambe n'en dépasse.
import { describe, expect, it } from 'vitest';
import { createSilhouette, PLAIN, SILHOUETTES } from '../src/body/silhouettes.js';
import { HITS } from '../src/body/skeleton.js';
import { pairOf } from '../src/body/souliers.js';
import { resting, shod, snug, volumes } from '../src/body/volumes.js';
import { all, geo, read } from './outils.js';

const LEGS = HITS.cuisses | HITS.mollets, list = volumes({ shins: true }), figure = geo.body.figure;
/** De combien la peau des jambes dépasse le volume le plus proche, au pire. */
const peak = (caps, skin) => all(skin).filter(([x, y]) => y > 0.21 && y < 0.8 && Math.abs(x) < 0.26).reduce((most, [x, y, z]) => {
  const over = Math.min(...caps.map((c) => {
    const t = Math.min(1, Math.max(0, ((x - c.ax) * c.bx + (y - c.ay) * c.by + (z - c.az) * c.bz) / c.ll));
    return Math.hypot(x - c.ax - c.bx * t, y - c.ay - c.by * t, z - c.az - c.bz * t) - c.ra - (c.rb - c.ra) * t;
  }));
  return over < 0.06 ? Math.max(most, over) : most;
}, 0);

describe('Volumes des jambes, silhouette par silhouette', () => {
  it('le corps de base tient déjà dans les siens : rien ne change', () => { expect(snug(list, figure.position).every((c, i) => c === list[i])).toBe(true); });
  it('un haut sans volumes de jambes n’est pas concerné', () => { const arms = list.filter((c) => !(c.group & LEGS)); expect(snug(arms, figure.position)).toBe(arms); });
  it.each(SILHOUETTES.slice(1).map(({ id }) => id))('%s : ni cuisse ni mollet ne dépasse de plus de deux millimètres', (id) => {
    const shape = createSilhouette(id, geo, read(`src/assets/silhouettes/${id}.bin`)), skin = shape.worn(figure).position, before = shape.volumes(list), after = snug(before, skin, shape.joint);
    expect(peak(resting(after, shape.joint), skin)).toBeLessThan(0.002);
    // Ajuster n'est pas gonfler : aucune jambe ne prend plus de deux centimètres et demi, et le buste ne bouge pas.
    after.forEach((c, i) => {
      if (!(c.group & LEGS)) { expect(c).toBe(before[i]); return; }
      expect(Math.max(c.ra - before[i].ra, c.rb - before[i].rb)).toBeLessThan(0.025);
    });
  });
  it('le corps de base garde ses articulations', () => { expect(PLAIN.volumes(list)).toBe(list); });
});

describe('Volumes des chaussures', () => {
  const beyond = (caps, [x, y, z]) => Math.min(...caps.map((c) => {
    const t = Math.min(1, Math.max(0, ((x - c.ax) * c.bx + (y - c.ay) * c.by + (z - c.az) * c.bz) / c.ll));
    return Math.hypot(x - c.ax - c.bx * t, y - c.ay - c.by * t, z - c.az - c.bz * t) - c.ra - (c.rb - c.ra) * t;
  }));
  it.each(['derby', 'escarpin'])('%s : le soulier tient dedans, semelle comprise, et l’ourlet s’y pose sans flotter au-dessus', (kind) => {
    const { upper, trim, sole, foot } = geo.shoes[kind], caps = resting(shod(PLAIN)), points = [upper, trim, sole].flatMap((part) => all(pairOf(part).position)).filter(([, y]) => y < 0.13), out = points.map((p) => beyond(caps, p));
    expect(Math.max(...out)).toBeLessThan(0.001);
    // L'escarpin laisse voir le cou-de-pied : c'est lui que l'ourlet rencontre.
    const shown = foot ? [...points, ...all(pairOf(foot).position)] : points, top = (z) => Math.max(...shown.filter((p) => Math.abs(p[2] - z) < 0.01).map((p) => p[1]));
    for (const z of [0, 0.04, 0.08, 0.12]) expect(beyond(caps, [0.097, top(z) + 0.025, z])).toBeGreaterThan(0);
  });
  it('les pieds d’une autre silhouette gardent leurs volumes à leur taille', () => {
    const shape = createSilhouette('costaud', geo, read('src/assets/silhouettes/costaud.bin')), [heel] = shod(shape), [base] = shod(PLAIN);
    expect(heel.ra).toBeGreaterThan(base.ra); expect(heel.ra).toBeLessThan(base.ra * 1.25);
    expect(resting([heel], shape.joint)[0].ay).toBeCloseTo(shape.sole([0.100, 0.065, -0.064])[1], 6);
  });
});
