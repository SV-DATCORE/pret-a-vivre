// Podium de défilé : un mètre ruban géant qui se déroule, et un public d'épingles.
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshPhysicalMaterial, Quaternion, SRGBColorSpace, Vector3 } from 'three';
import { NAME, SIGNATURE } from '../config.js';
import { clamp } from '../core/sdf.js';
import { easing } from '../core/tween.js';
import { look } from './props.js';

export const TAPE = { z0: -3.15, length: 6.2, width: 1.02 };
const PX = 620, ROWS = 180;

function tapeTexture() {
  const w = Math.round(TAPE.width * PX), h = Math.round(TAPE.length * PX), c = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = c.getContext('2d');
  x.fillStyle = '#f7bd16'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#06243a';
  x.fillRect(0, 0, 5, h); x.fillRect(w - 5, 0, 5, h);
  const unit = PX * 0.1; // un « centimètre » géant = 10 cm
  for (let i = 0; i * unit < h; i++) for (let k = 0; k < 10; k++) {
    const y = h - (i + k / 10) * unit, len = k === 0 ? 0.15 : k === 5 ? 0.095 : 0.055;
    [0, w - len * w].forEach((sx) => x.fillRect(sx, y - 2, len * w, k === 0 ? 5 : 3));
  }
  x.textAlign = 'center'; x.textBaseline = 'middle';
  for (let i = 2; i * unit * 2 < h; i++) {
    const n = i * 2, y = h - n * unit;
    x.font = '800 50px "Archivo Variable"';
    [0.235, 0.765].forEach((u) => x.fillText(String(n), w * u, y));
  }
  x.font = '400 132px "Bagel Fat One"';
  [0.24, 0.52, 0.8].forEach((v) => x.fillText(NAME, w / 2, h * v, w * 0.46 * 2));
  x.fillStyle = '#f7bd16'; x.fillRect(w * 0.16, h * 0.905, w * 0.68, 110);
  x.fillStyle = '#06243a'; x.font = '700 44px "Archivo Variable"';
  x.fillText(SIGNATURE, w / 2, h * 0.905 + 55, w * 0.64);
  return Object.assign(new CanvasTexture(c), { colorSpace: SRGBColorSpace, anisotropy: 12 });
}

function createTape() {
  const count = (ROWS + 1) * 2, position = new BufferAttribute(new Float32Array(count * 3), 3), normal = new BufferAttribute(new Float32Array(count * 3), 3), uv = new Float32Array(count * 2), index = [];
  for (let i = 0; i <= ROWS; i++) { uv.set([0, 1 - i / ROWS, 1, 1 - i / ROWS], i * 4); if (i < ROWS) { const a = i * 2; index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
  const geometry = new BufferGeometry().setAttribute('position', position).setAttribute('normal', normal).setAttribute('uv', new BufferAttribute(uv, 2));
  geometry.setIndex(index);
  const mesh = new Mesh(geometry, new MeshPhysicalMaterial({ map: tapeTexture(), side: DoubleSide, roughness: 0.78, specularIntensity: 0.4 }));
  mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;
  // `t` : part déroulée, de 0 (bobine) à 1 (à plat).
  const unroll = (t) => {
    const front = TAPE.length * t, rest = TAPE.length - front, R0 = Math.sqrt(0.0036 + (rest * 0.016) / Math.PI);
    for (let i = 0; i <= ROWS; i++) {
      const s = (i / ROWS) * TAPE.length, over = s - front;
      let y = 0.004, z = TAPE.z0 + s, ny = 1, nz = 0;
      if (over > 0) {
        let a = 0, r = R0, left = over;
        while (left > 0) { const step = Math.min(left, 0.05); a += step / Math.max(r, 0.03); r -= 0.0025 * (step / Math.max(r, 0.03)); left -= step; }
        y = 0.004 + R0 - Math.cos(a) * r; z = TAPE.z0 + front + Math.sin(a) * r; ny = Math.cos(a); nz = -Math.sin(a);
      }
      for (const k of [0, 1]) { const o = (i * 2 + k) * 3; position.array.set([(k - 0.5) * TAPE.width, y, z], o); normal.array.set([0, ny, nz], o); }
    }
    position.needsUpdate = normal.needsUpdate = true;
    mesh.visible = t > 0.002;
  };
  unroll(0);
  return { mesh, unroll };
}

const SEATS = 11;
function createCrowd(props) {
  const n = SEATS * 2, heads = new InstancedMesh(props.parts.epingle_tete.geometry.clone().translate(0, -1, 0), look('tete', { color: '#ffffff' }), n), stems = new InstancedMesh(props.parts.epingle_tige.geometry, look('acier'), n);
  const seats = Array.from({ length: n }, (_, i) => {
    const side = i % 2 ? 1 : -1, k = Math.floor(i / 2), j = ((i * 37) % 17) / 17;
    return { x: side * (0.92 + j * 0.2), z: -2.3 + k * 0.46 + (j - 0.5) * 0.12, h: 0.5 + j * 0.2, phase: j * 6.28, size: 1.15 + j * 0.45 };
  });
  heads.castShadow = stems.castShadow = true; heads.frustumCulled = stems.frustumCulled = false;
  const m = new Matrix4(), q = new Quaternion(), p = new Vector3(), s = new Vector3(), up = new Vector3(0, 1, 0), dir = new Vector3();
  return {
    heads, stems,
    setColors(list) { seats.forEach((_, i) => heads.setColorAt(i, new Color(list[(i * 5 + (i >> 1)) % list.length]))); heads.instanceColor.needsUpdate = true; },
    // Les épingles poussent, battent la mesure et se penchent vers le mannequin.
    update(show, beat, target) {
      seats.forEach((seat, i) => {
        const grow = easing.back(clamp(show * 2.2 - (i / n) * 1.2)), near = Math.exp(-(((target.z - seat.z) / 1.1) ** 2));
        const bob = 1 + 0.035 * Math.sin(beat * Math.PI * 2 + seat.phase * 0.2);
        dir.set(-Math.sign(seat.x) * (0.05 + 0.2 * near), 1, 0.16 * clamp((target.z - seat.z) * 0.5, -1, 1)).normalize();
        q.setFromUnitVectors(up, dir);
        const h = Math.max(0.0001, seat.h * grow * bob);
        stems.setMatrixAt(i, m.compose(p.set(seat.x, -0.02, seat.z), q, s.set(1, h, 1)));
        heads.setMatrixAt(i, m.compose(p.addScaledVector(dir, h), q, s.setScalar(Math.max(0.0001, seat.size * grow))));
      });
      heads.instanceMatrix.needsUpdate = stems.instanceMatrix.needsUpdate = true;
      heads.visible = stems.visible = show > 0.001;
    },
  };
}

export function createRunway(props) {
  const root = new Group(), tape = createTape(), crowd = createCrowd(props), box = props.group(props.make('boitier', look('boitier', { color: '#e2382d' })), 'boitier_bouton');
  box.rotation.z = -Math.PI / 2; box.scale.set(1.5, 3.7, 1.5); box.position.set(0, 0.75, TAPE.z0 - 0.45);
  root.add(tape.mesh, crowd.heads, crowd.stems, box);
  let open = 0;
  return { root, crowd, get open() { return open; }, unroll(t) { open = t; tape.unroll(t); }, update(beat, target) { crowd.update(clamp(open * 1.5 - 0.5), beat, target); } };
}
