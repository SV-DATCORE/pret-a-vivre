// Une silhouette : le mannequin lisse, sa robe d'un seul drap, et de quoi la coiffer.
import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Group, LatheGeometry, Mesh, MeshPhysicalMaterial, SphereGeometry, Vector2, Vector3 } from 'three';
import { createSilk } from './soie.js';

// Grille (u, v) dont la carte graphique fait un tissu. Les rangs se resserrent où les plis naissent.
export function sheet(columns, rows, spread = (t) => t) {
  const uv = [], index = [], at = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= columns; i++) { uv.push(i / columns, spread(j / rows)); at.push(0, 0, 0); }
  for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
    const a = j * (columns + 1) + i, b = a + columns + 1;
    index.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(at, 3));
  geo.setAttribute('normal', new Float32BufferAttribute(at, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  return geo;
}

// Membre ou gant : une section ovale promenée le long d'une courbe.
function limb(points, widths, depths, flat, rings = 72, sides = 28) {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'centripetal');
  const pos = [], index = [], tangent = new Vector3(), side = new Vector3(), up = new Vector3(), at = new Vector3(), aim = new Vector3(...flat);
  const pickAt = (list, t) => { const k = t * (list.length - 1), i = Math.min(list.length - 2, Math.floor(k)), f = k - i, s = f * f * (3 - 2 * f); return list[i] + (list[i + 1] - list[i]) * s; };
  for (let j = 0; j <= rings; j++) {
    const t = j / rings;
    curve.getPoint(t, at); curve.getTangent(t, tangent);
    side.crossVectors(tangent, aim).normalize(); up.crossVectors(side, tangent).normalize();
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * 2 * Math.PI, w = pickAt(widths, t), d = pickAt(depths, t);
      pos.push(at.x + side.x * Math.cos(a) * w + up.x * Math.sin(a) * d, at.y + side.y * Math.cos(a) * w + up.y * Math.sin(a) * d, at.z + side.z * Math.cos(a) * w + up.z * Math.sin(a) * d);
      if (j < rings) { const p = j * sides + i, q = j * sides + ((i + 1) % sides); index.push(p, p + sides, q, q, p + sides, q + sides); }
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3)); geo.setIndex(index); geo.computeVertexNormals();
  return geo;
}

function head() {
  const geo = new SphereGeometry(1, 56, 44), { position } = geo.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    // Œuf : crâne plein vers l'arrière, menton étroit et légèrement avancé.
    const jaw = y < 0 ? 1 + 0.42 * y * Math.abs(y) - 0.10 * y * y : 1;
    position.setXYZ(i, x * 0.074 * jaw, y * 0.114, z * (z > 0 ? 0.088 : 0.1) * (y < 0 ? 1 + 0.36 * y * Math.abs(y) : 1) + (y < 0 ? 0.018 * y * y : 0));
  }
  geo.computeVertexNormals();
  return geo.translate(0, 1.672, 0.018);
}

// Capeline : calotte basse et bord immense, un peu relevé d'un côté.
function brim() {
  const profile = [[0, 0.085], [0.05, 0.082], [0.082, 0.062], [0.094, 0.02], [0.098, 0], [0.13, -0.006], [0.2, 0.002], [0.29, 0.012], [0.36, 0.008], [0.366, 0.003], [0.36, 0], [0.29, 0.004], [0.2, -0.006], [0.13, -0.014], [0.094, -0.012]];
  const geo = new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), 120), { position } = geo.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i), r = Math.hypot(x, z), a = Math.atan2(x, z), k = Math.max(0, (r - 0.1) / 0.26);
    position.setY(i, position.getY(i) + k * k * (0.035 * Math.cos(2 * a + 0.5) - 0.045 * Math.cos(a - 0.4) + 0.008 * Math.sin(5 * a)));
  }
  geo.computeVertexNormals();
  return geo;
}

const mirror = (points) => points.map(([x, y, z]) => [-x, y, z]);
// Bras posés sur la jupe : épaule, coude ouvert, poignet, doigts réunis.
const ARM = [[0.128, 1.402, -0.006], [0.166, 1.372, -0.006], [0.2, 1.27, -0.016], [0.232, 1.12, -0.024], [0.25, 1.0, 0.02], [0.244, 0.9, 0.09], [0.243, 0.84, 0.13], [0.252, 0.785, 0.162], [0.262, 0.72, 0.18]];
const ARM_W = [0.02, 0.044, 0.04, 0.033, 0.034, 0.027, 0.021, 0.034, 0.006], ARM_D = [0.03, 0.05, 0.043, 0.034, 0.032, 0.024, 0.017, 0.014, 0.004];

/**
 * @param {{ columns?: number, rows?: number, spread?: Function, hat?: boolean, arms?: boolean, skin: object, silk: object, gloves?: object }} options
 */
export function createFigure({ columns = 360, rows = 260, spread, hat = false, arms = true, head: withHead = true, skin, silk: look, trim }) {
  const root = new Group(), silk = createSilk({ span: [1 / columns, 1 / rows / 1.5], ...look });
  const add = (geo, material, depth) => { const m = new Mesh(geo, material); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; if (depth) m.customDepthMaterial = depth; root.add(m); return m; };
  const flesh = new MeshPhysicalMaterial(skin), bust = createSilk({ form: 'corps', span: [1 / 72, 1 / 72], ...skin, sheen: 0 });
  bust.material.side = 0;
  const pale = (m) => { m.receiveShadow = false; return m; };
  const gown = add(sheet(columns, rows, spread), silk.material, silk.depth);
  pale(add(sheet(72, 72), bust.material, bust.depth));
  if (withHead) pale(add(head(), flesh));
  if (arms) [ARM, mirror(ARM)].forEach((p) => pale(add(limb(p, ARM_W, ARM_D, [0.25, 0.1, 1]), flesh)));
  let cap = null;
  if (hat) { cap = add(brim(), trim); cap.position.set(0.004, 1.722, 0.004); cap.rotation.set(-0.1, 0.2, -0.2); }
  // Reflet au sol : la même silhouette, tête en bas, sans ombre portée.
  const mirrored = () => { const m = root.clone(); m.scale.y = -1; m.traverse((o) => { o.castShadow = false; o.frustumCulled = false; }); return m; };
  return { root, gown, silk, flesh, bust, hat: cap, mirrored };
}
