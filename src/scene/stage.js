// Plateau : galerie, lumières, ambiances et grands accessoires autour du podium.
import { AdditiveBlending, Color, ConeGeometry, DirectionalLight, DoubleSide, Group, HemisphereLight, Mesh, PlaneGeometry, ShaderMaterial, ShadowMaterial, SpotLight, Vector3 } from 'three';
import { SETS, hexOf } from '../config.js';
import { createHaberdashery } from './mercerie.js';
import { createGallery } from './gallery.js';
import { filterLight, GAIN } from './lumiere.js';
import { look } from './props.js';
import { lerp } from '../core/sdf.js';
import { createRope } from './rope.js';

export const PODIUM_TOP = 0.078;
// Relief du bouton qui sert de podium, dans son repère : le creux, le rebord, et les deux brins de fil qui le cousent.
const DISH = 0.80, RIM = { radius: 1, top: 0.103 }, STITCH = { x: 0.44, z: 0.46, y: 0.104, radius: 0.034 };
/** Hauteur du bouton à un endroit, `-Infinity` à côté. Une traîne se pose dessus. @param {number} x @param {number} z */
export function podiumHeight(x, z) {
  const away = Math.hypot(x, z), beside = Math.abs(Math.abs(z) - STITCH.z);
  if (away > RIM.radius) return -Infinity;
  if (beside < STITCH.radius && Math.abs(x) < STITCH.x) return STITCH.y + Math.sqrt(STITCH.radius ** 2 - beside ** 2);
  return away > DISH ? RIM.top : PODIUM_TOP;
}
const SUNK = -0.09;

const beam = () => new ShaderMaterial({
  transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { uPower: { value: 0 }, uTint: { value: new Color('#cfe0ff') } },
  vertexShader: 'varying float vH; varying vec3 vN, vV; void main(){ vH = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }',
  fragmentShader: 'varying float vH; varying vec3 vN, vV; uniform float uPower; uniform vec3 uTint; void main(){ float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.6); gl_FragColor = vec4(uTint, uPower * edge * smoothstep(0.0, 0.85, vH) * 0.2); }',
});

