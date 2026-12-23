// Coutures du bas en image : le dessin du nuanceur (coutures.js), photographié une fois sur le patron à plat.
// Le rendu réaliste et le fichier 3D ne lisent que des images : sans elle, le pantalon y perdrait ses poches et sa braguette.
import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Mesh, NoBlending, PerspectiveCamera, SRGBColorSpace, Scene, ShaderMaterial, Vector2, WebGLRenderTarget,
} from 'three';
import { SEWING } from './coutures.js';

/** Planche, en mètres : devant gauche, devant droit et dos côte à côte. `low` : hauteur portée du bord inférieur. */
export const SHEET = { column: 0.35, wide: 1.05, high: 1, low: 0.07 };
const SIDE = 2048; // pixels : un demi-millimètre par pixel
const BLEED = 3; // pixels peints autour de chaque pièce, pour que son bord ne se mêle pas au vide

/** Pour chaque point, le premier point de la pièce de tissu à laquelle il tient. */
function patches(index, count) {
  const first = Uint32Array.from({ length: count }, (_, i) => i), root = (i) => { while (first[i] !== i) i = first[i] = first[first[i]]; return i; };
  for (let t = 0; t < index.length; t += 3) for (const k of [1, 2]) { const a = root(index[t]), b = root(index[t + k]); first[Math.max(a, b)] = Math.min(a, b); }
  return first.map((_, i) => root(i));
}

/**
 * Place de chaque point sur la planche, entre 0 et 1.
 * @param {{ position: Float32Array, uv: Float32Array, trace: Float32Array, index: Uint32Array }} part bas au repos ; `uv` : son patron, en mètres
 */
export function laidOut({ position, uv, trace, index }) {
  const count = uv.length / 2, patch = patches(index, count), lean = new Float32Array(count);
  patch.forEach((p, i) => { lean[p] += position[3 * i]; });
  const column = (i) => (trace[3 * i + 2] > 0.5 ? 2 : lean[patch[i]] >= 0 ? 0 : 1);
  return uv.map((v, k) => (k % 2 ? (v - SHEET.low) / SHEET.high : (v + SHEET.column * (column(k >> 1) + 0.5)) / SHEET.wide));
}

const material = (tailored) => new ShaderMaterial({
  uniforms: { uShift: { value: new Vector2() }, uTailored: { value: tailored ? 1 : 0 } },
  vertexShader: 'attribute vec2 place; attribute vec3 trace; uniform vec2 uShift; varying vec2 vPlace; varying vec3 vTrace;\nvoid main() { vPlace = place; vTrace = trace; gl_Position = vec4((place + uShift) * 2.0 - 1.0, 0.0, 1.0); }',
  fragmentShader: `uniform vec2 uShift; uniform float uTailored; varying vec2 vPlace; varying vec3 vTrace;\n${SEWING}
  void main() {
    float column = floor(vPlace.x * 3.0);
    vec2 cut = vec2(vPlace.x * ${SHEET.wide.toFixed(4)} - ${SHEET.column.toFixed(4)} * (column + 0.5), vPlace.y * ${SHEET.high.toFixed(4)} + ${SHEET.low.toFixed(4)});
    gl_FragColor = sRGBTransferOETF(vec4(vec3(1.0 - min(0.8, INK * sewingLines(cut, vTrace, step(column, 0.5), uTailored).x)), 1.0));
  }`,
  side: DoubleSide, blending: NoBlending, depthTest: false, depthWrite: false, toneMapped: false,
});

/** Dessine la pièce à plat, d'abord décalée tout autour d'elle-même, puis à sa place. */
function shoot(renderer, target, mesh) {
  const scene = new Scene().add(mesh), camera = new PerspectiveCamera(), { uShift } = mesh.material.uniforms;
  const held = { target: renderer.getRenderTarget(), color: renderer.getClearColor(new Color()), alpha: renderer.getClearAlpha(), auto: renderer.autoClear };
  try {
    renderer.setRenderTarget(target); renderer.setClearColor(0xffffff, 1); renderer.clear(); renderer.autoClear = false;
    for (let turn = 0; turn <= 8; turn++) {
      const angle = (turn * Math.PI) / 4, far = turn < 8 ? BLEED / SIDE : 0;
      uShift.value.set(Math.cos(angle) * far, Math.sin(angle) * far);
      renderer.render(scene, camera);
    }
  } finally { renderer.setRenderTarget(held.target); renderer.setClearColor(held.color, held.alpha); renderer.autoClear = held.auto; }
}

function toCanvas(renderer, target) {
  const raw = new Uint8Array(SIDE * SIDE * 4), image = new ImageData(SIDE, SIDE), row = SIDE * 4;
  renderer.readRenderTargetPixels(target, 0, 0, SIDE, SIDE, raw);
  for (let y = 0; y < SIDE; y++) image.data.set(raw.subarray((SIDE - 1 - y) * row, (SIDE - y) * row), y * row);
  const canvas = Object.assign(document.createElement('canvas'), { width: SIDE, height: SIDE });
  canvas.getContext('2d').putImageData(image, 0, 0);
  return canvas;
}

/**
 * Image des coutures d'un bas, à multiplier par la couleur du tissu.
 * @param {import('three').WebGLRenderer} renderer
 * @param {object} part bas au repos, avec `uv` et `trace`
 * @param {boolean} tailored pantalon tailleur : braguette et poches
 * @returns {{ uv: Float32Array, map: CanvasTexture }} la place des points sur l'image, et l'image
 */
export function stitched(renderer, part, tailored) {
  const uv = laidOut(part), geometry = new BufferGeometry().setAttribute('place', new BufferAttribute(uv, 2)).setAttribute('trace', new BufferAttribute(part.trace, 3)).setIndex(new BufferAttribute(part.index, 1));
  const target = new WebGLRenderTarget(SIDE, SIDE, { depthBuffer: false }), mesh = Object.assign(new Mesh(geometry, material(tailored)), { frustumCulled: false });
  try { shoot(renderer, target, mesh); return { uv, map: Object.assign(new CanvasTexture(toCanvas(renderer, target)), { colorSpace: SRGBColorSpace, anisotropy: 8 }) }; }
  finally { geometry.dispose(); mesh.material.dispose(); target.dispose(); }
}
