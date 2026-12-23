// Le moteur du rendu réaliste : envoie la scène à la carte graphique, lance les rayons par petits carrés et en garde la moyenne.
import { Color, DataTexture, DataUtils, FloatType, HalfFloatType, LinearFilter, Matrix4, Mesh, NearestFilter, OrthographicCamera, PlaneGeometry, RGBAFormat, Scene, ShaderMaterial, Vector2, Vector4, WebGLRenderTarget } from 'three';
import { MeshBVHUniformStruct, SAH } from 'three-mesh-bvh';
import { GenerateMeshBVHWorker } from 'three-mesh-bvh/worker';
import { bind } from './album.js';
import { CELLS, chart } from './ciel.js';
import { asGeometry, nodes, spread, WIDTH } from './geometrie.js';
import { TEXELS } from './matieres.js';
import { nextLoad } from './niveaux.js';
import { BLEND, LAMPS, RAYS, SHOW, VERTEX } from './nuanceur.js';

const LEAF_SIZE = 4, NODE_BYTES = 32;

const table = (data, width, height) => Object.assign(new DataTexture(data, width, height, RGBAFormat, FloatType), { needsUpdate: true });
const values = (names) => Object.fromEntries(names.map((n) => [n, { value: null }]));

const uniformsOfRays = () => ({
  ...values(['uCoins', 'uNotes', 'uArbre', 'uMatieres', 'uCiel', 'uTirage', 'uMur', 'uSol', 'uFin', 'uCommun']),
  uVersMonde: { value: new Matrix4() }, uVersVue: { value: new Matrix4() }, uLampes: { value: Array.from({ length: 3 * LAMPS }, () => new Vector4()) },
  uFond: { value: new Color() }, uPierre: { value: new Color() }, uTaille: { value: new Vector2() }, uTour: { value: 0 }, uForceCiel: { value: 1 },
  uOuverture: { value: 0 }, uNet: { value: 3 }, uSolY: { value: -0.006 }, uPoli: { value: 0.2 }, uNombre: { value: 0 }, uRebonds: { value: 4 }, uPas: { value: 0 }, uSens: { value: 3 },
});

// Feuille plein écran, prête à recevoir l'un des trois programmes.
function createPress(renderer) {
  const sheet = new Mesh(new PlaneGeometry(2, 2)), scene = new Scene().add(sheet), camera = new OrthographicCamera();
  sheet.frustumCulled = false;
  const at = (material, target, run) => {
    const before = renderer.getRenderTarget(), clear = renderer.autoClear;
    sheet.material = material; renderer.autoClear = false; renderer.setRenderTarget(target);
    try { return run(scene, camera); } finally { renderer.setRenderTarget(before); renderer.autoClear = clear; }
  };
  return { print: (material, target) => at(material, target, (s, c) => renderer.render(s, c)), ready: (material, target) => at(material, target, (s, c) => renderer.compileAsync(s, c)), dispose: () => sheet.geometry.dispose() };
}

