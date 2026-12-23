// Le noir de salle : un voile posé devant l'objectif, qui se ferme par les bords et se rouvre par le centre.
import { Mesh, PlaneGeometry, ShaderMaterial } from 'three';

const IRIS = 0.7;

/** @param {{ iris?: number }} [options] avance des bords sur le centre ; 0 : toute l'image s'éteint d'un même mouvement */
export function createDark({ iris = IRIS } = {}) {
  const uniforms = { uDark: { value: 0 }, uIris: { value: iris } };
  const mesh = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    uniforms, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 vAt; void main(){ vAt = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'varying vec2 vAt; uniform float uDark, uIris; void main(){ float far = min(1.0, length(vAt) / 1.4142); gl_FragColor = vec4(0.0, 0.0, 0.0, clamp(uDark * (1.0 + uIris) - uIris * (1.0 - far), 0.0, 1.0)); }',
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 1000; mesh.visible = false;
  return { mesh, /** @param {number} level 0 : salle éclairée, 1 : noir complet */ set(level) { uniforms.uDark.value = level; mesh.visible = level > 0.001; } };
}
