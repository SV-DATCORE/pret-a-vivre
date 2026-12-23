// Fond du monde : un dégradé sans couture, de la même teinte que la brume.
import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry } from 'three';

export function createDome(horizon, sky) {
  const uniforms = { uSky: { value: new Color(sky) }, uHorizon: { value: new Color(horizon) } };
  const mesh = new Mesh(new SphereGeometry(90, 32, 24), new ShaderMaterial({
    side: BackSide, depthWrite: false, uniforms,
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 vP; uniform vec3 uSky, uHorizon;
      float grain(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){ gl_FragColor = vec4(mix(uHorizon, uSky, smoothstep(.0, .5, normalize(vP).y)), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb += (grain(gl_FragCoord.xy) - .5) / 160.; }`,
  }));
  mesh.renderOrder = -10; mesh.frustumCulled = false;
  return { mesh, horizon: uniforms.uHorizon.value, sky: uniforms.uSky.value };
}