/** @param {{ renderer: import('three').WebGLRenderer, level: { bounces: number, fine: number, common: number, tiles: number } }} options */
export function createTracer({ renderer, level }) {
  const gl = renderer.getContext(), smooth = renderer.extensions.has('EXT_color_buffer_float') && renderer.extensions.has('OES_texture_float_linear');
  // Deux images par cible : la couleur, et le repère qui guide le filtre.
  const make = (type, filter) => { const t = new WebGLRenderTarget(1, 1, { count: 2, type, format: RGBAFormat, minFilter: filter, magFilter: filter, depthBuffer: false, generateMipmaps: false }); t.textures[1].type = HalfFloatType; return t; };
  const pass = make(HalfFloatType, NearestFilter), press = createPress(renderer), worker = new GenerateMeshBVHWorker(), plain = { vertexShader: VERTEX, depthTest: false, depthWrite: false };
  const rays = new ShaderMaterial({ ...plain, fragmentShader: RAYS, uniforms: uniformsOfRays(), toneMapped: false }), blend = new ShaderMaterial({ ...plain, fragmentShader: BLEND, uniforms: { ...values(['uAvant', 'uPasse', 'uAvantRepere', 'uPasseRepere']), uPart: { value: 1 } }, toneMapped: false });
  const show = new ShaderMaterial({ ...plain, fragmentShader: SHOW, uniforms: { ...values(['uImage', 'uRepere']), uPixel: { value: new Vector2() }, uGrain: { value: 0 }, uVoile: { value: 1 } }, transparent: true }), u = rays.uniforms;
  let kept = [make(smooth ? FloatType : HalfFloatType, LinearFilter), make(smooth ? FloatType : HalfFloatType, LinearFilter)], owned = [], light = null, samples = 0, tile = 0, load = 4, receipt = null, sent = 0;
  rays.name = 'rayons'; pass.scissorTest = true;
  const reset = () => { samples = 0; tile = 0; };

  function place({ corners, notes }, tree, ledger) {
    owned.forEach((o) => o.dispose()); owned = [];
    const own = (t) => { owned.push(t); return t; }, book = (pages, size) => own(bind(renderer, pages, size)).texture;
    u.uCoins.value = own(table(corners.data, WIDTH, corners.height)); u.uNotes.value = own(table(notes.data, WIDTH, notes.height)); u.uArbre.value = own(table(tree.data, WIDTH, tree.height));
    u.uMatieres.value = own(table(ledger.table(), TEXELS, ledger.count + 1));
    u.uFin.value = book(ledger.pages.fine, level.fine); u.uCommun.value = book(ledger.pages.common, level.common);
  }
  // Le panorama ne change jamais : sa carte de tirage se calcule une fois.
  function sky(panorama) {
    if (light?.panorama === panorama) return;
    const { data, width, height } = panorama.image, half = data instanceof Uint16Array;
    light?.map.dispose();
    light = { panorama, map: table(chart({ width, height, pixel: half ? (i) => DataUtils.fromHalfFloat(data[i]) : (i) => data[i] }), ...CELLS) };
    u.uCiel.value = panorama; u.uTirage.value = light.map;
  }
  function oneTile() {
    const side = level.tiles, { width: w, height: h } = pass, x = tile % side, y = Math.floor(tile / side), left = Math.floor((x * w) / side), low = Math.floor((y * h) / side);
    pass.scissor.set(left, low, Math.floor(((x + 1) * w) / side) - left, Math.floor(((y + 1) * h) / side) - low);
    u.uPas.value = samples + 1; press.print(rays, pass); tile += 1;
    if (tile < side * side) return;
    const [before, fresh, b] = [kept[0].textures, pass.textures, blend.uniforms];
    b.uAvant.value = before[0]; b.uAvantRepere.value = before[1]; b.uPasse.value = fresh[0]; b.uPasseRepere.value = fresh[1]; b.uPart.value = 1 / (samples + 1);
    press.print(blend, kept[1]); kept = [kept[1], kept[0]]; samples += 1; tile = 0;
  }

  // L'assistant ne bâtit qu'un arbre à la fois : les scènes attendent leur tour, et une scène périmée s'arrête là.
  let queue = Promise.resolve();
  async function mount({ mesh, ledger }, { panorama, wall, floor, fresh = () => true }) {
    if (!fresh()) return;
    const geometry = asGeometry(mesh), bvh = await worker.generate(geometry, { strategy: SAH, targetLeafSize: LEAF_SIZE });
    if (!fresh()) { geometry.dispose(); return; }
    const packed = new MeshBVHUniformStruct();
    packed.updateFrom(bvh);
    place(spread(geometry.attributes.position.array, mesh.about, geometry.index.array), nodes(packed.bvhBounds.image.data, packed.bvhContents.image.data, bvh._roots[0].byteLength / NODE_BYTES), ledger);
    packed.dispose(); geometry.dispose(); sky(panorama); u.uMur.value = wall; u.uSol.value = floor; reset();
  }

  return {
    get samples() { return samples; },
    /** Prépare une scène : l'arbre se construit hors de la page, qui reste fluide. `fresh` : la scène est-elle encore voulue ? */
    load(scene, light) { const job = queue.then(() => mount(scene, light)); queue = job.catch(() => {}); return job; },
    /** Rend la mémoire de la scène et des images ; les programmes restent prêts pour la prochaine fois. */
    release() { receipt = null; owned.forEach((o) => o.dispose()); owned = []; [pass, ...kept].forEach((t) => { t.dispose(); t.setSize(1, 1); }); reset(); },
    ready: () => Promise.all([press.ready(rays, pass), press.ready(blend, kept[0]), press.ready(show, null)]),
    resize(width, height) {
      const [w, h] = [Math.max(1, Math.round(width)), Math.max(1, Math.round(height))];
      if (pass.width === w && pass.height === h) return;
      [pass, ...kept].forEach((t) => t.setSize(w, h)); u.uTaille.value.set(w, h); show.uniforms.uPixel.value.set(1 / w, 1 / h); reset();
    },
    /** @param {{ blur: number, focus: number }} lens ouverture en mètres et distance nette */
    aim(camera, { blur, focus }) { camera.updateMatrixWorld(); u.uVersMonde.value.copy(camera.matrixWorld); u.uVersVue.value.copy(camera.projectionMatrixInverse); u.uOuverture.value = blur; u.uNet.value = focus; reset(); },
    lights({ lamps, turn, sky: power, stone, back, polish }) {
      const count = Math.min(LAMPS, lamps.length / 12);
      for (let i = 0; i < 3 * count; i++) u.uLampes.value[i].fromArray(lamps, 4 * i);
      u.uNombre.value = count; u.uTour.value = turn / (2 * Math.PI); u.uForceCiel.value = power; u.uPierre.value.copy(stone); u.uFond.value.copy(back); u.uPoli.value = polish; u.uRebonds.value = level.bounces; reset();
    },
    /** Un lot de carrés, une fois le précédent vraiment fini : sans cet accusé de réception, les lots s'empilent et la carte graphique décroche. */
    work(limit = Infinity) {
      const now = performance.now();
      if (gl.isContextLost()) { receipt = null; throw new Error('La carte graphique s’est arrêtée. Fermez quelques onglets et réessayez.'); }
      if (receipt) {
        if (gl.getSyncParameter(receipt, gl.SYNC_STATUS) !== gl.SIGNALED) return;
        gl.deleteSync(receipt); load = nextLoad(load, (now - sent) / 1000, 6 * level.tiles ** 2);
      }
      for (let i = 0; i < load && samples < limit; i++) oneTile();
      receipt = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); sent = now;
    },
    /** Pose l'image du moment par-dessus l'écran. `grain` : force du filtre, `veil` : opacité. */
    show({ grain = 0, veil = 1, target = null } = {}) { [show.uniforms.uImage.value, show.uniforms.uRepere.value] = kept[0].textures; show.uniforms.uGrain.value = grain; show.uniforms.uVoile.value = veil; press.print(show, target); },
    dispose() { worker.dispose(); press.dispose(); owned.forEach((o) => o.dispose()); light?.map.dispose(); [pass, ...kept, rays, blend, show].forEach((o) => o.dispose()); },
  };
}
