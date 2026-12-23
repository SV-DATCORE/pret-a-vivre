// Pose une main à un endroit précis du corps : l'épaule et le coude se plient en conséquence.
import { Quaternion, Vector3 } from 'three';
import { ARM_DIR, restPos } from './skeleton.js';

const DEG = Math.PI / 180, SLACK = 0.002; // un bras tout à fait tendu casse la manche
const vec = (p) => new Vector3(...p);
const direction = { L: vec(ARM_DIR), R: new Vector3(-ARM_DIR[0], ARM_DIR[1], 0) };
const between = (a, b) => vec(restPos(b)).sub(vec(restPos(a)));

// Triangle épaule, coude, poignet, ou hanche, genou, cheville : deux longueurs connues, la troisième est la distance à couvrir.
export const bend = (upper, fore, far) => {
  const d = Math.min(upper + fore - SLACK, Math.max(Math.abs(upper - fore) + SLACK, far)), along = (upper * upper - fore * fore + d * d) / (2 * d);
  return { along, out: Math.sqrt(Math.max(0, upper * upper - along * along)) };
};

/**
 * Le buste sert de repère : les points se lisent sur le corps au repos, face à +Z, sa gauche en +X.
 * @param {'L'|'R'} side
 * @param {{ to: number[], elbow: number[], palm?: number[], twist?: number }} aim
 *   `to` : place du poignet ; `elbow` : côté où part le coude ; `palm` : direction des doigts ; `twist` : torsion de l'avant-bras, en degrés
 * @returns {Record<string, Quaternion>} rotations du bras, de l'avant-bras et de la main
 */
export function reach(side, { to, elbow, palm, twist = 0 }) {
  const rest = direction[side], shoulder = vec(restPos(`arm${side}`)), upper = between(`arm${side}`, `fore${side}`).length(), fore = between(`fore${side}`, `hand${side}`).length();
  const line = vec(to).sub(shoulder), axis = line.clone().normalize(), pole = vec(elbow), { along, out } = bend(upper, fore, line.length());
  pole.addScaledVector(axis, -pole.dot(axis)).normalize();
  const joint = axis.clone().multiplyScalar(along).addScaledVector(pole, out), wrist = axis.clone().multiplyScalar(Math.min(line.length(), upper + fore - SLACK));
  const arm = new Quaternion().setFromUnitVectors(rest, joint.clone().normalize()), back = arm.clone().invert();
  const turn = new Quaternion().setFromUnitVectors(rest, wrist.sub(joint).normalize().applyQuaternion(back)).multiply(new Quaternion().setFromAxisAngle(rest, twist * DEG));
  const hand = new Quaternion();
  if (palm) hand.setFromUnitVectors(rest, vec(palm).normalize().applyQuaternion(arm.clone().multiply(turn).invert()));
  return { [`arm${side}`]: arm, [`fore${side}`]: turn, [`hand${side}`]: hand };
}
