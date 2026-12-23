// Poses de vitrine : le mannequin les tient sans bouger. La jambe gauche porte toujours le poids, la tige du socle la tient.
import { Quaternion, Vector3 } from 'three';
import { ARM_DIR, BONES, BONE_INDEX as B } from './skeleton.js';

const DEG = Math.PI / 180;
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
export const rot = (axis, deg) => new Quaternion().setFromAxisAngle(axis, deg * DEG);
export const mul = (...qs) => qs.reduce((a, b) => a.clone().multiply(b));
const armDir = { L: new Vector3(...ARM_DIR), R: new Vector3(-ARM_DIR[0], ARM_DIR[1], 0) };
const sign = { L: 1, R: -1 };
export const poseOf = (map, x = 0) => ({ q: BONES.map((b) => map[b.name] ?? new Quaternion()), shift: new Vector3(x, 0, 0) });

// `hang` : angle avec la verticale ; `swing` : vers l'avant ; `flex` : coude ; `twist` : paume.
export const armQ = (side, { hang, swing, flex, twist }) => {
  const s = sign[side], axis = armDir[side].clone().cross(Z).normalize();
  return { [`arm${side}`]: mul(rot(X, -swing), rot(Z, -s * (40 - hang)), rot(armDir[side], s * twist)), [`fore${side}`]: rot(axis, flex) };
};
export const legQ = (side, hips, { hip, knee, adduct, out, toe }) => {
  const s = sign[side];
  const thigh = mul(rot(Z, -s * adduct), rot(X, -hip), rot(Y, s * out)), shin = rot(X, knee);
  // Compenser l'inclinaison de toute la chaîne pour poser la semelle à plat.
  const foot = mul(hips, thigh, shin).invert().multiply(rot(Y, s * toe));
  return { [`thigh${side}`]: thigh, [`shin${side}`]: shin, [`foot${side}`]: foot };
};

/** Essayage, commun au studio et à la fiche : bras du patron abaissés de 40° à 20°, coudes droits. */
export const fittingPose = () => poseOf({ armL: rot(Z, -20), armR: rot(Z, 20) });

/** Poids sur une jambe, main sur la hanche. `side` : jambe d'appui et main. */
export function stancePose(side = 'L') {
  const o = side === 'L' ? 'R' : 'L', s = sign[side];
  const upper = mul(rot(X, 17), rot(Z, -s * 3));
  const aim = new Vector3(-s * 0.6, -0.62, 0.42).normalize(), grip = new Vector3(-s * 0.1, -0.8, 0.6).normalize();
  const fore = new Quaternion().setFromUnitVectors(armDir[side], aim.clone().applyQuaternion(upper.clone().invert()));
  const hold = upper.clone().multiply(fore).invert();
  const hips = mul(rot(Z, s * 5), rot(Y, s * 6));
  return poseOf({
    hips, spine: mul(rot(Z, -s * 6), rot(Y, -s * 3)), chest: mul(rot(Z, s * 4), rot(Y, -s * 8), rot(X, -2.5)),
    neck: mul(rot(Z, -s * 1.5), rot(Y, s * 2)), head: mul(rot(Y, s * 4), rot(Z, -s * 2)),
    [`arm${side}`]: upper, [`fore${side}`]: fore,
    [`hand${side}`]: new Quaternion().setFromUnitVectors(armDir[side], grip.applyQuaternion(hold)),
    ...armQ(o, { hang: 10, swing: -3, flex: 14, twist: 16 }),
    ...legQ(side, hips, { hip: 0, knee: 0, adduct: 9, out: 4, toe: 10 }),
    ...legQ(o, hips, { hip: 12, knee: 15, adduct: -12, out: 17, toe: 16 }),
  }, s * 0.03);
}

/** Déhanché léger, mains libres et buste dégagé pour lire le plastron. */
export function cataloguePose() {
  const pose = stancePose('L'), upper = {
    ...armQ('L', { hang: 11, swing: -2, flex: 10, twist: 12 }),
    ...armQ('R', { hang: 12, swing: 2, flex: 7, twist: 9 }),
    handL: new Quaternion(), handR: new Quaternion(),
    chest: mul(rot(Z, 1), rot(Y, -6)), neck: rot(Y, 2), head: rot(Y, 1),
  };
  return { ...pose, q: pose.q.map((q, i) => upper[BONES[i].name] ?? q) };
}

/** Un pied devant, l'avant-bras droit plié, la tête un peu tournée : la pose des grands magasins. */
export function windowPose() {
  const hips = mul(rot(Z, 4.5), rot(Y, 7));
  return poseOf({
    hips, spine: rot(Z, -5.5), chest: mul(rot(Z, 2.5), rot(Y, -6)), neck: rot(Y, 6), head: mul(rot(Y, 10), rot(Z, -1.5)),
    ...armQ('L', { hang: 12, swing: -6, flex: 12, twist: 12 }), ...armQ('R', { hang: 14, swing: 7, flex: 34, twist: 22 }),
    ...legQ('L', hips, { hip: 0, knee: 0, adduct: 7, out: 4, toe: 9 }), ...legQ('R', hips, { hip: 13.25, knee: 12, adduct: -6, out: 9, toe: 12 }),
  }, 0.018);
}

/** Pas croisé, bras en balancier : la fin d'un pas de podium, figée. */
export function crossedPose() {
  const hips = mul(rot(Z, 5), rot(Y, -6));
  return poseOf({
    hips, spine: mul(rot(Z, -5.5), rot(Y, 3)), chest: mul(rot(Z, 2), rot(Y, 9)), neck: rot(Y, -3), head: rot(Y, -4),
    ...armQ('L', { hang: 11, swing: 14, flex: 16, twist: 14 }), ...armQ('R', { hang: 12, swing: -13, flex: 11, twist: 12 }),
    ...legQ('L', hips, { hip: -3, knee: 0, adduct: 9, out: 3, toe: 7 }), ...legQ('R', hips, { hip: 14, knee: 10, adduct: 2, out: 4, toe: 5 }),
  }, 0.022);
}

/** Pose tenue par chaque mouvement. « Tourner » fait tourner le socle, le corps ne bouge pas. */
export const POSES = { poser: stancePose(), catalogue: cataloguePose(), vitrine: windowPose(), croise: crossedPose(), tourner: windowPose() };

export const blendPoses = (a, b, t) => {
  if (t <= 0) return a;
  if (t >= 1) return b;
  return { q: a.q.map((q, i) => q.clone().slerp(b.q[i], t)), shift: a.shift.clone().lerp(b.shift, t) };
};

/**
 * Décolle les bras du buste et redresse la tête face à la marche.
 * @param {{ q: Quaternion[], shift: Vector3 }} pose
 * @param {{ open?: number, level?: number }} options `open` en degrés, `level` de 0 (tête libre) à 1 (tête droite)
 */
export function dress(pose, { open = 0, level = 0 }) {
  const q = pose.q.map((v) => v.clone());
  q[B.armL].premultiply(rot(Z, open)); q[B.armR].premultiply(rot(Z, -open));
  if (level > 0) {
    const trunk = mul(q[B.hips], q[B.spine], q[B.chest]), straight = new Quaternion();
    q[B.neck].slerp(trunk.clone().invert().multiply(trunk.clone().slerp(straight, 0.5)), level);
    q[B.head].slerp(mul(trunk, q[B.neck]).invert(), level);
  }
  return { q, shift: pose.shift };
}
