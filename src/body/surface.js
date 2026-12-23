// Matière du mannequin : ses finitions de vitrine, et ce qui s'efface sous la tenue.
import { Color, MeshPhysicalMaterial, Vector2 } from 'three';
import { MANNEQUINS } from '../config.js';
import { level } from './proportions.js';
import { restPos } from './skeleton.js';

// Haut des chaussettes et ligne de taille sur le corps réel.
const COLLAR = 0.12; // col de la chaussure : dedans, la chaussette perd son épaisseur, sinon elle perce le cuir
export const SOCK_TOP = level(0.4315);
const WAIST_JOINT = level(1.15), NAPE = [level(1.455), level(1.475)], CHEST = [level(1.40), level(1.43)];
// Au-delà de ces largeurs, un point du corps au repos appartient au bras.
const ARM = { high: 0.172, low: 0.24, from: 1.1 };
const SHOULDER = restPos('armL'), ELBOW = restPos('foreL');
const REACH = Math.hypot(ELBOW[0] - SHOULDER[0], ELBOW[1] - SHOULDER[1]), AXIS = [(ELBOW[0] - SHOULDER[0]) / REACH, (ELBOW[1] - SHOULDER[1]) / REACH];

/** Distance le long du bras depuis l'épaule, ou -1 hors du bras. @param {number[]} p point du corps au repos @returns {number} */
export function armReach([x, y]) {
  const wide = Math.abs(x);
  return wide > (y > ARM.from ? ARM.high : ARM.low) ? Math.max(0, (wide - SHOULDER[0]) * AXIS[0] + (y - SHOULDER[1]) * AXIS[1]) : -1;
}

// Ce qui est porté dessous recule le long du regard : même place à l'écran, mais toujours derrière le tissu.
// Sous une jupe, la jambe recule moins : par l'ouverture du bas, elle ne doit pas passer derrière le dos de la jupe.
// En haut de la cuisse, qu'aucun ourlet ne découvre, elle recule plus que la jupe elle-même sous le haut (voir COVERED, garment.js).
const LEGS = { share: 0.3, from: 0.16, full: 0.24, thigh: 0.7, high: [0.7, 0.8] };
/** Peau laissée au-dessus de l'ourlet d'un haut court, qui se soulève quand le mannequin marche. */
export const UNDER_CROP = 0.025;
const UNDER = 0.07, EDGE = 0.3; // EDGE : part de ce recul au bord d'une manche, où la peau reste visible par l'ouverture
export const behind = (amount) => `#include <project_vertex>
mvPosition.xyz *= 1.0 + ${UNDER.toFixed(2)} * (${amount}) / length(mvPosition.xyz); gl_Position = projectionMatrix * mvPosition;`;

const f = (v) => v.toFixed(4);
const WEAVE = `#include <color_fragment>
  float across = mix(vRest.z, vRest.x, smoothstep(0.35, 0.65, abs(vRestN.z)));
  float pixel = max(length(vec2(dFdx(across), dFdy(across))), length(vec2(dFdx(vRest.y), dFdy(vRest.y))));
  float threads = sin(across * 2600.0) * sin(vRest.y * 2600.0) * 0.5 + sin(vRest.y * 610.0 + sin(across * 90.0)) * 0.22;
  diffuseColor.rgb *= 1.0 + uWeave * threads * 0.16 * (1.0 - smoothstep(0.0004, 0.0022, pixel));`;

// `from` : attribut qui donne la place d'un point sur le corps de base. Le corps change de silhouette, ses masques non.
function weave(shader, uWeave, from = 'position') {
  Object.assign(shader.uniforms, { uWeave });
  shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${from === 'rest' ? 'attribute vec3 rest; ' : ''}varying vec3 vRest, vRestN;`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvRest = ${from}; vRestN = normal;`);
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest, vRestN; uniform float uWeave;').replace('#include <color_fragment>', WEAVE);
}

