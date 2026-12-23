// La septième robe : un buste d'atelier nu, sa crinoline dessinée d'un seul fil, sous un faisceau. C'est la place du visiteur.
import { AdditiveBlending, CylinderGeometry, Group, LatheGeometry, Mesh, MeshPhysicalMaterial, ShaderMaterial, Vector2 } from 'three';
import { createThread } from './aiguille.js';
import { createFigure } from './figure.js';

const WAIST = 1.03, FOOT = 0.03, HOOPS = 9, BELT = 5, STEPS = 24;
// Rayon de la cage selon la hauteur, de l'ourlet à la taille.
const CAGE = [[0.03, 0.86], [0.3, 0.78], [0.6, 0.62], [0.82, 0.42], [0.96, 0.22], [1.03, 0.132]];

/** @param {number} y @returns {number} rayon de la cage à cette hauteur */
export function cageAt(y) {
  const i = Math.max(1, CAGE.findIndex(([h]) => h >= y)), [y1, r1] = y > WAIST ? CAGE.at(-1) : CAGE[i], [y0, r0] = CAGE[i - 1];
  return y > WAIST ? r1 : r0 + (r1 - r0) * Math.min(1, Math.max(0, (y - y0) / (y1 - y0)));
}

// Le fil monte en cerceaux, puis fait plusieurs tours serrés à la taille.
const wound = () => Array.from({ length: (HOOPS + BELT) * STEPS + 1 }, (_, i) => {
  const turn = i / STEPS, y = turn < HOOPS ? FOOT + (WAIST - 0.02 - FOOT) * (turn / HOOPS) : WAIST - 0.02 + 0.045 * ((turn - HOOPS) / BELT), r = cageAt(y), a = turn * 2 * Math.PI;
  return [Math.sin(a) * r, y, Math.cos(a) * r * (0.8 + 0.12 * Math.min(1, r / 0.5))];
});

function beam() {
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: 2, uniforms: { uPower: { value: 0 } },
    vertexShader: 'varying vec3 vN, vV; varying float vY; void main(){ vY = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying vec3 vN, vV; varying float vY; uniform float uPower; void main(){ float edge = pow(abs(dot(normalize(vN), normalize(vV))), 2.2); gl_FragColor = vec4(vec3(1., .86, .78), 1.) * edge * uPower * (.045 + .16 * vY * vY); }',
  });
  const mesh = new Mesh(new CylinderGeometry(0.12, 1.5, 7, 64, 1, true).translate(0, 3.5, 0), material);
  mesh.renderOrder = 5; mesh.frustumCulled = false;
  return { mesh, power: material.uniforms.uPower };
}

// Pied tourné et pommeau du buste, comme chez les couturières.
function stand() {
  const brass = new MeshPhysicalMaterial({ color: '#d9a066', metalness: 1, roughness: 0.28, envMapIntensity: 3 });
  const turned = (profile) => { const m = new Mesh(new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), 40), brass); m.castShadow = true; return m; };
  return [turned([[0, 0.03], [0.17, 0.028], [0.175, 0.015], [0.17, 0]].reverse()), turned([[0.013, 0.02], [0.013, 0.7], [0.03, 0.72], [0.12, 0.745], [0.12, 0.755]]), turned([[0.046, 1.555], [0.05, 1.565], [0.03, 1.58], [0.016, 1.6], [0.024, 1.62], [0.02, 1.64], [0, 1.648]])];
}

export function createCrinoline({ small = false } = {}) {
  const root = new Group(), thread = createThread(wound(), { radius: 0.0085, color: '#d8061a', segments: small ? 900 : 1500, glow: 0.75 }), light = beam();
  const bust = createFigure({ columns: 24, rows: 24, arms: false, head: false, skin: { color: '#efe6da', roughness: 0.7 }, silk: {} });
  bust.gown.visible = false; thread.mesh.castShadow = false;
  root.add(bust.root, ...stand(), thread.mesh, light.mesh);
  return {
    root,
    /** @param {{ drawn: number, power: number }} now part de fil déroulée, force du faisceau */
    update({ drawn, power }) { root.visible = power > 0.001; thread.reach = drawn; light.power.value = power; },
  };
}
