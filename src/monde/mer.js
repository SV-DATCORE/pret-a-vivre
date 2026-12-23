// Premier tableau : une robe dont la traîne est un océan de soie, et l'aiguille qui y est plantée.
import { Color, DirectionalLight, FogExp2, HemisphereLight, MeshPhysicalMaterial, Scene } from 'three';
import { createNeedle, createThread, EYE } from './aiguille.js';
import { createDome } from './ciel.js';
import { createFigure } from './figure.js';
import { createWord } from './lettres.js';
import { createLight } from './lumiere.js';
import { shared } from './soie.js';
import { smooth, span } from './voyage.js';

export const PEARL = '#e3e2e7';
const RED = { sky: '#7d0716', horizon: '#c41b2d', silk: '#a50a1b' };
const NEEDLE = { x: 3.4, z: -17 };

// Caméra : `at` position, `aim` point visé, `fov` en paysage, `tall` en portrait.
export const SEA_KEYS = [
  { t: 0, at: [0, 0.95, 9.4], aim: [0, 1.22, 0], fov: 28, tall: 40, rest: 1 },
  { t: 0.42, at: [2.3, 1.75, 3.3], aim: [-0.1, 1.42, -0.2], fov: 30, tall: 42 },
  { t: 0.7, at: [3.5, 2.1, -2.2], aim: [2.2, 1.9, -12], fov: 38, tall: 54 },
  { t: 1, at: [1.0, 1.55, -8.6], aim: [NEEDLE.x - 0.15, 2.75, NEEDLE.z], fov: 42, tall: 58, rest: 1 },
  { t: 1.32, at: [NEEDLE.x - 0.25, EYE.y - 0.1, NEEDLE.z + 3.2], aim: [NEEDLE.x, EYE.y, NEEDLE.z - 2], fov: 40, tall: 54 },
  { t: 1.5, at: [NEEDLE.x, EYE.y, NEEDLE.z + 0.12], aim: [NEEDLE.x, EYE.y, NEEDLE.z - 6], fov: 38, tall: 50 },
];

export function createSea({ renderer, small, name }) {
  const scene = new Scene(), dome = createDome(RED.horizon, RED.sky);
  scene.environment = createLight(renderer, { sky: '#ffb3ad', ground: '#6d0712' });
  scene.environmentIntensity = 0.5;
  scene.fog = new FogExp2(RED.horizon, 0.034);
  const key = new DirectionalLight('#fff0e6', 2.1), rim = new DirectionalLight('#ffb0a8', 1.3), sky = new HemisphereLight('#ffb4ae', '#4d040d', 0.22);
  key.castShadow = true; key.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03; key.shadow.radius = 4;
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 0.5, far: 24 });

  const bodice = 0.12, hem = 0.4;
  const queen = createFigure({
    columns: small ? 420 : 840, rows: small ? 250 : 460, hat: true,
    skin: { color: '#efd6cf', roughness: 0.42, clearcoat: 0.35 },
    trim: new MeshPhysicalMaterial({ color: '#8d0a19', roughness: 0.75, sheen: 1, sheenColor: '#d8483f', side: 2 }),
    silk: { sea: [NEEDLE.x, NEEDLE.z], bodice, hem, train: 3.9, color: RED.silk, sheenColor: '#6b0d14', roughness: 0.38, cut: [1.035, 0, 0.1, 1], skirt: [[0.4, 1.0, 0.6, 0], [1.9, 0, 19, 0.12]] },
  });
  const needle = createNeedle({ light: PEARL, shine: createLight(renderer, { sky: '#ffffff', ground: '#c2374a', power: 1 }) });
  needle.root.position.set(NEEDLE.x, 0, NEEDLE.z); needle.root.rotation.z = -0.05;
  const thread = createThread([
    [-0.2, 0.98, -0.2], [0.4, 0.86, -0.75], [1.7, 1.5, -2.6], [2.9, 1.15, -5.4], [3.9, 1.5, -8.6], [5.6, 2.3, -11.6], [4.6, 3.3, -14.7], [NEEDLE.x + 0.12, EYE.y - 0.5, NEEDLE.z], [NEEDLE.x - 0.5, 2.45, NEEDLE.z - 1.6], [NEEDLE.x - 2.3, 1.7, NEEDLE.z - 1.7], [NEEDLE.x - 3.6, -0.6, NEEDLE.z - 0.6],
  ], { radius: 0.024 });
  const wide = createWord([name.toUpperCase()], { height: 2.12, color: '#ffe5df' }), stacked = createWord(name.toUpperCase().replace(/-(?=[^-]*$)/, '-\n').split('\n'), { height: 1.59, color: '#ffe5df' });
  wide.mesh.position.set(0, 0.98, -3.6); stacked.mesh.position.set(-0.16, 0.86, -3.4);
  scene.add(dome.mesh, key, key.target, rim, rim.target, sky, queen.root, needle.root, thread.mesh, wide.mesh, stacked.mesh);

  let written = 0;
  return {
    scene, queen, needle, thread, key,
    /** @param {{ t: number, dt: number, camera: object, portrait: boolean, awake: boolean, calm: boolean }} now */
    update({ t, dt, camera, portrait, awake, calm }) {
      written = awake ? Math.min(1, calm ? 1 : written + dt / 2.6) : written;
      const word = portrait ? stacked : wide, other = portrait ? wide : stacked, gone = 1 - span(t, 0.16, 0.42);
      other.fade = 0; word.fade = gone; if (gone > 0) word.show = smooth(written);
      thread.reach = 0.06 + 0.94 * span(t, 0.05, 1.0);
      thread.mesh.visible = t > 0.03;
      needle.glow.material.opacity = 0.34 + 0.4 * span(t, 0.7, 1.4);
      needle.root.visible = t > 0.4;
      dome.mesh.position.copy(camera.position);
      // La lumière et ses ombres suivent la caméra le long de la traîne.
      const x = t < 0.6 ? 0 : camera.position.x + (NEEDLE.x - camera.position.x) * 0.5, z = t < 0.6 ? 0 : camera.position.z - 4;
      key.target.position.set(x, 0.6, z); key.position.set(x - 5, 7.1, z + 3.2); rim.target.position.set(x, 0.6, z); rim.position.set(x + 4, 3, z - 6);
      queen.root.rotation.y = 0.10 * Math.sin(shared.uTime.value * 0.23);
    },
  };
}