function mask(shader, uniforms) {
  Object.assign(shader.uniforms, uniforms);
  const shared = `uniform float uSleeve, uCuff, uShut, uScoop, uCrop, uSockOn, uTop, uOpen, uSkirt; uniform vec2 uTuck;
    float hemAt(vec3 p) { return uTuck.x + uTuck.y * min(1.0, p.x * p.x * 25.0); }
    float reachOf(vec3 p) { float wide = abs(p.x); return wide > (p.y > ${f(ARM.from)} ? ${f(ARM.high)} : ${f(ARM.low)}) ? max(0.0, dot(vec2(wide, p.y) - vec2(${f(SHOULDER[0])}, ${f(SHOULDER[1])}), vec2(${f(AXIS[0])}, ${f(AXIS[1])}))) : -1.0; }`;
  shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${shared}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed += objectNormal * smoothstep(${f(SOCK_TOP + 0.0055)}, ${f(SOCK_TOP - 0.0065)}, rest.y) * smoothstep(${f(COLLAR - 0.03)}, ${f(COLLAR)}, rest.y) * 0.004 * uSockOn;`)
    .replace('#include <project_vertex>', behind(`reachOf(rest) >= 0.0 ? max(1.0 - smoothstep(uSleeve - 0.03, uSleeve, reachOf(rest)), ${f(EDGE)} * (1.0 - smoothstep(uCuff - 0.012, uCuff, reachOf(rest)))) : rest.y < uTuck.x - 0.1 ? uSkirt * mix(${f(LEGS.share)}, ${f(LEGS.thigh)}, smoothstep(${f(LEGS.high[0])}, ${f(LEGS.high[1])}, rest.y)) * smoothstep(${f(LEGS.from)}, ${f(LEGS.full)}, rest.y) : (1.0 - uCrop * (1.0 - smoothstep(0.0, ${f(UNDER_CROP)}, rest.y - hemAt(rest)))) * (1.0 - smoothstep(uTop - 0.01, uTop, rest.y)) * max(max(1.0 - smoothstep(uOpen - 0.03, uOpen - 0.01, rest.y), max(smoothstep(0.1, 0.13, abs(rest.x)), max(uShut, smoothstep(0.045, 0.07, abs(rest.x))) * (1.0 - smoothstep(${f(CHEST[0])}, ${f(CHEST[1])}, rest.y + 0.88 * uScoop * max(0.0, 1.0 - 120.0 * rest.x * rest.x))))), step(rest.z, 0.0) * (1.0 - smoothstep(${f(NAPE[0])}, ${f(NAPE[1])}, rest.y)))`));
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${shared}\nuniform float uReveal, uBare, uWaist, uWide; uniform vec3 uSock;`)
    .replace('#include <color_fragment>', `float reach = reachOf(vRest); bool woven = vRest.y < uReveal - 0.03;
      if (reach >= 0.0) { if (reach < uSleeve && woven) discard; }
      else if (vRest.y > uTop && abs(vRest.x) > uWide) { if (woven) discard; }
      else if (vRest.y > uBare && vRest.y < uTop) {
        // Le bas cache toujours sa part. Le haut, seulement là où il est déjà tissé : sinon le ventre disparaît avant lui.
        if (vRest.y < uWaist) discard;
        // Un haut court laisse voir la taille, jusqu'un peu au-dessus de son ourlet.
        bool shown = uCrop > 0.5 && vRest.y < hemAt(vRest) + ${f(UNDER_CROP)};
        if (woven && !shown && (uTop < 5.0 || abs(vRest.x) > 0.1 || vRest.y < hemAt(vRest) + 0.085)) discard;
      }
      #include <color_fragment>`)
    .replace('#include <roughnessmap_fragment>', `float sockMask = smoothstep(${f(SOCK_TOP)}, ${f(SOCK_TOP - 0.001)}, vRest.y) * uSockOn;
      float rib = vRest.y > ${f(SOCK_TOP - 0.0315)} ? 0.94 + 0.06 * step(0.5, fract(vRest.y * 110.0)) : 1.0;
      float thin = max(0.0010, 0.8 * fwidth(vRest.y)); // jamais plus fin qu'un pixel : la ligne resterait en pointillé
      float joint = (1.0 - smoothstep(0.35 * thin, thin, abs(vRest.y - ${f(WAIST_JOINT)}))) * step(reach, -0.5);
      diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.55 * joint), uSock * rib, sockMask);
      float roughnessFactor = mix(roughness, 0.95, sockMask);`)
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * (1.0 - sockMask);');
}

/** Finition par identifiant ; la première sert de repli. @param {string} id */
export const finishOf = (id) => MANNEQUINS.find((m) => m.id === id) ?? MANNEQUINS[0];

/**
 * Matières du corps. `body` s'efface sous la tenue ; `limb` (mains, poignets) reste toujours visible.
 * @returns {{ body: MeshPhysicalMaterial, limb: MeshPhysicalMaterial, uniforms: object, setFinish: (id: string) => void }}
 */
export function createBodySurface(cover) {
  const uniforms = {
    uSock: { value: new Color('#ffffff') }, uSockOn: { value: 1 }, uBare: { value: cover.legs }, uWaist: { value: cover.waist }, uTop: { value: cover.top }, uWide: { value: cover.wide }, uSleeve: { value: cover.sleeve }, uCuff: { value: cover.cuff }, uShut: { value: Number(cover.shut) }, uScoop: { value: cover.scoop }, uCrop: { value: Number(cover.crop) }, uOpen: { value: level(cover.open) }, uSkirt: { value: Number(cover.skirt) }, uTuck: { value: new Vector2(...cover.hem) }, uReveal: { value: 2 },
  };
  const uWeave = { value: 0 }, body = new MeshPhysicalMaterial(), limb = new MeshPhysicalMaterial();
  body.onBeforeCompile = (shader) => { weave(shader, uWeave, 'rest'); mask(shader, uniforms); };
  limb.onBeforeCompile = (shader) => weave(shader, uWeave);
  body.customProgramCacheKey = () => 'mannequin-corps'; limb.customProgramCacheKey = () => 'mannequin-mains';
  const setFinish = (id) => {
    const { hex, rough, metal = 0, coat = 0, sheen = 0, shine = 1, thread = 0 } = finishOf(id);
    [body, limb].forEach((m) => {
      m.color.set(hex); m.sheenColor.set(hex);
      Object.assign(m, { roughness: rough, metalness: metal, clearcoat: coat, clearcoatRoughness: 0.08, sheen, sheenRoughness: 0.7, envMapIntensity: shine });
    });
    uWeave.value = thread;
  };
  setFinish(MANNEQUINS[0].id);
  return { body, limb, uniforms, setFinish };
}
