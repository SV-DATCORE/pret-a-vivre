// Portant : les passages de la collection, suspendus à des cintres, prêtes à être essayées.
import { CanvasTexture, CylinderGeometry, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshPhysicalMaterial, Quaternion, SRGBColorSpace, Vector3 } from 'three';
import { BONES, BONE_INDEX as B } from '../body/skeleton.js';
import { applyWeave } from '../garment/tailoring.js';
import { collarTone, paintBase, weaveTexture } from '../garment/fabric.js';
import { createCollarMaterial, createMaterial, createUniforms, place } from '../garment/garment.js';
import { resolveDesign, resolvePlacements } from '../garment/design.js';
import { layoutOf, MODELS } from '../garment/models.js';
import { createLogoBaker, createThreads } from '../logo/threads.js';
import { prepareLogo } from '../logo/pipeline.js';
import { damp } from '../core/tween.js';
import { hexOf } from '../config.js';
import { createStraps } from './lanieres.js';
import { look } from './props.js';

export const RACK = { x: 6.6, z: -0.3, gap: 0.64, lift: 0.16 };
const BAR = 1.475 + 0.18 + RACK.lift, TEXTURE = 1024;
// Les pièces arrivent déjà tombées de Blender : en huit pas, le tissu est à un millimètre de son repos.
const SETTLE = 8;
/** Deux passages de même coupe partagent le même vêtement figé. */
export const cutOf = ({ type, coupe }) => `${type}-${coupe}`;
// Une robe bustier pend plus bas que son cintre, au bout de ses lanières.
const HANGER = 0.178, DROP = 0.085, onHanger = (x) => BAR - HANGER + 0.026 - 0.21 * x;

// Le col suit le squelette : on fige ses points là où ils sont.
function frozen(skinned) {
  const geometry = skinned.geometry.clone(), v = new Vector3(), pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) { skinned.getVertexPosition(i, v).applyMatrix4(skinned.matrixWorld); pos.setXYZ(i, v.x, v.y, v.z); }
  geometry.computeVertexNormals();
  return geometry;
}
// Fige un vêtement simulé dans la coupe du dessin, bras le long du corps, pour l'accrocher au portant.
/** @param {{ type: string, coupe: string }} design @param {() => Promise<void>} [rest] laisse passer une image pendant que le tissu tombe */
export async function snapshot(garment, mannequin, design, rest = async () => {}) {
  const q = BONES.map(() => new Quaternion()), Z = new Vector3(0, 0, 1);
  q[B.armL].setFromAxisAngle(Z, -0.42); q[B.armR].setFromAxisAngle(Z, 0.42);
  const saved = mannequin.root.position.clone();
  mannequin.root.position.set(0, 0, 0);
  mannequin.apply({ pose: { q, shift: new Vector3() }, yaw: 0, walk: 0 });
  garment.setDesign(resolveDesign({ ...design, port: 'libre' }));
  garment.reset();
  for (let i = 0; i < SETTLE; i++) { garment.step(1 / 60); await rest(); }
  const body = garment.mesh.geometry.clone(), collar = garment.collar && frozen(garment.collar);
  const buttons = Array.from({ length: garment.buttons.count }, (_, i) => { const m = new Matrix4(); garment.buttons.getMatrixAt(i, m); return m; });
  mannequin.root.position.copy(saved);
  return { type: garment.type, collarLine: garment.geo.collarLine, body, collar, buttons, buttonGeometry: garment.buttons.geometry, buttonMaterial: garment.buttons.material, normalMap: garment.material.normalMap };
}