/** @param {object} panorama lumière de lumière (scene/lumiere.js) */
export function createStage(scene, renderer, props, panorama) {
  scene.environment = filterLight(renderer, panorama);
  const wall = new Color(SETS.travail.wall);
  scene.background = wall;

  const gallery = createGallery(scene);
  const ground = new Mesh(new PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new ShadowMaterial({ opacity: 0.3 }));
  ground.receiveShadow = true;
  ground.position.y = -0.002;

  const key = new DirectionalLight('#fff6ea', 2.7), rim = new DirectionalLight('#dfe9ff', 0.9), sky = new HemisphereLight('#ffffff', '#8ea2d8', 0.5), spot = new SpotLight('#fff3dc', 0, 14, 0.26, 0.55, 1.2);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0003; key.shadow.normalBias = 0.018; key.shadow.radius = 5;
  Object.assign(key.shadow.camera, { left: -2.7, right: 2.7, top: 2.7, bottom: -2.2, near: 0.5, far: 14 });
  const cones = [-1, 1].map((s) => { const m = new Mesh(new ConeGeometry(0.95, 6.4, 48, 1, true).translate(0, -3.2, 0), beam()); m.position.set(s * 1.7, 6.1, -1.1); m.renderOrder = 5; return m; });
  scene.add(ground, key, key.target, rim, rim.target, sky, spot, spot.target, ...cones);

  // Podium : un bouton de chemise, cousu au plateau par deux brins parallèles.
  const podium = new Group(), button = props.make('bouton', look('bouton')), stitches = [-1, 1].map((s) => {
    const r = createRope({ radius: 0.034, segments: 72, sides: 14, color: '#f6f3ec' });
    r.shape((t, o) => { const u = (t - 0.5) * 2, k = Math.abs(u), flat = Math.min(1, k / 0.8), down = Math.max(0, (k - 0.8) / 0.2); o.set(Math.sign(u) * (0.4 * flat + 0.06 * Math.sin(down * Math.PI / 2)), 0.104 - 0.2 * (1 - Math.cos(down * Math.PI / 2)), s * 0.46); });
    r.mesh.receiveShadow = true;
    return r.mesh;
  });
  podium.add(button, ...stitches);
  const workshop = createHaberdashery(scene, props);
  scene.add(podium);
  let elapsed = 0;

  const focus = new Vector3(), dark = new Color();
  const mood = { ...SETS.travail };
  let destination = SETS.travail, from = SETS.travail, sunk = 0, transition = gallery.transition('travail');
  // Autour de la table lumineuse, la salle baisse et la lumière monte d'en bas.
  const GROUND = '#8ea2d8', GLOW = new Color('#ffe2b4'), night = { hush: 0, glow: 0 };
  const shine = () => {
    const left = 1 - night.hush;
    key.intensity = mood.key * left; rim.intensity = lerp(0.9, 1.8, mood.spot) * (1 - night.hush * 0.5); sky.intensity = mood.ambient * 0.8 * lerp(1, 0.6, night.hush) + night.glow * 0.55; sky.groundColor.set(GROUND).lerp(GLOW, night.glow);
    scene.environmentIntensity = mood.ambient * GAIN * lerp(1, 0.5, night.hush); spot.intensity = mood.spot * 38 * left;
  };
  const paint = (t) => {
    const a = from, b = destination, mix = (k) => lerp(a[k], b[k], t);
    wall.set(a.wall).lerp(new Color(b.wall), t);
    const s = mix('spot');
    mood.spot = s; mood.key = mix('key'); mood.ambient = mix('ambient');
    transition(t);
    ground.material.color.copy(dark.copy(wall).multiplyScalar(0.12)); ground.material.opacity = lerp(0.34, 0.6, s);
    shine();
    cones.forEach((c) => { c.material.uniforms.uPower.value = s; c.visible = s > 0.01; });
  };
  paint(1);

  return {
    podium, props, panorama, gallery, lamps: { key, rim, spot }, spools: workshop.spools, wall,
    /** Hauteur du sol sous un point : le podium s'il est là, le plateau sinon. */
    floor(x, z) {
      if (!podium.visible) return 0;
      const dx = x - podium.position.x, dz = z - podium.position.z, c = Math.cos(podium.rotation.y), s = Math.sin(podium.rotation.y);
      return Math.max(0, podium.position.y + podiumHeight(dx * c - dz * s, dx * s + dz * c));
    },
    get top() { return podium.position.y + PODIUM_TOP; },
    /** Part de lumière ambiante du décor en cours. */
    get ambient() { return mood.ambient; },
    get staging() { return workshop.staging; },
    /** Le décor : `furnish` l'installe sans le montrer, `land` le pose, `rush` finit de le poser. */
    furnish: workshop.furnish, land: workshop.land, rush: workshop.rush,
    // Change d'ambiance en fondu ; `timeline` vient du studio.
    setMood(name, timeline, duration = 1.1) {
      if (!Object.hasOwn(SETS, name)) return;
      from = { ...mood, wall: `#${wall.getHexString()}` };
      destination = SETS[name];
      transition = gallery.transition(name);
      return timeline ? timeline.run(duration, paint, { key: 'ambiance' }) : paint(1);
    },
    /** Éteint une part de la salle (`hush`) et laisse la table l'éclairer par-dessous (`glow`), de 0 à 1. */
    hush(level, glow) { Object.assign(night, { hush: level, glow }); shine(); },
    setColors(design) { workshop.setColors(design); button.material.color.set(hexOf(design.second)); },
    sink(t) { sunk = t; podium.position.y = lerp(0, SUNK, t); podium.visible = t < 0.999; },
    animate(dt, step, open, camera, aspect) {
      elapsed += dt;
      gallery.animate(open, elapsed);
      workshop.layout(step, open, camera, aspect);
      workshop.animate(elapsed);
    },
    get sunk() { return sunk; },
    // La lumière suit le sujet pour garder des ombres nettes partout.
    light(x, y, z) {
      focus.set(x, y, z);
      key.target.position.copy(focus); key.position.set(x + 2.6, y + 3.9, z + 3.3);
      rim.target.position.copy(focus); rim.position.set(x - 3.2, y + 2.2, z - 3.4);
      spot.target.position.set(x, 0.9, z); spot.position.set(x + 0.9, 6, z + 3.2);
      [key, rim, spot].forEach((l) => l.target.updateMatrixWorld());
    },
    flash(power) { key.intensity = mood.key + power * 3.2; },
  };
}
