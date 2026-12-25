// Outils de couture géants (src/assets/accessoires.glb, façonnés et cuits dans Blender par tools/outils).
// Ils arrivent en deux fichiers (scripts/glb.mjs) : ceux de l'ouverture, puis ceux du décor.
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

const mapsOf = (materials) => Object.values(materials).flatMap((m) => [m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.aoMap].filter(Boolean));

/** Les images dont un groupe a besoin, une fois chacune. @param {import('three').Object3D} root @returns {import('three').Texture[]} */
export function mapsUnder(root) {
  const materials = new Set();
  root.traverse(({ material }) => { [material ?? []].flat().forEach((m) => materials.add(m)); });
  return [...new Set(mapsOf([...materials]))];
}

/** @param {ArrayBuffer} first les outils de l'ouverture, sans leurs gros reliefs */
export async function loadProps(first) {
  let parts = {};
  library = {};
  /** Ajoute les outils d'un fichier. Ses matières déjà connues restent les mêmes ; les nouvelles prennent les images déjà arrivées. @param {ArrayBuffer} file */
  async function add(file) {
    const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(file, ''), late = gather(scene);
    const images = new Map(mapsOf(library).map((map) => [map.name, map.source]));
    mapsOf(late.materials).forEach((map) => { if (images.has(map.name)) map.source = images.get(map.name); });
    parts = { ...parts, ...late.parts }; library = { ...late.materials, ...library };
  }
  await add(first);
  // Un outil peut réunir plusieurs matières : elles restent partagées tant qu'on n'en donne pas une autre.
  const make = (name, material) => {
    if (!parts[name]) throw new Error(`Accessoire introuvable : ${name}`);
    const { geometry, looks } = parts[name], own = looks.map((l) => library[l]);
    const mesh = new Mesh(geometry, material ?? (own.length > 1 ? own : own[0]));
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };
  const group = (...names) => new Group().add(...names.map((n) => (typeof n === 'string' ? make(n) : n)));
  return {
    add, make, group, get parts() { return parts; }, /** @param {Record<string, { url: string, size: number }>} files */ engrave: (files) => engrave(library, files),
    spool(hex, scale = 1) {
      const thread = make('bobine_fil', look('fil', { color: hex })), g = group('bobine_bois', thread);
      g.scale.setScalar(scale);
      return Object.assign(g, { thread, setColor: (c) => thread.material.color.copy(new Color(c)) });
    },
  };
}
