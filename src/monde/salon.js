// Second tableau : le salon perle, ses six toiles, la teinture qui monte, puis le défilé de nuit.
import { AdditiveBlending, BufferGeometry, Color, DirectionalLight, Float32BufferAttribute, FogExp2, HemisphereLight, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, Points, Scene, ShaderMaterial, SpotLight, Vector3 } from 'three';
import { createThread } from './aiguille.js';
import { createDome } from './ciel.js';
import { createCrinoline } from './crinoline.js';
import { createFigure } from './figure.js';
import { createWord } from './lettres.js';
import { createLight } from './lumiere.js';
import { PEARL } from './mer.js';
import { shared } from './soie.js';
import { smooth, span } from './voyage.js';

const NIGHT = '#120a18', TOILE = '#e9e6e2';
export const DYES = [
  { label: 'Garance', hex: '#a80b1c' }, { label: 'Safran', hex: '#e08a00' }, { label: 'Émeraude', hex: '#04603f' }, { label: 'Outremer', hex: '#1c2fa8' }, { label: 'Fuchsia', hex: '#d3125f' }, { label: 'Aubergine', hex: '#451650' },
];
// Six coupes de la grande couture : taille, décolleté, dos, drapé ; puis la courbe de la jupe et ses plis.
export const SILHOUETTES = [
  { id: 'corolle', label: 'Corolle', cut: [1.035, 0, 0.1, 1], skirt: [[0.5, 1.02, 0.66, 0.5], [0.86, 0.012, 17, 0.06]], hat: true },
  { id: 'fourreau', label: 'Fourreau plissé', cut: [1.03, 0.05, 0.16, 0.6], skirt: [[0.17, 0.86, 0.17, 0.4], [0.33, 0.012, 46, 0.012]] },
  { id: 'sirene', label: 'Sirène', cut: [0.99, 0.02, 0.2, 1], skirt: [[0.23, 0.82, 0.0, 0.36], [0.72, 0.012, 15, 0.055]] },
  { id: 'bulle', label: 'Bulle', cut: [1.05, 0, 0.08, 0.2], skirt: [[0.86, 1.0, 0.84, 0.16], [0.27, 0.012, 13, 0.05]], hat: true },
  { id: 'empire', label: 'Empire', cut: [1.15, 0.02, 0.1, 0.5], skirt: [[0.2, 1.05, 0.36, 0.5], [0.62, 0.012, 24, 0.034]] },
  { id: 'trapeze', label: 'Trapèze', cut: [1.2, 0.01, 0.06, 0], skirt: [[0.24, 1.12, 0.5, 0.45], [0.82, 0.012, 9, 0.05]] },
];
// Trois ballets : l'allée des toiles, la ligne face à vous, le cercle final.
const AISLE = [[-1.35, -0.4, 0.5], [1.4, -2.6, -0.5], [-1.45, -4.9, 0.45], [1.5, -7.2, -0.45], [-1.5, -9.6, 0.4], [1.5, -12, -0.4]];
const LINE = [[-3.9, -3.2, 0.42], [-2.3, -3.9, 0.25], [-0.78, -4.3, 0.08], [0.82, -4.3, -0.08], [2.4, -3.9, -0.25], [4.0, -3.2, -0.42]];
const ROUND = [[-2.9, -1.1, 0.95], [-2.35, -3.0, 0.6], [-1.0, -4.3, 0.22], [1.0, -4.3, -0.22], [2.35, -3.0, -0.6], [2.9, -1.1, -0.95]];
// En portrait, la même troupe se range en profondeur, vue d'un peu plus haut.
const TALL = {
  aisle: [[-0.7, -0.9, 0.35], [1.05, -2.7, -0.35], [-1.15, -5.0, 0.35], [1.35, -7.4, -0.3], [-1.5, -9.8, 0.3], [1.6, -12.2, -0.3]],
  line: [[-1.5, -3.5, 0.2], [-1.35, 0.1, 0.18], [0.1, -4.4, 0], [0.0, 0.5, 0], [1.45, 0.1, -0.18], [1.7, -3.5, -0.2]],
  round: [[-1.75, -4.1, 0.4], [-1.45, -1.2, 0.7], [-0.75, -6.4, 0.1], [0.95, -6.2, -0.1], [1.5, -1.4, -0.6], [1.85, -4.2, -0.4]],
};
// La boucle du podium : montée au centre vers le public, retour par les côtés.
const LOOP = { back: -13, front: 0.4, side: 2.7, speed: 0.92 };
const PLACE = -1.7;

