// Modèle 3D (GLB) : mannequin habillé, squelette et deux mouvements. La marche est « sur place » (aucun déplacement de la racine).
import { AnimationClip, BufferAttribute, CanvasTexture, Color, CylinderGeometry, DoubleSide, Group, MeshStandardMaterial, NoColorSpace, QuaternionKeyframeTrack, SkinnedMesh, SRGBColorSpace, Vector3, VectorKeyframeTrack } from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { createMannequin, SLEEVE, SOCK_TOP, toGeometry, TUCK } from '../body/mannequin.js';
import { cycles } from '../body/motion.js';
import { level } from '../body/proportions.js';
import { ARM_DIR, restPos } from '../body/skeleton.js';
import { NAME, SKINS } from '../config.js';
import { REGION } from '../garment/atlas.js';
import { regionAt, resolveDesign, resolvePlacements } from '../garment/design.js';
import { collarTone, paintBase } from '../garment/fabric.js';
import { breathe } from './files.js';
import { decalPatch, followBelow, garmentSurface, keepTriangles } from './surface.js';

const TEXTURE = 2048;
const plain = (name, color, roughness, extra = {}) => Object.assign(new MeshStandardMaterial({ color: new Color(color), roughness, metalness: 0, ...extra }), { name });
const picture = (canvas, colorSpace) => Object.assign(new CanvasTexture(canvas), { colorSpace });
const halfSize = (source, size) => { const c = Object.assign(document.createElement('canvas'), { width: size, height: size }); c.getContext('2d').drawImage(source, 0, 0, size, size); return c; };

// Le corps caché sous les manches et sous l'ourlet est retiré : rien ne peut percer le tissu dans un autre logiciel.
const alongArm = (p, i) => { const s = restPos('armL'); return (Math.abs(p[3 * i]) - s[0]) * ARM_DIR[0] + (p[3 * i + 1] - s[1]) * ARM_DIR[1]; };
function tuckIn(part, kind) {
  const [base, curve] = TUCK[kind], normal = toGeometry(part).attributes.normal.array, P = part.position;
  const over = (i) => P[3 * i + 1] - base - curve * Math.min(1, P[3 * i] ** 2 * 25);
  const position = P.map((v, k) => { const t = Math.min(1, Math.max(0, (over(Math.floor(k / 3)) + 0.004) / 0.038)); return v - normal[k] * t * t * (3 - 2 * t) * 0.034; });
  return keepTriangles({ ...part, position, normal }, (tri) => tri.some((i) => over(i) < 0.055));
}

function dressBody(geo, kind, design, skin, add) {
  const tone = plain('Peau', skin, 0.5), { body } = geo, legs = body.legs.position, low = (tri) => tri.every((i) => legs[3 * i + 1] < SOCK_TOP);
  add('Buste', body.torso, tone); add('Tete', body.head, tone); add('Mains', body.hands, tone);
  add('Bras', keepTriangles(body.arms, (tri) => tri.some((i) => { const t = alongArm(body.arms.position, i); return t < 0 || t > SLEEVE[kind]; })), tone);
  if (kind === 'shorts') { add('Jambes', keepTriangles(body.legs, (t) => !low(t)), tone); add('Chaussettes', keepTriangles(body.legs, low), plain('Chaussettes', design.second, 0.95)); }
  add('Chaussures', body.shoes, plain('Chaussures', '#f4f1ea', 0.6)); add('Semelles', body.soles, plain('Semelles', '#ffffff', 0.75));
  add(kind === 'shorts' ? 'Short' : 'Pantalon', tuckIn(geo.bottoms[kind], kind), plain('Bas', design.bas, 0.92, { side: DoubleSide }));
}

function dressGarment({ geo, design, placements, studio, add }) {
  const garment = studio.garments[design.type], part = geo.garments[design.type], bottom = geo.bottoms[design.type === 'maillot' ? 'shorts' : 'trousers'];
  const surface = followBelow(garmentSurface(part), bottom, { from: level(0.99), to: level(0.87) });
  const base = paintBase(Object.assign(document.createElement('canvas'), { width: TEXTURE, height: TEXTURE }), design, part.collarLine);
  const relief = halfSize(garment.material.normalMap.image, TEXTURE / 2);
  add(design.type === 'maillot' ? 'Maillot' : 'Chemise', surface, plain('Tissu', '#ffffff', 0.86, { side: DoubleSide, map: picture(base, SRGBColorSpace), normalMap: picture(relief, NoColorSpace) }));
  add('Col', part.collar, plain('Col', collarTone(design), 0.88, { side: DoubleSide }));
  const logo = plain('Logo', '#ffffff', design.finition === 'broderie' ? 0.45 : 0.55, { transparent: true, map: picture(studio.baker.toCanvas('color'), SRGBColorSpace), normalMap: picture(studio.baker.toCanvas('normal'), NoColorSpace) });
  const collar = { ...part.collar, normal: toGeometry(part.collar).attributes.normal.array };
  placements.forEach((p) => add(`Logo_${p.id}`, regionAt(p.at) === REGION.collar ? decalPatch(collar, collar.index.length, p) : decalPatch(surface, part.simTris.length, p), logo));
  if (part.buttons.length) add('Boutons', buttonRow(part), plain('Boutons', '#f3ead9', 0.3));
}

