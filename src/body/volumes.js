// Volumes simples du corps contre lesquels le tissu vient buter, ajustés au buste réel.
import { Vector3 } from 'three';
import { humanize } from './proportions.js';
import { BONE_INDEX, bonePos, BONES, HITS, restPos } from './skeleton.js';

// Sous une jupe ou un pantalon souple, la cuisse est prise au plus juste : le tissu la suit de près quand elle avance.
const THIGH = { wide: (s, thigh) => [[s * 0.093, 0.87, 0], 0.110, [s * 0.11, 0.62, 0.003], thigh], snug: (s) => [[s * 0.091, 0.88, 0.004], 0.090, [s * 0.093, 0.62, 0.006], 0.069] };
const half = (s, S, [top, ra, low, rb]) => [
  [HITS.buste, 'chest', [s * 0.062, 1.365, 0], 0.096, 'chest', [s * 0.050, 1.28, 0.013], 0.093],
  [HITS.buste, 'chest', [s * 0.050, 1.28, 0.013], 0.093, 'spine', [s * 0.036, 1.13, 0.012], 0.081],
  [HITS.buste, 'spine', [s * 0.036, 1.13, 0.012], 0.081, 'hips', [s * 0.066, 0.93, -0.008], 0.110],
  [HITS.cuisses, `thigh${S}`, top, ra, `thigh${S}`, low, rb],
  [s > 0 ? HITS.brasG : HITS.brasD, `arm${S}`, bonePos(`arm${S}`), 0.052, `fore${S}`, bonePos(`fore${S}`), 0.040],
  [s > 0 ? HITS.brasG : HITS.brasD, `fore${S}`, bonePos(`fore${S}`), 0.040, `hand${S}`, bonePos(`hand${S}`), 0.028],
];
// Sous une jupe, le tissu bute aussi contre le genou et le mollet, qui saille derrière l'os.
const calves = (s, S) => [
  [HITS.mollets, `thigh${S}`, [s * 0.093, 0.62, 0.006], 0.068, `shin${S}`, [s * 0.094, 0.505, -0.004], 0.063],
  [HITS.mollets, `shin${S}`, [s * 0.098, 0.46, -0.014], 0.060, `foot${S}`, [s * 0.098, 0.09, -0.020], 0.041],
];
const BELLY = [
  [HITS.buste, 'spine', [0, 1.11, 0.011], 0.083, 'hips', [0, 0.98, -0.007], 0.099],
  [HITS.buste, 'hips', [0, 0.98, -0.007], 0.099, 'hips', [0, 0.84, -0.008], 0.116],
];
const capsule = ({ group, ra, rb }, a, b) => ({ group, ra, rb, ax: a.x, ay: a.y, az: a.z, bx: b.x - a.x, by: b.y - a.y, bz: b.z - a.z, ll: a.distanceToSquared(b) || 1e-9 });
const local = (p, bone) => new Vector3(...humanize(p).map((v, k) => v - restPos(bone)[k]));

/**
 * Capsules attachées aux os : `la` et `lb` sont leurs extrémités dans le repère de chaque os.
 * @param {{ thigh?: number, shins?: boolean }} [options] rayon au bas de la cuisse, plus large sous un short ; `shins` : jambe entière, prise au plus juste
 */
export const volumes = ({ thigh = 0.090, shins = false } = {}) => [...half(1, 'L', THIGH[shins ? 'snug' : 'wide'](1, thigh)), ...half(-1, 'R', THIGH[shins ? 'snug' : 'wide'](-1, thigh)), ...BELLY, ...(shins ? [...calves(1, 'L'), ...calves(-1, 'R')] : [])]
  .map(([group, a, pa, ra, b, pb, rb]) => ({ group, ra, rb, a: BONE_INDEX[a], b: BONE_INDEX[b], la: local(pa, a), lb: local(pb, b) }));

// Le soulier entier, ajusté sur les chaussures finies : talon, cou-de-pied, plante en deux moitiés, pointe, nœud des lacets.
// Un ourlet qui frôle le sol s'y pose au lieu de le traverser, même par-derrière, quand le pied levé montre sa semelle.
const SHOE = (s, S) => [
  [`foot${S}`, [s * 0.100, 0.065, -0.064], 0.034, `foot${S}`, [s * 0.098, 0.035, -0.050], 0.050],
  [`foot${S}`, [s * 0.097, 0.074, -0.036], 0.035, `foot${S}`, [s * 0.102, 0.067, 0.039], 0.037],
  [`foot${S}`, [s * 0.077, 0.056, 0.037], 0.045, `toe${S}`, [s * 0.070, 0.028, 0.110], 0.043],
  [`foot${S}`, [s * 0.100, 0.031, 0.022], 0.045, `toe${S}`, [s * 0.133, 0.026, 0.132], 0.033],
  [`toe${S}`, [s * 0.097, 0.041, 0.131], 0.016, `toe${S}`, [s * 0.100, 0.019, 0.153], 0.038],
  [`foot${S}`, [s * 0.090, 0.103, 0.038], 0.021, `foot${S}`, [s * 0.091, 0.104, 0.045], 0.024],
];
const AIR = { foot: 0.008, toe: 0.009 }; // un talon est carré, une pointe est ronde, et le tissu n'a qu'un point tous les deux centimètres : ce jour évite qu'ils passent entre deux points
const airOf = (bone) => (bone.startsWith('toe') ? AIR.toe : AIR.foot);
/**
 * Volumes des chaussures, sur la silhouette donnée. Mesurés sur les souliers finis : leurs places sont celles du corps réel.
 * @param {{ joint: (bone: string) => number[], sole: (p: number[]) => number[] }} silhouette
 */