export const SALON_KEYS = [
  { t: 1.5, at: [0, 2.6, 8.6], aim: [0, 1.7, -4], fov: 34, tall: 46 },
  { t: 2, at: [0.15, 1.35, 5.2], aim: [0.1, 1.12, -4], fov: 34, tall: 44, rest: 1 },
  { t: 2.45, at: [0.35, 1.5, 0.6], aim: [0.25, 1.25, -8], fov: 40, tall: 52 },
  { t: 3, at: [0, 1.15, 7.4], aim: [0, 1.0, -4], fov: 34, tall: 62, rest: 1 },
  { t: 3.55, at: [2.8, 0.7, 6.4], aim: [0, 1.1, -5], fov: 32, tall: 48 },
  { t: 4, at: [1.6, 0.72, 7.0], aim: [0.35, 1.12, -4.5], fov: 31, tall: 44, rest: 1 },
  { t: 4.5, at: [-2.2, 2.6, 6.4], aim: [0, 0.9, -3], fov: 34, tall: 50 },
  { t: 5, at: [0, 1.5, 7.6], aim: [0, 0.92, -2], fov: 33, tall: 60, rest: 1 },
];

export const SALON_TALL = [
  { t: 1.5, at: [0, 2.9, 9.4], aim: [0, 1.4, -4], fov: 30, tall: 54 },
  { t: 2, at: [0, 2.7, 7.6], aim: [0, 0.55, -4], fov: 30, tall: 56, rest: 1 },
  { t: 2.45, at: [0.1, 2.9, 4.4], aim: [0, 0.8, -6], fov: 30, tall: 56 },
  { t: 3, at: [0, 5.0, 9.6], aim: [0, -0.35, -2], fov: 30, tall: 54, rest: 1 },
  { t: 3.55, at: [1.6, 1.9, 8.6], aim: [0.2, 0.9, -5], fov: 30, tall: 52 },
  { t: 4, at: [1.3, 1.3, 8.8], aim: [0.55, 0.62, -4.5], fov: 30, tall: 50, rest: 1 },
  { t: 4.5, at: [-1.0, 3.2, 8.6], aim: [0, 0.5, -3], fov: 30, tall: 54 },
  { t: 5, at: [0, 3.1, 8.8], aim: [0, 0.02, -2], fov: 30, tall: 54, rest: 1 },
];

const mix = (a, b, k) => a + (b - a) * k;
const LAP = 2 * (LOOP.front - LOOP.back) + Math.PI * LOOP.side;
function onLoop(d) {
  const { back, front, side } = LOOP, up = front - back, turn = Math.PI * side / 2;
  const s = ((d % LAP) + LAP) % LAP;
  if (s < up) return [0, back + s, 0];
  if (s < up + turn) { const a = (s - up) / (side / 2); return [(side / 2) * (1 - Math.cos(a)), front + (side / 2) * Math.sin(a), a]; }
  if (s < 2 * up + turn) return [side, front - (s - up - turn), Math.PI];
  const a = (s - 2 * up - turn) / (side / 2); return [side / 2 + (side / 2) * Math.cos(a), back - (side / 2) * Math.sin(a), Math.PI + a];
}

function createFlashes() {
  const n = 90, at = [], seed = [];
  for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1, r = Math.sin(i * 78.2) * 0.5 + 0.5; at.push(s * (3.6 + r * 3.2), 0.9 + ((i * 0.37) % 1) * 1.1, -13 + (i / n) * 15); seed.push((i * 0.61803) % 1); }
  const geo = new BufferGeometry(); geo.setAttribute('position', new Float32BufferAttribute(at, 3)); geo.setAttribute('seed', new Float32BufferAttribute(seed, 1));
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uTime: shared.uTime, uPower: { value: 0 }, uScale: { value: 1 } },
    vertexShader: `attribute float seed; uniform float uTime, uPower, uScale; varying float vA;
      void main(){ float beat = fract(uTime * (.10 + .13 * seed) + seed * 7.); vA = uPower * exp(-beat * 60.) ; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = uScale * 2300. / -p.z * (.3 + vA); }`,
    fragmentShader: `varying float vA; void main(){ vec2 q = gl_PointCoord - .5; float d = length(q); float star = exp(-abs(q.x) * 60.) * exp(-abs(q.y) * 7.) + exp(-abs(q.y) * 60.) * exp(-abs(q.x) * 7.);
      gl_FragColor = vec4(vec3(1., .97, .95), 1.) * vA * (exp(-d * 15.) + .6 * star) * smoothstep(.5, .2, d); }`,
  });
  const points = new Points(geo, material); points.frustumCulled = false;
  return { points, material };
}

