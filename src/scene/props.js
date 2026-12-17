// Accessoires de couture géants (src/assets/accessoires.glb, modélisés avec sculta).
import { Color, Group, Mesh, MeshPhysicalMaterial } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import url from '../assets/accessoires.glb?url';

const LOOK = {
  bois: { color: '#d8a56b', roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.45 }, hetre: { color: '#e3b983', roughness: 0.5, clearcoat: 0.3 }, hetre_fonce: { color: '#c08a52', roughness: 0.46, clearcoat: 0.35 },
  acier: { color: '#dfe4ec', metalness: 1, roughness: 0.17 }, argent: { color: '#cfd6e2', metalness: 1, roughness: 0.24 }, laiton: { color: '#e2b04c', metalness: 1, roughness: 0.26 },
  bouton: { color: '#f7bd16', roughness: 0.24, clearcoat: 0.8, clearcoatRoughness: 0.2 }, fil: { color: '#e2382d', roughness: 0.5, sheen: 0.7, sheenRoughness: 0.35 },
  tete: { color: '#e2382d', roughness: 0.14, clearcoat: 1 }, boitier: { color: '#f6f3ec', roughness: 0.3, clearcoat: 0.5 }, gomme: { color: '#16233f', roughness: 0.6 },
};
export const look = (name, patch = {}) => new MeshPhysicalMaterial({ ...LOOK[name], ...patch });

export async function loadProps() {
  const { scene } = await new GLTFLoader().loadAsync(url);
  scene.updateMatrixWorld(true);
  const parts = {};
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const name = [o.name, o.parent?.name].find((n) => n && !/^mesh/i.test(n)).replace(/(_mesh|\.\d+)$/, '');
    parts[name] = { geometry: o.geometry.clone().applyMatrix4(o.matrixWorld), look: o.material.name };
  });
  const make = (name, material) => {
    if (!parts[name]) throw new Error(`Accessoire introuvable : ${name}`);
    const mesh = new Mesh(parts[name].geometry, material ?? look(parts[name].look in LOOK ? parts[name].look : 'bois'));
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };
  const group = (...names) => new Group().add(...names.map((n) => (typeof n === 'string' ? make(n) : n)));
  return {
    parts, make, group,
    spool(hex, scale = 1) {
      const thread = make('bobine_fil', look('fil', { color: hex })), g = group('bobine_bois', thread);
      g.scale.setScalar(scale);
      return Object.assign(g, { thread, setColor: (c) => thread.material.color.copy(new Color(c)) });
    },
  };
}
