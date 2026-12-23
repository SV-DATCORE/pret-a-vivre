// Socle de vitrine : un disque de métal et une tige qui tient le mollet gauche, la jambe d'appui de toutes les poses.
import { CylinderGeometry, Group, LatheGeometry, Mesh, MeshStandardMaterial, Vector2, Vector3 } from 'three';
import { humanize } from './proportions.js';
import { restPos } from './skeleton.js';

const RADIUS = 0.22, ROD = 0.0065, BEHIND = 0.138, INSIDE = 0.03; // la tige passe derrière le talon ; sous une jupe longue, elle s'arrête un peu au-dessus de l'ourlet
const CALF = humanize([0.0974, 0.36, -0.045]);
const PROFILE = [[0, 0.004], [RADIUS - 0.004, 0.004], [RADIUS - 0.001, 0.003], [RADIUS, 0.0008], [RADIUS, -0.002]].map(([x, y]) => new Vector2(x, y));

export function createStand(bones) {
  const root = new Group(), metal = new MeshStandardMaterial({ color: '#dfe2e6', metalness: 0.8, roughness: 0.42, envMapIntensity: 1.5 });
  const mesh = (geometry, name) => { const m = new Mesh(geometry, metal); m.name = name; m.castShadow = m.receiveShadow = true; root.add(m); return m; };
  const plate = mesh(new LatheGeometry(PROFILE.slice().reverse(), 96), 'socle'), rod = mesh(new CylinderGeometry(ROD, ROD, 1, 20), 'tige'), peg = mesh(new CylinderGeometry(ROD * 0.7, ROD * 0.7, 1, 14).rotateX(Math.PI / 2), 'attache');
  const shin = bones.find((b) => b.name === 'shinL'), feet = ['footL', 'footR'].map((name) => bones.find((b) => b.name === name));
  const hold = new Vector3(...CALF.map((v, k) => v - restPos('shinL')[k])), at = new Vector3(), foot = new Vector3(), middle = new Vector3();
  root.name = 'socle-de-vitrine';
  let lid = Infinity;
  return {
    root,
    /** La tige tient le mollet de cette silhouette. @param {{ near: Function, joint: Function }} silhouette */
    fit({ near, joint }) { hold.set(...near(CALF, [0, 0, -1]).map((v, k) => v - joint('shinL')[k])); },
    /** Une jupe longue cache le haut de la tige, qui sinon percerait son dos. @param {number} [hem] hauteur de son ourlet */
    hide(hem = Infinity) { lid = hem < CALF[1] ? hem + INSIDE : Infinity; },
    /** Suit la pose du corps. À appeler une fois les os à jour. */
    follow(body) {
      if (!root.visible) return;
      middle.set(0, 0, 0);
      feet.forEach((bone) => middle.add(body.worldToLocal(foot.setFromMatrixPosition(bone.matrixWorld)).multiplyScalar(0.5)));
      body.worldToLocal(at.copy(hold).applyMatrix4(shin.matrixWorld));
      const back = at.z - BEHIND + 0.045;
      plate.position.set((3 * middle.x + at.x) / 4, 0, (middle.z + back) / 2 + 0.085);
      const top = Math.min(at.y, lid);
      rod.visible = top > 0.02; peg.visible = top === at.y;
      rod.position.set(at.x, top / 2, back); rod.scale.y = Math.max(top, 0.02);
      peg.position.set(at.x, at.y - ROD, (at.z + back) / 2); peg.scale.z = at.z - back;
    },
    /** 1 : en place. 0 : rentré dans le sol, pour le défilé. */
    show(t) { root.visible = t > 0.01; root.scale.setScalar(Math.max(t, 0.01)); },
  };
}
