// Sol quadrillé des vues de travail : dix centimètres, un mètre, et les deux axes du plan.
import { Color, Mesh, PlaneGeometry, ShaderMaterial } from 'three';

const REACH = 7;
const fragmentShader = `
  varying vec3 spot;
  uniform vec3 uInk;
  uniform float uPower;
  float rule(vec2 p, float wide) { vec2 w = fwidth(p); vec2 d = abs(fract(p - 0.5) - 0.5) / w; return (1.0 - smoothstep(wide - 0.5, wide + 0.5, min(d.x, d.y))) * (1.0 - smoothstep(0.15, 0.5, max(w.x, w.y))); }
  void main() {
    vec2 p = spot.xz;
    float fade = 1.0 - smoothstep(2.2, ${REACH.toFixed(1)}, length(p));
    float line = max(rule(p * 10.0, 0.6) * 0.32, rule(p, 0.9) * 0.8);
    vec2 axis = 1.0 - smoothstep(0.7, 1.8, abs(p) / fwidth(p));
    vec3 col = mix(uInk, vec3(0.72, 0.06, 0.10), axis.y);
    col = mix(col, vec3(0.30, 0.52, 0.16), axis.x * (1.0 - axis.y));
    float a = max(line, max(axis.x, axis.y)) * fade * uPower;
    gl_FragColor = vec4(col, a);
    #include <colorspace_fragment>
  }`;

export function createGrid() {
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uInk: { value: new Color('#4b3a44') }, uPower: { value: 0.5 } }, fragmentShader,
    vertexShader: 'varying vec3 spot; void main() { spot = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(spot, 1.0); }',
  });
  const mesh = new Mesh(new PlaneGeometry(2 * REACH, 2 * REACH).rotateX(-Math.PI / 2), material);
  mesh.position.y = 0.001; mesh.visible = false; mesh.renderOrder = 1; mesh.name = 'quadrillage';
  return mesh;
}
