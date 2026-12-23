// Mots monumentaux dressés dans le décor : des capitales fines comme un fil, que les robes masquent en passant.
import { CanvasTexture, Color, LinearFilter, Mesh, PlaneGeometry, ShaderMaterial, SRGBColorSpace } from 'three';

export const DISPLAY = '"Big Shoulders Display Variable"';
const SIZE = 560, CAP = 0.72;

/** @param {string[]} lines @param {{ height: number, color: string, weight?: number, gap?: number }} options hauteur d'une capitale, en mètres */
export function createWord(lines, { height, color, weight = 100, gap = 1.12 }) {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d'), font = `${weight} ${SIZE}px ${DISPLAY}`, line = SIZE * CAP * gap + (lines.length > 1 ? SIZE * 0.13 : 0);
  g.font = font;
  const widths = lines.map((l) => g.measureText(l).width);
  canvas.width = Math.ceil(Math.max(...widths)) + 24; canvas.height = Math.ceil(line * (lines.length - 1) + SIZE);
  g.font = font; g.fillStyle = '#fff';
  lines.forEach((l, i) => g.fillText(l, (canvas.width - widths[i]) / 2, SIZE * 0.93 + i * line));
  const map = new CanvasTexture(canvas); map.colorSpace = SRGBColorSpace; map.minFilter = LinearFilter; map.generateMipmaps = false; map.anisotropy = 8;
  const k = height / (SIZE * CAP), w = canvas.width * k, h = canvas.height * k, foot = (canvas.height - SIZE * 0.93 - line * (lines.length - 1)) * k;
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { map: { value: map }, uInk: { value: new Color(color) }, uShow: { value: 1 }, uFade: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    // Les lettres se tracent de gauche à droite, comme tirées par le fil.
    fragmentShader: 'varying vec2 vUv; uniform sampler2D map; uniform vec3 uInk; uniform float uShow, uFade; void main(){ float a = texture2D(map, vUv).a * uFade * smoothstep(0., .08, uShow * 1.08 - vUv.x); if (a < .01) discard; gl_FragColor = vec4(uInk, a);\n#include <colorspace_fragment>\n}',
  });
  const mesh = new Mesh(new PlaneGeometry(w, h).translate(0, h / 2 - foot, 0), material);
  return { mesh, width: w, height: h - foot, set show(v) { material.uniforms.uShow.value = v; mesh.visible = v > 0.001 && material.uniforms.uFade.value > 0.001; }, set fade(v) { material.uniforms.uFade.value = v; mesh.visible = v > 0.001; }, ink: material.uniforms.uInk.value };
}