// Vêtement figé portant un dessin donné. Sert au portant et aux vignettes.
export function createDisplay(shot, renderer) {
  const uniforms = createUniforms(shot.type), layout = layoutOf(shot.type), material = createMaterial(uniforms, layout), canvas = Object.assign(document.createElement('canvas'), { width: TEXTURE, height: TEXTURE });
  material.normalMap = shot.normalMap;
  material.map = Object.assign(new CanvasTexture(canvas), { colorSpace: SRGBColorSpace, anisotropy: 8 });
  const collarMaterial = createCollarMaterial(shot.type, uniforms);
  const body = new Mesh(shot.body, material), cut = shot.collar ? [body, new Mesh(shot.collar, collarMaterial)] : [body], root = new Group();
  root.add(...cut);
  if (shot.buttons.length) {
    const buttons = new InstancedMesh(shot.buttonGeometry, shot.buttonMaterial, shot.buttons.length);
    shot.buttons.forEach((m, i) => buttons.setMatrixAt(i, m));
    root.add(buttons);
  }
  cut.forEach((m) => { m.castShadow = m.receiveShadow = true; });
  let baker = null;
  return {
    root, body,
    async wear(design, logo, sheet) {
      const resolved = resolveDesign(design);
      applyWeave({ material, collarMaterial, uniforms, detailFor: weaveTexture }, resolved);
      paintBase(sheet, resolved, shot.collarLine);
      canvas.getContext('2d').drawImage(sheet, 0, 0, TEXTURE, TEXTURE);
      material.map.needsUpdate = true;
      collarMaterial.color.set(collarTone(resolved));
      const ready = await prepareLogo(logo);
      baker ??= createLogoBaker(renderer, 512);
      if (design.finition === 'broderie') { const t = createThreads(ready.program); baker.embroidery(t, ready.texture); t.geometry.dispose(); t.material.dispose(); t.dispose(); } else baker.print(ready.texture);
      uniforms.uLogo.value = baker.color; uniforms.uLogoNormal.value = baker.normal; uniforms.uLogoRough.value = design.finition === 'broderie' ? 0.42 : 0.5;
      place(uniforms, resolvePlacements(design), -1, layout);
    },
  };
}

export function createRack(props, renderer, shots, examples, sheet) {
  const root = new Group(), width = RACK.gap * examples.length + 0.25;
  root.position.set(RACK.x, 0, RACK.z);
  const bar = new Mesh(new CylinderGeometry(0.016, 0.016, width + 0.24, 24).rotateZ(Math.PI / 2), look('laiton', { vertexColors: false }));
  bar.position.y = BAR; bar.castShadow = true;
  const posts = [-1, 1].map((s) => { const n = props.make('aiguille'); n.scale.setScalar(2.15); n.position.set((s * width) / 2, -0.2, 0); return n; });
  const feet = [-1, 1].map((s) => { const f = props.spool(s < 0 ? '#04603f' : '#e3e2e7', 0.3); f.position.x = (s * width) / 2; return f; });
  root.add(bar, ...posts, ...feet);

  const items = examples.map((example, i) => {
    const strapless = Boolean(MODELS[example.design.type].top), sink = -BAR + RACK.lift - (strapless ? DROP : 0);
    const pivot = new Group(), display = createDisplay(shots[cutOf(example.design)], renderer), hanger = props.group('cintre_bois', 'cintre_crochet');
    pivot.position.set((i - (examples.length - 1) / 2) * RACK.gap, BAR, 0);
    hanger.position.set(0, -HANGER, 0); hanger.scale.set(0.86, 1, 1);
    display.root.position.set(0, sink, strapless ? 0 : 0.012);
    if (strapless) {
      const ribbon = new MeshPhysicalMaterial({ color: hexOf(example.design.second), roughness: 0.42, sheen: 0.6, side: DoubleSide });
      display.root.add(new Mesh(createStraps(display.body.geometry.attributes.position, (x) => onHanger(x) - BAR - sink), ribbon));
    }
    pivot.add(hanger, display.root);
    pivot.visible = false;
    display.body.userData.example = example.id;
    root.add(pivot);
    return { example, pivot, display, swing: 0, speed: 0, turn: 0 };
  });
  let hovered = null, ready = null;
  return {
    root, items, hit: items.map((i) => i.display.body),
    // Habille les tenues une à une, pour ne jamais figer l'écran.
    prepare(onStep) {
      ready ??= (async () => { for (const item of items) { await item.display.wear(item.example.design, item.example.logo, sheet); item.pivot.visible = true; item.speed = 1.1; onStep?.(); await new Promise((r) => setTimeout(r, 30)); } })().catch((e) => { ready = null; throw e; });
      return ready;
    },
    hover(id) { if (id === hovered) return; hovered = id; items.filter((i) => i.example.id === id).forEach((i) => { i.speed += 0.9; }); },
    update(dt) {
      items.forEach((item) => {
        item.speed += (-item.swing * 24 - item.speed * 1.5) * dt; item.swing += item.speed * dt;
        item.turn = damp(item.turn, item.example.id === hovered ? 1 : 0, 6, dt);
        item.pivot.rotation.set(0, -0.3 + item.turn * 0.3 + item.swing * 0.5, item.swing * 0.1); item.pivot.position.z = item.turn * 0.22;
      });
    },
  };
}
