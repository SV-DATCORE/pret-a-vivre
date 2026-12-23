// Vue de contrôle (développement) : mannequin et vêtement seuls.
import { ACESFilmicToneMapping, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { loadGeometry } from './core/geometry.js';
import { createMannequin } from './body/mannequin.js';
import { createDirector } from './body/motion.js';
import { setWeaves } from './garment/fabric.js';
import { createGarment } from './garment/garment.js';
import { bottomsOf } from './garment/models.js';
import { parseClips, sampleClip } from './body/clips.js';
import { createForge } from './forge/client.js';
import url from './assets/geometrie.bin?url';

const q = new URLSearchParams(location.search);
const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight); renderer.shadowMap.enabled = true; renderer.toneMapping = ACESFilmicToneMapping;
document.body.style.margin = 0; document.body.append(renderer.domElement);
const scene = new Scene();
scene.environment = new PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.5;
const key = new DirectionalLight('#fff', 2.6); key.position.set(2, 4, 3); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2 });
scene.add(key, new HemisphereLight('#fff', '#889', 0.4));
const floor = new Mesh(new PlaneGeometry(20, 20).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: '#8fa0c8' })); floor.receiveShadow = true; scene.add(floor);
const geo = await loadGeometry(url); setWeaves(geo.weaves);
const man = createMannequin(geo); scene.add(man.root);
const type = q.get('type') ?? 'maillot';
// `forge` : le vêtement est fabriqué ici, dans un Worker, au lieu de venir du fichier.
const forge = createForge(), piece = q.has('forge') ? await forge.garment(type, await loadGeometry('/tools/couture/couture.bin')) : geo.garments[type];
window.forge = forge; window.geo = geo;
const garment = createGarment(type, piece, man); scene.add(garment.group);
man.setBottoms(bottomsOf({ type }), { type });
garment.setDesign(type === 'maillot' ? { type, corps: '#e8412c', second: '#fff4e0', manches: '#e8412c', motif: 'rayures', numero: '10', nom: 'DATCORE', encre: '#101a33' } : { type, corps: '#f6f3ec', second: '#9db4e0', manches: '#f6f3ec', motif: 'uni' });
const camera = new PerspectiveCamera(28, innerWidth / innerHeight, 0.05, 50);
const director = createDirector(parseClips(await (await fetch(new URL('./assets/mouvements.bin', import.meta.url))).arrayBuffer())); const mode = q.get('mode') ?? 'idle'; director.setMode(mode);
const a = (Number(q.get('a') ?? 20) * Math.PI) / 180, d = Number(q.get('d') ?? 4.3), h = Number(q.get('h') ?? 0.95);
const aim = () => { const r = man.root.position; camera.position.set(r.x + Math.sin(a) * d, h + Number(q.get('e') ?? 0.25), r.z + Math.cos(a) * d); camera.lookAt(r.x, h, r.z); };
if (q.has('sheet')) {
  // Planche-contact : sheet=clip,début,pas,nombre
  const [name, start, step, count] = q.get('sheet').split(',');
  const clips = parseClips(await (await fetch(q.get('src') ?? '/tools/mocap/brut.bin')).arrayBuffer()), clip = clips[name];
  const cols = Number(q.get('cols') ?? 8), rows = Math.ceil(count / cols), w = innerWidth / cols, hh = innerHeight / rows;
  camera.aspect = w / hh; camera.updateProjectionMatrix(); renderer.setScissorTest(true);
  garment.group.visible = !q.has('nu'); if (garment.collar) garment.collar.visible = !q.has('nu');
  for (let i = 0; i < count; i++) {
    const t = Number(start) + i * Number(step);
    for (let k = q.has('nu') ? 0 : 24; k >= 0; k--) { const s = sampleClip(clip, t - k / 60); man.apply({ pose: s, yaw: 0, walk: 0 }); if (k === 24) garment.reset(); else garment.step(1 / 60); }
    aim();
    const x = (i % cols) * w, y = innerHeight - (Math.floor(i / cols) + 1) * hh;
    renderer.setViewport(x, y, w, hh); renderer.setScissor(x, y, w, hh); renderer.render(scene, camera);
  }
} else {
  if (q.has('rest')) { man.root.updateMatrixWorld(true); garment.reset(); }
  const steps = Number(q.get('t') ?? 2) * 60, t0 = performance.now();
  if (!q.has('rest')) for (let i = 0; i < steps; i++) { const f = director.update(1 / 60, man.root.position); man.apply(f); if (i === 0) garment.reset(); else garment.step(1 / 60); }
  document.title = `ms/pas ${((performance.now() - t0) / steps).toFixed(2)}`;
  aim();
  renderer.render(scene, camera);
}
window.ready = true;