export const shod = ({ joint, sole }) => [...SHOE(1, 'L'), ...SHOE(-1, 'R')].map(([a, pa, ra, b, pb, rb]) => {
  const place = (p, bone) => new Vector3(...sole(p)).sub(new Vector3(...joint(bone))), size = (p, r) => Math.hypot(...sole([p[0], p[1] + r, p[2]]).map((v, k) => v - sole(p)[k]));
  return { group: HITS.pieds, ra: size(pa, ra) + airOf(a), rb: size(pb, rb) + airOf(b), a: BONE_INDEX[a], b: BONE_INDEX[b], la: place(pa, a), lb: place(pb, b) };
});

/** Volumes placés par les os : `ax…` est le début du segment, `bx…` son vecteur, `ll` le carré de sa longueur. @param {import('three').Bone[]} bones */
export const posed = (list, bones) => list.map((c) => capsule(c, c.la.clone().applyMatrix4(bones[c.a].matrixWorld), c.lb.clone().applyMatrix4(bones[c.b].matrixWorld)));
/** Volumes du corps au repos, celui sur lequel les vêtements sont cousus. @param {object[]} list @param {(bone: string) => number[]} [joint] articulations d'une autre silhouette */
export const resting = (list, joint = restPos) => list.map((c) => capsule(c, new Vector3(...joint(BONES[c.a].name)).add(c.la), new Vector3(...joint(BONES[c.b].name)).add(c.lb)));

const LEGS = HITS.cuisses | HITS.mollets, SKIN = { low: 0.2, high: 0.86, wide: 0.26, near: 0.06 }; // la peau des jambes : ni le pied, ni le bassin, ni les mains
const LEFT = 0.0015, LEAN = 0.4, PASSES = 160; // écart toléré, en mètres ; part rattrapée en déplaçant le volume plutôt qu'en le gonflant ; retouches au plus
/** Écart entre un point et la surface d'une capsule, et sa place `t` le long d'elle. */
function beyond(c, x, y, z) {
  const px = x - c.ax, py = y - c.ay, pz = z - c.az, t = Math.min(1, Math.max(0, (px * c.bx + py * c.by + pz * c.bz) / c.ll));
  const out = [px - c.bx * t, py - c.by * t, pz - c.bz * t], far = Math.hypot(...out);
  return { t, out, far, over: far - c.ra - (c.rb - c.ra) * t };
}
/** La capsule rattrape le point qui dépasse le plus : ses deux bouts bougent selon qu'il en est proche. */
function widened(c, { t, out, far, over }) {
  const share = 1 / ((1 - t) ** 2 + t ** 2), a = (1 - t) * share, b = t * share, by = out.map((v) => (v / (far || 1)) * over * LEAN), grow = over * (1 - LEAN);
  const next = { ...c, ra: c.ra + grow * a, rb: c.rb + grow * b, ax: c.ax + by[0] * a, ay: c.ay + by[1] * a, az: c.az + by[2] * a, bx: c.bx + by[0] * (b - a), by: c.by + by[1] * (b - a), bz: c.bz + by[2] * (b - a) };
  return { ...next, ll: next.bx ** 2 + next.by ** 2 + next.bz ** 2 || 1e-9 };
}

/**
 * Ajuste les volumes des jambes à la peau d'une silhouette : un mollet ou une cuisse de muscle saillent bien au-delà d'un cylindre, et perceraient une jupe.
 * Là où la peau tient déjà dedans, rien ne change.
 * @param {object[]} list volumes attachés aux os @param {ArrayLike<number>} skin peau au repos, trois nombres par point @param {(bone: string) => number[]} [joint] articulations de la silhouette
 */
export function snug(list, skin, joint = restPos) {
  const caps = resting(list, joint), legs = caps.flatMap((c, i) => (c.group & LEGS ? [i] : [])), points = [];
  if (!legs.length) return list;
  for (let i = 0; i < skin.length; i += 3) if (skin[i + 1] > SKIN.low && skin[i + 1] < SKIN.high && Math.abs(skin[i]) < SKIN.wide) points.push([skin[i], skin[i + 1], skin[i + 2]]);
  const worst = () => {
    const most = new Map();
    for (const p of points) {
      let best = null, at = -1;
      caps.forEach((c, i) => { const seen = beyond(c, ...p); if (!best || seen.over < best.over) { best = seen; at = i; } });
      if (caps[at].group & LEGS && best.over > LEFT && best.over < SKIN.near && best.over > (most.get(at)?.over ?? 0)) most.set(at, best);
    }
    return most;
  };
  const moved = new Set();
  for (let pass = 0; pass < PASSES; pass++) {
    const most = worst();
    if (!most.size) break;
    most.forEach((seen, i) => { caps[i] = widened(caps[i], seen); moved.add(i); });
  }
  const attached = (c, { ax, ay, az, bx, by, bz, ra, rb }) => ({ ...c, ra, rb, la: new Vector3(ax, ay, az).sub(new Vector3(...joint(BONES[c.a].name))), lb: new Vector3(ax + bx, ay + by, az + bz).sub(new Vector3(...joint(BONES[c.b].name))) });
  return list.map((c, i) => (moved.has(i) ? attached(c, caps[i]) : c));
}
