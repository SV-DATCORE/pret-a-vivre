// Tête du modèle : yeux, sourcils, sourire et coiffure, accrochés à l'os de la tête. Les yeux clignent et bougent.
import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshPhysicalMaterial, SphereGeometry, TorusGeometry } from 'three';
import { shade } from '../core/color.js';
import { FACE_SCALE, toFace } from './face.js';
import { bonePos } from './skeleton.js';

const EYE = { at: [0.0312, 1.6772, 0.0674], r: 0.0192, squash: 0.95, iris: 0.6, pupil: 0.28, lid: -0.5 }, HAIR_COLOR = '#2b1a14', BLINK = 0.17;
const geometry = (part) => new BufferGeometry().setAttribute('position', new BufferAttribute(part.position, 3)).setAttribute('normal', new BufferAttribute(part.normal, 3)).setIndex(new BufferAttribute(part.index, 1));
const mesh = (geo, material, name) => { const m = new Mesh(geo, material); m.name = name; m.castShadow = m.receiveShadow = true; return m; };
const cap = (angle, r) => new SphereGeometry(r, 36, 12, 0, Math.PI * 2, 0, angle).rotateX(Math.PI / 2);

// Ouverture des paupières à l'instant t : un clignement toutes les deux à cinq secondes.
export function blinkAt(t) {
  const slot = Math.floor(t / 3.4), start = slot * 3.4 + 0.6 + (((slot * 7919) % 23) / 23) * 2.2, k = (t - start) / BLINK;
  return k <= 0 || k >= 1 ? 1 : 1 - Math.sin(Math.PI * k);
}
// Petits mouvements du regard : il se pose, puis glisse ailleurs.
export function glanceAt(t) {
  const slot = Math.floor(t / 2.3), pick = (n) => (((slot * n) % 31) / 31 - 0.5) * 2;
  return { x: pick(7919) * 0.07, y: pick(6101) * 0.035 };
}

function createEye(s, m) {
  const eye = new Group(), ball = new Group(), lid = new Group(), [x, y, z] = toFace([s * EYE.at[0], EYE.at[1], EYE.at[2]]), origin = bonePos('head'), r = EYE.r * FACE_SCALE;
  const shine = (angle, px, py) => { const g = mesh(cap(angle, r * 1.012), m.spark, 'reflet'); g.rotation.set(-py, px, 0); g.castShadow = false; return g; };
  ball.add(mesh(new SphereGeometry(r, 36, 24), m.white, 'blanc-oeil'), mesh(cap(EYE.iris, r * 1.004), m.iris, 'iris'), mesh(cap(EYE.pupil, r * 1.008), m.pupil, 'pupille'));
  // La paupière est une coquille de peau qui pivote ; la ligne des cils suit son bord.
  const shell = mesh(new SphereGeometry(r * 1.05, 36, 16, 0, Math.PI * 2, 0, Math.PI / 2), m.lid, 'paupiere'), lash = mesh(new TorusGeometry(r * 1.06, r * 0.062, 8, 40, Math.PI).rotateX(Math.PI / 2), m.lash, 'cils');
  lid.add(shell, lash); lid.rotation.z = s * -0.1;
  eye.add(ball, lid, shine(0.15, 0.2, 0.26), shine(0.075, -0.22, -0.2));
  eye.position.set(x - origin[0], y - origin[1], z - origin[2]); eye.scale.y = EYE.squash;
  return { eye, ball, lid };
}

export function createFace(geo) {
  const root = new Group();
  root.name = 'visage';
  const gloss = (color, extra) => new MeshPhysicalMaterial({ color, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05, ...extra });
  const materials = {
    white: gloss('#fbf6f0', { roughness: 0.3, clearcoat: 0.6 }), iris: gloss('#5a3018'), pupil: gloss('#120a08'), spark: new MeshPhysicalMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.8 }),
    lid: new MeshPhysicalMaterial({ roughness: 0.5 }), lash: new MeshPhysicalMaterial({ color: '#1c100c', roughness: 0.6 }), lips: new MeshPhysicalMaterial({ roughness: 0.38, clearcoat: 0.3, clearcoatRoughness: 0.3 }),
    hair: new MeshPhysicalMaterial({ color: HAIR_COLOR, roughness: 0.55, sheen: 0.6, sheenRoughness: 0.4, sheenColor: new Color('#a8694a') }),
  };
  const eyes = [1, -1].map((s) => createEye(s, materials));
  const hair = Object.fromEntries(Object.entries(geo.hair).map(([name, part]) => [name, mesh(geometry(part), materials.hair, `coiffure-${name}`)]));
  root.add(...eyes.map((e) => e.eye), mesh(geometry(geo.lips), materials.lips, 'levres'), mesh(geometry(geo.brows), materials.hair, 'sourcils'), ...Object.values(hair));
  const face = {
    root, materials,
    setHair(name) { Object.entries(hair).forEach(([k, m]) => { m.visible = k === name; }); },
    setSkin(color) { materials.lid.color.set(shade(color, -0.06)); materials.lips.color.set(shade(color, -0.1)).lerp(new Color('#b8373a'), 0.42); },
    update(t) {
      const open = blinkAt(t), { x, y } = glanceAt(t);
      eyes.forEach(({ ball, lid }) => { lid.rotation.x = EYE.lid * open + 0.95 * (1 - open) + y * -0.5; ball.rotation.y += (x - ball.rotation.y) * 0.3; ball.rotation.x += (-y - ball.rotation.x) * 0.3; });
    },
  };
  face.update(0);
  return face;
}