export function createSalon({ renderer, small }) {
  const scene = new Scene(), dome = createDome(PEARL, '#f3f2f5');
  scene.environment = createLight(renderer, { sky: '#ffffff', ground: '#b9b6c0' });
  scene.fog = new FogExp2(PEARL, 0.05);
  const key = new DirectionalLight('#fffaf4', 1.9), sky = new HemisphereLight('#ffffff', '#d5d1dc', 0.8), spot = new SpotLight('#fff1dd', 0, 16, 0.42, 0.7, 1.1), back = new SpotLight('#ffb7a6', 0, 22, 0.6, 0.9, 1), fill = new DirectionalLight('#ffd9cf', 0);
  key.castShadow = true; key.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); key.shadow.bias = -0.0005; key.shadow.normalBias = 0.03; key.shadow.radius = 7;
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 5, bottom: -9, near: 0.5, far: 26 });
  key.position.set(-4.5, 8, 4.5); key.target.position.set(0, 0.5, -3.5);
  spot.position.set(1.2, 6.2, 5); spot.target.position.set(0, 0.8, -0.8); back.position.set(-3, 5, -14); back.target.position.set(0, 1, 0); fill.position.set(1.5, 1.2, 8);
  const floor = new Mesh(new PlaneGeometry(70, 70).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: '#c9c7d0', roughness: 0.55, transparent: true, opacity: 0.9 }));
  floor.receiveShadow = true;
  // Le sol s'efface au loin : aucune ligne d'horizon.
  // De jour, la lumière de hautes fenêtres s'y pose en biais.
  const sun = { value: 1 };
  floor.material.onBeforeCompile = (s) => {
    s.uniforms.uSun = sun;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFloor;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFloor = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vFloor; uniform float uSun;
      float pane(float x, float w, float soft) { return smoothstep(w, w - soft, abs(x)); }
      float windows(vec2 p) { p = vec2(p.x * .82 + p.y * .42, p.y - p.x * .5); float x = fract(p.x / 3.4 + .5) * 3.4 - 1.7, soft = .16; return pane(x, 1.05, soft) * (1. - .8 * pane(x, .09, .08)) * (1. - .8 * pane(fract(p.y / 2.3) * 2.3 - 1.15, .09, .08)) * smoothstep(-15., -11., p.y) * smoothstep(5.5, 3., p.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb = mix(diffuseColor.rgb * mix(vec3(1.), vec3(.86, .85, .9), uSun), vec3(1., .97, .93), uSun * .8 * windows(vFloor));
      diffuseColor.a *= smoothstep(26., 9., length(vViewPosition));`);
  };
  const flashes = createFlashes();
  scene.add(dome.mesh, key, key.target, sky, spot, spot.target, back, back.target, fill, floor, flashes.points);

  const skins = { color: '#e6e3df', roughness: 0.5, clearcoat: 0.25 };
  const figures = SILHOUETTES.map((s, i) => {
    const felt = new MeshPhysicalMaterial({ color: TOILE, roughness: 0.8, sheen: 1, sheenColor: '#777777', side: 2 });
    const f = createFigure({
      columns: small ? 180 : 300, rows: small ? 110 : 190, hat: s.hat, skin: skins, trim: felt,
      silk: { bodice: 0.26, color: TOILE, sheenColor: '#555555', roughness: 0.46, cut: s.cut, skirt: s.skirt },
    });
    f.silk.uniforms.uDye.value.set(DYES[i].hex);
    f.root.scale.setScalar(1);
    const reflection = small ? null : f.mirrored();
    scene.add(f.root); if (reflection) { reflection.renderOrder = -5; scene.add(reflection); }
    return { ...f, felt, reflection, dye: DYES[i].hex, tide: -1, was: new Vector3(), speed: 0, next: null };
  });
  floor.renderOrder = -4;
  const words = [
    { word: createWord(['LA TOILE'], { height: 3.1, color: '#a80b1c' }), z: -8.5, y: 0.35, x: 0.9, from: 1.6, to: 2.3, tall: { size: 0.845, x: -0.3, y: 2.15 } },
    { word: createWord(['LA COULEUR'], { height: 2.7, color: '#a80b1c' }), z: -7.4, y: 0.2, from: 2.62, to: 3.32, tall: { size: 0.675, x: -0.28, y: 1.8 } },
    { word: createWord(['LE DÉFILÉ'], { height: 2.9, color: '#fff1e6' }), z: -9.5, y: 0.1, x: 0.9, from: 3.6, to: 4.3, tall: { size: 0.8, x: 0.1, y: 2.0 } },
    { word: createWord(['LA VÔTRE'], { height: 2.9, color: '#fff1e6' }), z: -9.5, y: 0.6, from: 4.62, to: 9, tall: { size: 0.82, x: -0.28, y: 2.7, drop: 2.4 } },
  ];
  words.forEach(({ word, x = 0, y, z }) => { word.mesh.position.set(x, y, z); scene.add(word.mesh); });
  // Le fil rouge court au sol, puis fait le tour de chaque toile.
  const path = [[0.2, 2.4, 10], [0.1, 0.4, 6.4], [-0.5, 0.03, 3.4]];
  AISLE.forEach(([x, z], i) => { const r = SILHOUETTES[i].skirt[1][0] + 0.14, s = Math.sign(x); for (let k = 0; k <= 7; k++) { const a = Math.PI * (0.25 + k * 0.215); path.push([x - s * r * Math.sin(a), 0.03 + k * 0.004, z + r * Math.cos(a)]); } });
  const thread = createThread(path, { radius: 0.013, color: '#9c0716', segments: 620, glow: 0.12 });
  // De nuit, le même fil s'allume et trace le podium.
  const track = createThread(Array.from({ length: 65 }, (_, i) => { const [x, z] = onLoop((i / 64) * LAP); return [x, 0.02, z]; }), { radius: 0.014, color: '#ff2a3f', segments: 500, glow: 2.4 });
  const cage = createCrinoline({ small }); cage.root.position.z = PLACE;
  scene.add(thread.mesh, track.mesh, cage.root);

  const day = { sky: new Color('#f3f2f5'), fog: new Color(PEARL), floor: new Color('#c9c7d0') }, night = { sky: new Color('#07040c'), fog: new Color(NIGHT), floor: new Color('#1b1122') };
  let walked = 0;
  const spots = (t, i, tall) => {
    const a = (tall ? TALL.aisle : AISLE)[i], b = (tall ? TALL.line : LINE)[i], c = onLoop(walked - i * 2.75 + 13.4), d = (tall ? TALL.round : ROUND)[i];
    const toLine = span(t, 2.3 + i * 0.03, 2.85 + i * 0.02), toWalk = span(t, 3.35 + i * 0.02, 3.85), toRound = span(t, 4.3, 4.85);
    let p = a.map((v, k) => mix(v, b[k], toLine));
    p = [mix(p[0], c[0], toWalk), mix(p[1], c[1], toWalk), mix(p[2], c[2] > Math.PI ? c[2] - 2 * Math.PI : c[2], toWalk)];
    return p.map((v, k) => mix(v, d[k], toRound));
  };
  return {
    scene, figures, words, thread, spot,
    /** Une nouvelle teinture monte dans la robe touchée. */
    redye(i, hex) { const f = figures[i]; if (!f || f.next || f.dye === hex) return false; f.next = hex; f.tide = 0; return true; },
    update({ t, dt, camera, portrait, calm, ratio = 1 }) {
      const dark = span(t, 3.32, 3.72), lit = span(t, 4.35, 4.9);
      walked += (calm ? 0 : dt) * LOOP.speed * span(t, 3.4, 3.9) * (1 - span(t, 4.3, 4.6));
      dome.horizon.lerpColors(day.fog, night.fog, dark); dome.sky.lerpColors(day.sky, night.sky, dark);
      scene.fog.color.copy(dome.horizon); scene.fog.density = mix(mix(0.42, 0.05, span(t, 1.5, 1.86)), 0.062, dark);
      sun.value = 1 - dark; floor.material.color.lerpColors(day.floor, night.floor, dark); floor.material.roughness = mix(0.55, 0.3, dark); floor.material.opacity = mix(0.93, 0.74, dark);
      scene.environmentIntensity = mix(0.5, mix(0.13, 0.2, lit), dark); key.intensity = mix(1.9, 0.28, dark); sky.intensity = mix(0.8, 0.03, dark);
      spot.intensity = dark * mix(105, 120, lit); back.intensity = dark * mix(46, 30, lit); back.position.x = mix(-3, 0, lit); fill.intensity = dark * mix(0.42, 2.3, lit); flashes.material.uniforms.uPower.value = dark * (1 - 0.6 * lit); flashes.material.uniforms.uScale.value = ratio;
      spot.angle = mix(0.34, 0.27, lit); spot.position.set(mix(1.2, 0, lit), mix(6.2, 7, lit), mix(5, PLACE + 0.4, lit)); spot.target.position.set(0, mix(0.8, 0, lit), mix(-0.4, PLACE, lit));
      dome.mesh.position.copy(camera.position);
      thread.reach = span(t, 1.55, 2.25); thread.mesh.visible = t < 2.75; track.reach = span(t, 3.45, 4) * (1 - span(t, 4.2, 4.6)); track.mesh.visible = t > 3.44 && t < 4.6;
      cage.update({ drawn: span(t, 4.45, 5), power: lit });
      words.forEach(({ word, from, to }, k) => {
        const shown = span(t, from, from + 0.3), gone = 1 - span(t, to, to + 0.2);
        word.fade = gone; if (gone > 0) word.show = calm ? Math.ceil(shown) : shown;
        const { size, x, y, drop = 0 } = portrait ? words[k].tall : { size: 1, x: words[k].x ?? 0, y: words[k].y };
        // Sur tablette, l'angle se resserre : le mot descend pour garder ses accents dans le cadre.
        word.mesh.scale.setScalar(size); word.mesh.position.x = x; word.mesh.position.y = y - drop * Math.max(0, camera.aspect - 0.46);
      });
      figures.forEach((f, i) => {
        const [x, z, turn] = spots(t, i, portrait), step = shared.uTime.value * 5.4 + i * 1.7, walking = span(t, 3.5, 3.9) * (1 - span(t, 4.25, 4.6)) * (calm ? 0 : 1);
        const v = dt > 0 ? Math.hypot(x - f.was.x, z - f.was.z) / dt : 0; f.speed += (Math.min(v, 2.5) - f.speed) * (1 - Math.exp(-4 * dt)); f.was.set(x, 0, z);
        f.root.position.set(x, 0.014 * Math.abs(Math.sin(step / 2)) * walking, z);
        f.root.rotation.set(0, turn + (1 - walking) * 0.14 * Math.sin(shared.uTime.value * 0.3 + i * 1.3), 0.012 * Math.sin(step / 2) * walking);
        f.silk.uniforms.uMove.value.set(0.05 * Math.sin(step / 2 - 0.7) * walking, -0.05 * f.speed, 3, 0);
        // Teinture : le front part du sol et gagne le décolleté.
        const rise = mix(-0.15, 1.75, span(t, 2.52 + i * 0.022, 2.88 + i * 0.022));
        const u = f.silk.uniforms; u.uBaste.value = span(t, 1.7, 2.1);
        if (f.next) {
          if (f.tide === 0) { f.silk.material.color.set(f.dye).multiplyScalar(mix(0.74, 1, dark)); u.uDye.value.set(f.next).multiplyScalar(mix(0.74, 1, dark)); }
          f.tide = Math.min(1, f.tide + dt / 1.3); u.uTide.value.x = mix(-0.15, 1.75, smooth(f.tide));
          f.felt.color.lerpColors(new Color(f.dye), new Color(f.next), span(f.tide, 0.7, 1));
          if (f.tide >= 1) { f.dye = f.next; f.next = null; }
        } else {
          f.silk.material.color.set(TOILE); u.uDye.value.set(f.dye).multiplyScalar(mix(0.74, 1, dark)); u.uTide.value.x = rise;
          f.felt.color.set(TOILE).lerp(new Color(f.dye), span(rise, 1.2, 1.7));
        }
        f.felt.emissive.copy(f.felt.color).multiplyScalar(mix(0.34, 0.03, dark));
        f.silk.material.sheenColor.set('#555555').lerp(u.uDye.value, 0.2 * span(rise, 0.4, 1.4)); f.silk.material.roughness = mix(0.56, 0.45, span(rise, 0.3, 1.4));
        if (f.reflection) { f.reflection.position.set(x, -f.root.position.y, z); f.reflection.rotation.set(0, f.root.rotation.y, -f.root.rotation.z); }
      });
    },
  };
}
