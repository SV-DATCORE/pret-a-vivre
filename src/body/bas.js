// Matière des bas : un sergé tissé dans Blender, posé sur le patron en mètres, et les coutures tailleur.
import { DoubleSide, MeshPhysicalMaterial, Vector2 } from 'three';
import { weaveNormals, weaveTexture } from '../garment/fabric.js';
import { RELIEF, SEWING } from './coutures.js';
import { behind } from './surface.js';

const TILE = 0.009; // côté d'une tuile de sergé, en mètres
const onPattern = (texture, wide = 1, high = 1) => { texture.repeat.set(wide / TILE, high / TILE); return texture; };

/** Relief du sergé pour une matière standard. `wide`, `high` : ce que couvre l'image du bas, en mètres. */
export const twillNormals = ({ wide, high } = {}) => onPattern(weaveNormals('serge'), wide, high);

const TWILL = `
  vec4 twill = texture2D(normalMap, vNormalMapUv);
  vec3 mapN = vec3((twill.rg * 2.0 - 1.0) * normalScale, 1.0);
  normal = normalize(tbn * mapN);
${RELIEF}`;

/** @param {{ uTuck: object, uCrop: object, uReveal: object }} uniforms ce que le haut cache du bas, partagé avec le corps ; rien s'il est court */
export function createCloth(uniforms) {
  const cloth = new MeshPhysicalMaterial({
    color: '#1b2a4a', side: DoubleSide, roughness: 0.87, specularIntensity: 0.24, sheen: 0.40, sheenRoughness: 0.62,
    normalMap: onPattern(weaveTexture('serge').clone()), normalScale: new Vector2(0.32, 0.32),
  });
  const trousersOn = { value: 1 };
  // Sous le haut, le bas s'efface vers l'intérieur : il ne doit jamais percer le tissu simulé. Tant que le haut n'est pas tissé, il reste entier.
  cloth.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTuck: uniforms.uTuck, uCrop: uniforms.uCrop, uReveal: uniforms.uReveal, uTrousers: trousersOn });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uTuck; uniform float uReveal, uCrop; attribute vec3 trace, rest; varying float vOver, vLeft; varying vec3 vTrace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTrace = trace; vLeft = rest.x; vOver = mix(-1.0, rest.y - uCrop - uTuck.x - uTuck.y * min(1.0, rest.x * rest.x * 25.0), smoothstep(-0.01, 0.03, uReveal - rest.y)); transformed -= objectNormal * smoothstep(-0.004, 0.034, vOver) * 0.034;')
      .replace('#include <project_vertex>', behind('smoothstep(-0.075, -0.035, vOver)'));
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uTrousers; varying float vOver, vLeft; varying vec3 vTrace; vec2 gSewn = vec2(0.0);\n${SEWING}`)
      .replace('#include <color_fragment>', `if (vOver > 0.1) discard;
        gSewn = sewingLines(vNormalMapUv * ${TILE}, vTrace, step(0.0, vLeft), uTrousers);
        diffuseColor.rgb *= (1.0 + (texture2D(normalMap, vNormalMapUv).b - 0.58) * 0.22) * (1.0 - gSewn.x);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness + gSewn.x * 0.12, 0.45, 1.0);')
      .replace('#include <normal_fragment_maps>', TWILL);
  };
  return { cloth, trousersOn };
}