/**
 * Copie de la géométrie telle que glTF l'attend : normales de longueur 1 (une normale nulle pointe vers le haut),
 * et aucun os cité avec un poids nul.
 * @param {import('three').BufferGeometry} geometry
 */
export function tidyForGltf(geometry) {
  const n = Float32Array.from(geometry.attributes.normal.array);
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]);
    if (l < 1e-6) n.set([0, 1, 0], i); else for (let k = 0; k < 3; k++) n[i + k] /= l;
  }
  const copy = geometry.clone(), { skinIndex, skinWeight } = geometry.attributes;
  copy.setAttribute('normal', new BufferAttribute(n, 3));
  if (skinIndex && skinWeight) {
    const bones = skinIndex.array.map((bone, i) => (skinWeight.array[i] ? bone : 0));
    copy.setAttribute('skinIndex', new BufferAttribute(bones, 4, skinIndex.normalized));
  }
  return copy;
}

// Boutons réunis en une seule pièce, chacun attaché au tissu qui le porte.
function buttonRow(part) {
  const disc = new CylinderGeometry(0.0058, 0.0064, 0.0024, 16).rotateX(Math.PI / 2), count = part.buttons.length / 3, n = disc.attributes.position.count;
  const out = { position: new Float32Array(count * n * 3), normal: new Float32Array(count * n * 3), skinIndex: new Uint8Array(count * n * 4), skinWeight: new Uint8Array(count * n * 4), index: new Uint32Array(count * disc.index.count) };
  for (let b = 0; b < count; b++) {
    const tri = part.buttons.subarray(3 * b, 3 * b + 3), c = [0, 1, 2].map((k) => tri.reduce((s, i) => s + part.position[3 * i + k] / 3, 0));
    for (let i = 0; i < n; i++) {
      const o = (b * n + i);
      for (let k = 0; k < 3; k++) { out.position[3 * o + k] = disc.attributes.position.array[3 * i + k] + c[k] + (k === 2 ? 0.0022 : 0); out.normal[3 * o + k] = disc.attributes.normal.array[3 * i + k]; }
      out.skinIndex.set(part.skinIndex.subarray(4 * tri[0], 4 * tri[0] + 4), 4 * o); out.skinWeight.set(part.skinWeight.subarray(4 * tri[0], 4 * tri[0] + 4), 4 * o);
    }
    for (let i = 0; i < disc.index.count; i++) out.index[b * disc.index.count + i] = disc.index.array[i] + b * n;
  }
  return out;
}

export function bakeClip(name, { duration, fps, at }, mannequin) {
  const frames = Math.round(duration * fps), times = Float32Array.from({ length: frames + 1 }, (_, i) => i / fps), { bones } = mannequin;
  const turns = bones.map(() => new Float32Array((frames + 1) * 4)), hips = new Float32Array((frames + 1) * 3);
  times.forEach((t, f) => {
    mannequin.apply({ pose: at(f === frames ? 0 : t), yaw: 0, walk: 0 });
    bones.forEach((bone, b) => bone.quaternion.toArray(turns[b], f * 4));
    bones[0].position.toArray(hips, f * 3);
  });
  return new AnimationClip(name, duration, [new VectorKeyframeTrack(`${bones[0].name}.position`, times, hips), ...bones.map((bone, b) => new QuaternionKeyframeTrack(`${bone.name}.quaternion`, times, turns[b]))]);
}

export async function exportModel({ studio, look, onProgress }) {
  const { geo, clips } = studio, design = resolveDesign(look.design), kind = design.type === 'maillot' ? 'shorts' : 'trousers', skin = SKINS[look.skin].hex;
  onProgress(0.15); await breathe();
  const mannequin = createMannequin(geo), root = mannequin.root;
  Object.values(mannequin.meshes).forEach((m) => root.remove(m));
  root.name = NAME; root.position.copy(new Vector3());
  mannequin.setSkin(skin); mannequin.face.setHair(look.hair);
  mannequin.bones.forEach((b) => b.children.filter((c) => c.isMesh).forEach((c) => { c.material = plain('Peau', skin, 0.5); }));
  const add = (name, part, material) => {
    const mesh = new SkinnedMesh(toGeometry(part), material);
    mesh.name = name; mesh.bind(mannequin.skeleton, mesh.matrixWorld.identity());
    root.add(mesh);
  };
  dressBody(geo, kind, design, skin, add);
  dressGarment({ geo, design, placements: resolvePlacements(look.design, look.placements), studio, add });
  onProgress(0.5); await breathe();
  const animations = Object.entries(cycles(clips)).map(([name, cycle]) => bakeClip(name, cycle, mannequin));
  onProgress(0.75); await breathe();
  const scene = new Group().add(root);
  scene.traverse((o) => { if (o.isMesh && o.geometry.attributes.normal) o.geometry = tidyForGltf(o.geometry); });
  const buffer = await new GLTFExporter().parseAsync(scene, { binary: true, animations });
  return { blob: new Blob([buffer], { type: 'model/gltf-binary' }), ext: 'glb' };
}
