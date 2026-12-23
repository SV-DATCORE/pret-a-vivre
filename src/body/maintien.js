// Le maintien : construit une pose à partir du bassin, du buste, du regard et de la place des mains. Le pied gauche reste au même endroit d'une pose à l'autre.
import { Quaternion, Vector3 } from 'three';
import { armQ, legQ, mul, poseOf, POSES, rot, stancePose } from './poses.js';
import { bend, reach } from './reach.js';
import { BONE_INDEX as B, restPos } from './skeleton.js';

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const span = (from, to) => new Vector3(...restPos(to)).sub(new Vector3(...restPos(from)));
const LEG = ['hips', 'thighL', 'shinL', 'footL'], SPANS = LEG.slice(1).map((name, i) => span(LEG[i], name));
/** Cheville gauche d'une pose, vue du bassin au repos. @param {{ q: Quaternion[], shift: Vector3 }} pose */
export const ankle = ({ q, shift }) => { const turn = new Quaternion(); return SPANS.reduce((at, span, i) => { turn.multiply(q[B[LEG[i]]]); return at.add(span.clone().applyQuaternion(turn)); }, shift.clone()); };

const HOME = ankle(POSES.poser), LEFT = stancePose('L'), RIGHT = stancePose('R');
const armOf = (pose, side) => Object.fromEntries(['arm', 'fore', 'hand'].map((bone) => [bone + side, pose.q[B[bone + side]]]));
/** Bras d'une main posée sur la hanche, de chaque côté. */
export const HAND_ON_HIP = { L: armOf(LEFT, 'L'), R: armOf(RIGHT, 'R') };
const planted = (pose) => { const off = HOME.clone().sub(ankle(pose)); return { ...pose, shift: pose.shift.clone().add(off.setY(0)) }; };

/** Bras relâché le long du corps. */
export const down = (side, more = {}) => armQ(side, { hang: 10, swing: -3, flex: 14, twist: 16, ...more });
// Pied droit posé au sol, pointe en `to` = [x, z] vue du corps, talon levé de `heel` degrés : la hanche et le genou suivent.
const TOE = span('footR', 'toeR'), THIGH_R = span('thighR', 'shinR'), SHIN_R = span('shinR', 'footR');
const footing = (hips, ground, { to, heel, toe = 12 }) => {
  const sole = mul(rot(Y, -toe), rot(X, heel)), start = span('hips', 'thighR').applyQuaternion(hips);
  const line = new Vector3(to[0], ground + restPos('toeR')[1] - TOE.clone().applyQuaternion(sole).y, to[1]).sub(start), axis = line.clone().normalize(), { along, out } = bend(THIGH_R.length(), SHIN_R.length(), line.length());
  const knee = axis.clone().multiplyScalar(along).addScaledVector(Z.clone().addScaledVector(axis, -Z.dot(axis)).normalize(), out);
  const thigh = new Quaternion().setFromUnitVectors(THIGH_R.clone().normalize(), knee.clone().normalize()), shin = new Quaternion().setFromUnitVectors(SHIN_R.clone().normalize(), line.sub(knee).normalize());
  return { thighR: hips.clone().invert().multiply(thigh), shinR: thigh.clone().invert().multiply(shin), footR: shin.clone().invert().multiply(sole), toeR: rot(X, -heel) };
};
// `sway`, `turn`, `tuck` : bassin (déhanché, rotation, bascule) ; `chest`, `arch` : buste tourné, cambré ; `look`, `tip`, `chin` : regard vers sa gauche,
// tête penchée, menton levé ; `bend` : genou d'appui ; `free` : jambe libre, par ses angles ou par la place de sa pointe. Tout est en degrés.
export const attitude = ({ sway = 5, turn = 6, tuck = 0, chest = -8, arch = 0, look = 4, tip = -2, chin = 0, bend: knee = 0, L = down('L'), R = down('R'), free = {} }) => {
  const hips = mul(rot(Z, sway), rot(Y, turn), rot(X, tuck)), left = legQ('L', hips, { hip: knee / 2, knee, adduct: 9, out: 4, toe: 10 });
  const right = () => (free.to ? footing(hips, ankle(poseOf({ hips, ...left })).y - restPos('footL')[1], free) : legQ('R', hips, { hip: 12, knee: 15, adduct: -12, out: 17, toe: 16, ...free }));
  return planted(poseOf({
    hips, spine: mul(rot(Z, -sway * 1.15), rot(Y, chest * 0.3), rot(X, -tuck - arch * 0.5)), chest: mul(rot(Z, sway * 0.75), rot(Y, chest * 0.7), rot(X, -arch * 0.5)),
    neck: mul(rot(Y, look * 0.4), rot(X, -chin * 0.4)), head: mul(rot(Y, look * 0.6), rot(X, -chin * 0.6), rot(Z, tip)), ...L, ...R,
    ...left, ...right(),
  }));
};
// Une même main, dessinée à gauche, posée du côté voulu.
const flip = (side, [x, y, z]) => [side === 'L' ? x : -x, y, z];
export const lay = (side, { to, elbow, palm, twist = 0 }) => reach(side, { to: flip(side, to), elbow: flip(side, elbow), palm: flip(side, palm), twist: side === 'L' ? twist : -twist });
