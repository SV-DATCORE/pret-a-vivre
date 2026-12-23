// Des pétales de fleur d'oranger tombent sur la mariée. Chaque chute ne dépend que du temps : rien à simuler.
import { DoubleSide, InstancedMesh, Matrix4, MeshStandardMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { clamp, lerp } from '../core/sdf.js';

export const PETALS = 320, LANDING = 0.012;
const TOP = 3.4, RISE = 0.5, SLOW = 0.42, SPREAD = 9, NEAR = 0.52, FAR = 2.7, SWAY = 0.1, TURN = Math.PI * 2;
// Hasard toujours identique, sans dépendre de l'ordre des appels.
/** Après ce délai, en secondes, tous les pétales sont au sol. */
export const SETTLED = SPREAD + (TOP + RISE) / SLOW;
const random = (i, salt) => { const v = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453; return v - Math.floor(v); };

/** Place d'un pétale à l'instant `t`, autour de la mariée : il se balance, ralentit, puis reste posé à plat. */
export function fallOf(i, t) {
  const speed = lerp(SLOW, 0.7, random(i, 1)), wait = SPREAD * random(i, 2) ** 1.3, high = TOP + random(i, 3) * RISE, down = clamp(((t - wait) * speed) / (high - LANDING));
  const around = TURN * random(i, 4), away = Math.sqrt(lerp(NEAR ** 2, FAR ** 2, random(i, 5))), air = down < 1 ? 1 - down ** 8 : 0;
  const swing = SWAY * Math.sin(down * (7 + 5 * random(i, 6)) + TURN * random(i, 7)), sway = around + Math.PI / 2;
  return {
    x: Math.sin(around) * away + Math.sin(sway) * swing, y: lerp(high, LANDING, down), z: Math.cos(around) * away + Math.cos(sway) * swing,
    tilt: air * (1.1 * Math.sin(down * 21 + TURN * random(i, 8))), turn: TURN * random(i, 9) + down * lerp(-9, 9, random(i, 10)),
  };
}

// Un pétale étroit, creusé comme une cuillère.
function petal() {
  const geometry = new PlaneGeometry(1, 1, 6, 8).rotateX(-Math.PI / 2), { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const v = position.getZ(i) + 0.5, x = position.getX(i) * 0.62 * Math.sin(Math.PI * clamp(v, 0.04, 0.96)) ** 0.6;
    position.setXYZ(i, x, 0.9 * x * x + 0.5 * (v - 0.5) ** 2, v - 0.5);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function createPetals() {
  const mesh = new InstancedMesh(petal(), new MeshStandardMaterial({ color: '#fff4e9', emissive: '#ffe9d6', emissiveIntensity: 0.32, roughness: 0.62, side: DoubleSide }), PETALS);
  const at = new Vector3(), scale = new Vector3(), turn = new Quaternion(), tilt = new Quaternion(), matrix = new Matrix4(), UP = new Vector3(0, 1, 0), SIDE = new Vector3(1, 0, 0);
  mesh.frustumCulled = false; mesh.visible = false; mesh.castShadow = mesh.receiveShadow = true;
  let time = 0;
  const draw = () => {
    for (let i = 0; i < PETALS; i++) {
      const p = fallOf(i, time);
      turn.setFromAxisAngle(UP, p.turn).multiply(tilt.setFromAxisAngle(SIDE, p.tilt));
      mesh.setMatrixAt(i, matrix.compose(at.set(p.x, p.y, p.z), turn, scale.setScalar(lerp(0.04, 0.062, random(i, 11)))));
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  return {
    mesh,
    /** @param {number} z place de la mariée sur la piste */
    start(z) { time = 0; mesh.position.z = z; draw(); mesh.visible = true; },
    stop() { mesh.visible = false; },
    update(dt) { if (!mesh.visible || time > SETTLED) return; time += dt; draw(); },
  };
}
