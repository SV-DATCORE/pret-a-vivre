// Outils de couture géants (src/assets/accessoires.glb, façonnés et cuits dans Blender par tools/outils).
import { BufferAttribute, Color, Group, Mesh } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { line } from '../core/reprise.js';

const SHARP = 8, KEPT = ['position', 'normal', 'uv', 'color'];
const AS_NUMBERS = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }; // un relief se lit comme GLTFLoader le fait : ce sont des nombres, pas des couleurs
let library = {};

/** Une matière de l'atelier, à personnaliser librement : bois, laiton, acier, fil, velours, émail… */
export function look(name, patch = {}) {
  if (!library[name]) throw new Error(`Matière introuvable : ${name}`);
  const material = library[name].clone();
  material.setValues(patch);
  return material;
}

// Nombres à virgule et repère de la scène : les pièces d'un même outil se réunissent sans surprise.
function plain({ geometry, matrixWorld }) {
  const g = geometry.clone();
  for (const name of Object.keys(g.attributes)) {
    const a = g.attributes[name];
    if (!KEPT.includes(name)) { g.deleteAttribute(name); continue; }
    if (a.isInterleavedBufferAttribute || a.normalized) {
      const out = new Float32Array(a.count * a.itemSize);
      for (let i = 0; i < out.length; i++) out[i] = a.getComponent(Math.floor(i / a.itemSize), i % a.itemSize);
      g.setAttribute(name, new BufferAttribute(out, a.itemSize));
    }
  }
  return g.applyMatrix4(matrixWorld);
}

export function gather(scene) {
  scene.updateMatrixWorld(true);
  const parts = {}, materials = {};
  for (const node of scene.children) {
    const meshes = [];
    node.traverse((o) => { if (o.isMesh) meshes.push(o); });
    if (!meshes.length) continue;
    const pieces = meshes.map(plain);
    parts[node.name] = { geometry: pieces.length > 1 ? mergeGeometries(pieces, true) : pieces[0], looks: meshes.map((m) => m.material.name) };
    for (const { material } of meshes) {
      if (material.userData.rugosite) material.roughness = material.userData.rugosite;
      for (const map of [material.map, material.normalMap, material.roughnessMap]) if (map) map.anisotropy = SHARP;
      materials[material.name] = material;
    }
  }
  return { parts, materials };
}

/** Donne leurs vrais reliefs aux outils, qui en portaient un plat : chaque image remplace la sienne dans toutes les matières. @param {Record<string, { url: string, size: number }>} files fichier de chaque image, par nom */
async function engrave(materials, files) {
  const maps = new Set(Object.values(materials).map((m) => m.normalMap).filter((map) => map && files[map.name]));
  await Promise.all([...new Set([...maps].map((map) => map.name))].map(async (name) => {
    const image = await createImageBitmap(new Blob([await line.bring(files[name])]), AS_NUMBERS);
    // La carte graphique avait réservé un seul pixel : la place est rendue avant d'en prendre une plus grande.
    maps.forEach((map) => { if (map.name === name) { map.dispose(); map.image = image; map.needsUpdate = true; } });
  }));
}

/** @param {ArrayBuffer} file contenu d'accessoires.glb, sans ses gros reliefs (scripts/plier.mjs) */
export async function loadProps(file) {
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(file, '');
  const { parts, materials } = gather(scene);
  library = materials;
  // Un outil peut réunir plusieurs matières : elles restent partagées tant qu'on n'en donne pas une autre.
  const make = (name, material) => {
    if (!parts[name]) throw new Error(`Accessoire introuvable : ${name}`);
    const { geometry, looks } = parts[name], own = looks.map((l) => materials[l]);
    const mesh = new Mesh(geometry, material ?? (own.length > 1 ? own : own[0]));
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };
  const group = (...names) => new Group().add(...names.map((n) => (typeof n === 'string' ? make(n) : n)));
  return {
    parts, make, group, /** @param {Record<string, { url: string, size: number }>} files */ engrave: (files) => engrave(materials, files),
    spool(hex, scale = 1) {
      const thread = make('bobine_fil', look('fil', { color: hex })), g = group('bobine_bois', thread);
      g.scale.setScalar(scale);
      return Object.assign(g, { thread, setColor: (c) => thread.material.color.copy(new Color(c)) });
    },
  };
}
