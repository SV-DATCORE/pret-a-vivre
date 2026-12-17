// Plateau : fond infini, lumières, ambiances et grands accessoires autour du podium.
import { AdditiveBlending, Color, ConeGeometry, DirectionalLight, DoubleSide, Group, HemisphereLight, Mesh, MeshBasicMaterial, PlaneGeometry, PMREMGenerator, ShaderMaterial, ShadowMaterial, SpotLight, Vector3 } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SETS, hexOf } from '../config.js';
import { shade } from '../core/color.js';
import { lerp } from '../core/sdf.js';
import { createRope } from './rope.js';

export const PODIUM_TOP = 0.078;
const SUNK = -0.09;

const beam = () => new ShaderMaterial({
  transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { uPower: { value: 0 }, uTint: { value: new Color('#cfe0ff') } },
  vertexShader: 'varying float vH; varying vec3 vN, vV; void main(){ vH = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }',
  fragmentShader: 'varying float vH; varying vec3 vN, vV; uniform float uPower; uniform vec3 uTint; void main(){ float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.6); gl_FragColor = vec4(uTint, uPower * edge * smoothstep(0.0, 0.85, vH) * 0.2); }',
});

export function createStage(scene, renderer, props) {
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.05).texture;
  pmrem.dispose();
  const wall = new Color(SETS.travail.wall);
  scene.background = wall;

  const pool = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTint: { value: new Color() }, uPower: { value: 0.5 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vUv; uniform vec3 uTint; uniform float uPower; void main(){ float d = length(vUv - 0.5) * 2.0; float a = exp(-d * d * 4.5) * smoothstep(1.0, 0.6, d); float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453); gl_FragColor = vec4(uTint, a * uPower + (n - 0.5) / 255.0);\n#include <colorspace_fragment>\n}',
  }));
  pool.scale.set(9, 1, 9);
  pool.position.y = -0.004;
  const ground = new Mesh(new PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new ShadowMaterial({ opacity: 0.3 }));
  ground.receiveShadow = true;
  ground.position.y = -0.002;

  const key = new DirectionalLight('#fff6ea', 2.7), rim = new DirectionalLight('#dfe9ff', 0.9), sky = new HemisphereLight('#ffffff', '#8ea2d8', 0.5), spot = new SpotLight('#fff3dc', 0, 14, 0.26, 0.55, 1.2);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0003; key.shadow.normalBias = 0.018; key.shadow.radius = 5;
  Object.assign(key.shadow.camera, { left: -2.7, right: 2.7, top: 2.7, bottom: -2.2, near: 0.5, far: 14 });
  const cones = [-1, 1].map((s) => { const m = new Mesh(new ConeGeometry(0.95, 6.4, 48, 1, true).translate(0, -3.2, 0), beam()); m.position.set(s * 1.7, 6.1, -1.1); m.renderOrder = 5; return m; });
  scene.add(pool, ground, key, key.target, rim, rim.target, sky, spot, spot.target, ...cones);

  // Podium : un bouton de chemise, cousu au plateau par deux brins parallèles.
  const podium = new Group(), button = props.make('bouton'), stitches = [-1, 1].map((s) => {
    const r = createRope({ radius: 0.034, segments: 72, sides: 14, color: '#f6f3ec' });
    r.shape((t, o) => { const u = (t - 0.5) * 2, k = Math.abs(u), flat = Math.min(1, k / 0.8), down = Math.max(0, (k - 0.8) / 0.2); o.set(Math.sign(u) * (0.4 * flat + 0.06 * Math.sin(down * Math.PI / 2)), 0.104 - 0.2 * (1 - Math.cos(down * Math.PI / 2)), s * 0.46); });
    r.mesh.receiveShadow = true;
    return r.mesh;
  });
  podium.add(button, ...stitches);
  const spools = [['corps', 1.72, -1.35, 0.72], ['second', 2.42, -0.72, 0.5], ['bas', 2.5, -1.95, 0.95]].map(([part, x, z, s]) => { const g = props.spool('#e2382d', s); g.position.set(x, 0, z); return { part, g, size: s }; });
  const thimble = props.make('de');
  thimble.scale.setScalar(0.92); thimble.position.set(-1.95, 0, -1.25);
  const lying = props.spool('#f7bd16', 0.42); lying.rotation.set(Math.PI / 2, 0, 0.7); lying.position.set(-1.35, 0.21, -2.35);
  const needle = props.make('aiguille'); needle.scale.setScalar(2.3); needle.position.set(-2.62, -0.25, -1.9); needle.rotation.set(-0.12, 0, 0.2);
  scene.add(podium, ...spools.map((s) => s.g), thimble, lying, needle);

  const focus = new Vector3(), dark = new Color();
  let mood = { ...SETS.travail }, from = mood, sunk = 0;
  const paint = (t) => {
    const a = from, b = mood, mix = (k) => lerp(a[k], b[k], t);
    wall.set(a.wall).lerp(new Color(b.wall), t);
    const s = mix('spot');
    pool.material.uniforms.uTint.value.set(shade(a.wall, 0.45)).lerp(new Color(shade(b.wall, b.spot ? 0.5 : 0.45)), t); pool.material.uniforms.uPower.value = lerp(0.42, 0.95, s);
    ground.material.color.copy(dark.copy(wall).multiplyScalar(0.12)); ground.material.opacity = lerp(0.34, 0.6, s);
    key.intensity = mix('key'); rim.intensity = lerp(0.9, 2.4, s); sky.intensity = mix('ambient') * 0.8; scene.environmentIntensity = mix('ambient'); spot.intensity = s * 95;
    cones.forEach((c) => { c.material.uniforms.uPower.value = s; c.visible = s > 0.01; });
  };
  paint(1);

  return {
    podium, props, spools, wall,
    get top() { return podium.position.y + PODIUM_TOP; },
    // Change d'ambiance en fondu ; `timeline` vient du studio.
    setMood(name, timeline, duration = 1.1) { const now = { ...mood, wall: `#${wall.getHexString()}` }; from = now; mood = { ...SETS[name] }; return timeline ? timeline.run(duration, paint, { key: 'ambiance' }) : paint(1); },
    setColors(design) { spools.forEach(({ part, g }) => g.setColor(hexOf(design[part]))); button.material.color.set(hexOf(design.second)); lying.setColor(hexOf(design.manches)); },
    sink(t) { sunk = t; podium.position.y = lerp(0, SUNK, t); podium.visible = t < 0.999; },
    get sunk() { return sunk; },
    // La lumière suit le sujet pour garder des ombres nettes partout.
    light(x, y, z) {
      focus.set(x, y, z);
      key.target.position.copy(focus); key.position.set(x + 2.6, y + 3.9, z + 3.3);
      rim.target.position.copy(focus); rim.position.set(x - 3.2, y + 2.2, z - 3.4);
      spot.target.position.set(x, 0.9, z); spot.position.set(x + 0.9, 6, z + 3.2);
      pool.position.x = x; pool.position.z = z;
      [key, rim, spot].forEach((l) => l.target.updateMatrixWorld());
    },
    flash(power) { key.intensity = mood.key + power * 3.2; },
  };
}
