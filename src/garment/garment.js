// Vêtement porté : simulation, matière, plis, logos posés et effet de tissage.
import {
  BufferAttribute, BufferGeometry, Color, DataTexture, DoubleSide, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshPhysicalMaterial,
  SkinnedMesh, Sphere, Vector2, Vector3, Vector4,
} from 'three';
import { behind } from '../body/surface.js';
import { redraw, toGeometry } from '../body/mannequin.js';
import { BONE_INDEX, HITS } from '../body/skeleton.js';
import { posed, resting, shod, snug, volumes } from '../body/volumes.js';
import { applyWeave, fitPattern, weaveOf } from './tailoring.js';
import { createCloth, depths } from './cloth.js';
import { HAUT, hitsOf, REGION, SIZE } from './atlas.js';
import { MAX_LOGOS, regionAt } from './design.js';
import { stretchAt } from './etirement.js';
import { clothCollar } from './coupon.js';
import { baseTexture, collarApart, collarTone, detailNormals, paintBase, patternEdges, reseam, seamNormals, weaveTexture } from './fabric.js';
import { lasting, layered, openButtons, pressCollar, sinkAt, underLapel } from './couches.js';
import { createStride, sampled } from './enjambee.js';
import { handOf } from './tombes.js';
import { createLapel, lapelOn, ribOn } from './col-veste.js';
import { buttonOf, createFinery } from './parure.js';
import { coarsestOf, isDrapedType, layoutOf, modelOf, ownRetouch, ownTrims, vesteOf, WAIST } from './models.js';

const NO_BUTTONS = new Uint32Array(0);
export const FRAME = 0.57; // demi-côté du cadre de sélection, en part de la largeur du logo
const VERTEX_HEAD = '#include <common>\nattribute vec3 rest; attribute float fold, under; uniform float uRecede; varying vec3 vRest; varying float vFold;';
// Sous la taille, un tissu couvert s'affiche toujours derrière l'autre, dès l'approche du bord : ni l'arête d'un pli, ni une cuisse qui se lève ne traversent l'ourlet.
// Au-dessus, seulement sous les bras et loin de tout bord : devant, l'encolure de la veste laisse voir le haut, qui doit rester à sa place. Une manche ne recule pas : par la manchette, elle passerait derrière celle de la veste.
const COVERED = 'smoothstep(-0.03, -0.01, under) * max(1.0 - smoothstep(1.05, 1.12, rest.y), max(smoothstep(0.13, 0.17, abs(rest.x)), smoothstep(0.03, 0.06, under))) * (1.0 - smoothstep(0.24, 0.28, abs(rest.x))) * uRecede';
const KNEE = 0.62, CALF = 0.46; // sous le genou, une robe allongée doit aussi éviter le mollet
const GRAZE = 0.1, LOW = 0.3; // ourlet plus bas que le cou-de-pied ; hauteur au repos au-dessus de laquelle un point n'atteint jamais le soulier
const RECEDE = { bas: 0.45, haut: 0.12 }; // sous une veste, le haut recule moins que le bas : il reste devant lui
const float = (v) => v.toFixed(5);
// Numéro de la pièce du patron sous un point, comme `layout.find` : un logo ne déborde jamais sur la pièce voisine.
const pieceOf = ({ pieces }) => `int pieceOf(vec2 uv) {
${pieces.map(({ box: [u0, v0, u1, v1] }, i) => `  if (uv.x >= ${float(u0)} && uv.x < ${float(u1)} && uv.y >= ${float(v0)} && uv.y < ${float(v1)}) return ${i};`).join('\n')}
  return -1;
}`;
const fragmentHead = (layout) => `#include <common>
varying vec3 vRest;
varying float vFold;
uniform sampler2D uLogo, uLogoNormal, uDetail;
uniform vec4 uDecal[${MAX_LOGOS}]; uniform vec2 uDecalFit[${MAX_LOGOS}];
uniform float uDecalOn[${MAX_LOGOS}], uWaist, uReveal, uLogoRough, uDetailScale, uDetailAmp, uPicked;
uniform float uWeaveGrain, uRoughVar, uFoldAmp, uTinted; uniform vec3 uTint;
${pieceOf(layout)}
vec3 gLogoN = vec3(0.0, 0.0, 1.0); float gLogoA = 0.0;
vec4 gWeave = vec4(0.5, 0.5, 0.58, 0.5); float gFoldAO = 0.0;`;
const reveal = ({ size, trunk }) => `
  float above = vRest.y - uReveal;
  if (above > 0.0 || (vRest.y < uWaist && abs(vRest.x) < ${trunk.toFixed(2)})) discard;
  float yarn = fract(vMapUv.y * ${(size / 0.011).toFixed(1)});
  if (above > -0.16 && abs(yarn - 0.5) * 2.0 > -above / 0.16 + 0.16) discard;
`;
// Chaque logo : centre, largeur, angle et étirement du tissu dessous. Le logo choisi est entouré d'un fil de bâti.
const decals = ({ size: sheet, trunk }) => `
  gWeave = texture2D(uDetail, vMapUv * uDetailScale);
  // La tuile dit où passe la seconde couleur : une trame écrue, une laine chinée, une doublure.
  diffuseColor.rgb = mix(diffuseColor.rgb, uTint, gWeave.a * uTinted);
  for (int i = 0; i < ${MAX_LOGOS}; i++) {
    float size = uDecal[i].z, ca = cos(uDecal[i].w), sa = sin(uDecal[i].w);
    vec2 d = (vMapUv - uDecal[i].xy) * uDecalFit[i] / size, q = vec2(d.x * ca - d.y * sa, d.x * sa + d.y * ca) + 0.5;
    vec2 gx = dFdx(q), gy = dFdy(q), e = abs(q - 0.5);
    if (uDecalOn[i] < 0.01 || pieceOf(vMapUv) != pieceOf(uDecal[i].xy)) continue;
    float metres = size * ${sheet.toFixed(3)}, rim = abs(max(e.x, e.y) - ${FRAME.toFixed(3)}), px = max(length(gx), length(gy));
    if (float(i) == uPicked && rim < max(0.0009 / metres, px * 0.9)) {
      float thread = step(0.5, fract((e.x > e.y ? q.y : q.x) * metres / 0.016));
      diffuseColor.rgb = mix(vec3(0.004, 0.018, 0.043), vec3(0.94, 0.9, 0.84), thread);
    }
    if (max(e.x, e.y) > 0.5) continue;
    vec4 c = textureGrad(uLogo, q, gx, gy) * uDecalOn[i];
    diffuseColor.rgb = diffuseColor.rgb * (1.0 - c.a) + c.rgb;
    vec4 ln = textureGrad(uLogoNormal, q, gx, gy);
    vec3 turned = ln.rgb / max(ln.a, 0.05) * 2.0 - 1.0;
    turned.xy = vec2(turned.x * ca + turned.y * sa, turned.y * ca - turned.x * sa);
    gLogoN = mix(gLogoN, turned, c.a);
    gLogoA = max(gLogoA, c.a);
  }
  // Fond des plis dans l'ombre, et contact avec la ceinture quand le haut est rentré.
  float overBelt = max(0.0, vRest.y - uWaist);
  float tuckContact = step(0.5, uWaist) * step(abs(vRest.x), ${trunk.toFixed(2)}) * exp(-max(0.0, overBelt - 0.015) / 0.025) * smoothstep(0.0, 0.016, overBelt);
  gFoldAO = clamp(vFold * 0.80 * uFoldAmp + tuckContact * 0.44, 0.0, 1.0);
  float weaveShade = 1.0 + (gWeave.b - 0.58) * uWeaveGrain * 2.0 * (1.0 - gLogoA);
  vec3 bounce = mix(vec3(1.0), clamp(diffuseColor.rgb * 0.45 + 0.55, 0.0, 1.0), gFoldAO * 0.45);
  diffuseColor.rgb *= weaveShade * mix(1.0, 0.85, gFoldAO) * bounce;
`;
const ROUGHNESS = `
  float roughMod = (0.58 - gWeave.b) * 1.2 * uRoughVar + gFoldAO * 0.08; // le dessus d'un fil est plus lisse que son creux
  float roughnessFactor = mix(clamp(roughness + roughMod, 0.20, 1.0), uLogoRough, gLogoA);
`;
const METAL = 'float metalnessFactor = metalness * (1.0 - gLogoA);\n';
// Le duvet d'un tissu ne prend pas la lumière au fond d'un pli.
const SHEEN = '#include <lights_physical_fragment>\n#ifdef USE_SHEEN\n  material.sheenColor *= 1.0 - 0.9 * min(1.0, gFoldAO * 1.6);\n#endif';
const NORMALS = `
  vec3 mapN = texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0;
  mapN.xy *= normalScale;
  mapN.xy += (gWeave.rg * 2.0 - 1.0) * uDetailAmp * (1.0 - gLogoA);
  mapN = mix(mapN, gLogoN, gLogoA);
  normal = normalize(tbn * mapN);
`;

export const createUniforms = (type) => ({
  uLogo: { value: null }, uLogoNormal: { value: null }, uDetail: { value: detailNormals(type) },
  uDecal: { value: Array.from({ length: MAX_LOGOS }, () => new Vector4(0, 0, 1, 0)) }, uDecalOn: { value: new Array(MAX_LOGOS).fill(0) }, uDecalFit: { value: Array.from({ length: MAX_LOGOS }, () => new Vector2(1, 1)) },
  uRecede: { value: isDrapedType(type) ? RECEDE.bas : RECEDE.haut }, uWaist: { value: 0 }, uReveal: { value: 2 }, uPicked: { value: -1 }, uLogoRough: { value: 0.42 },
  uDetailScale: { value: layoutOf(type).size / weaveOf({ type }).tile }, uDetailAmp: { value: weaveOf({ type }).bump },
  uWeaveGrain: { value: 0.05 }, uRoughVar: { value: 0.07 }, uFoldAmp: { value: 1.0 }, uTint: { value: new Color('#ffffff') }, uTinted: { value: 0 },
});

export function createMaterial(uniforms, layout = HAUT) {
  const material = new MeshPhysicalMaterial({
    side: DoubleSide, roughness: 0.82, specularIntensity: 0.25, sheen: 0.42, sheenRoughness: 0.58, normalScale: new Vector2(0.92, 0.92),
  });
  // Le programme dépend du patron : sans cette clé, three.js réutiliserait celui d'une autre feuille.
  material.customProgramCacheKey = () => JSON.stringify([layout.size, layout.trunk, layout.pieces.map((p) => p.box)]);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERTEX_HEAD)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = rest; vFold = fold;')
      .replace('#include <project_vertex>', behind(COVERED));
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', fragmentHead(layout))
      .replace('#include <map_fragment>', `${reveal(layout)}\n#include <map_fragment>\n${decals(layout)}`)
      .replace('#include <roughnessmap_fragment>', ROUGHNESS)
      .replace('#include <metalnessmap_fragment>', METAL)
      .replace('#include <lights_physical_fragment>', SHEEN)
      .replace('#include <normal_fragment_maps>', NORMALS);
  };
  return material;
}

const pixel = (...rgb) => Object.assign(new DataTexture(new Uint8Array([...rgb, 255]), 1, 1), { needsUpdate: true });
// Le col de la chemise porte des logos comme le reste du tissu ; le bord-côte du maillot reste uni.
export function createCollarMaterial(type, uniforms) {
  if (!modelOf(type)?.collar && !modelOf(type)?.lapel) return new MeshPhysicalMaterial({ side: DoubleSide, roughness: 0.86, specularIntensity: 0.24, sheen: 0.38, sheenRoughness: 0.6 });
  const material = Object.assign(createMaterial(uniforms, layoutOf(type)), { map: pixel(255, 255, 255), normalMap: pixel(128, 128, 255) });
  return modelOf(type).lapel ? raised(material) : material;
}

const ABOVE = -0.13; // un revers est posé sur le devant et le suit (col-veste.js) : il passe toujours devant, de quelques millimètres
/** Rapproche la matière du revers du regard sans la déplacer à l'écran, et la fait tomber avec le devant. */
function raised(material) {
  const { onBeforeCompile, customProgramCacheKey } = material;
  return Object.assign(material, {
    onBeforeCompile(shader, renderer) { onBeforeCompile.call(this, shader, renderer); shader.vertexShader = `attribute vec3 fall;\n${shader.vertexShader.replace('#include <project_vertex>', `transformed += fall;\n${behind(ABOVE.toFixed(2))}`)}`; },
    customProgramCacheKey() { return `${customProgramCacheKey.call(this)}-revers`; },
  });
}

export function place(uniforms, placements, picked = -1, { size } = HAUT) {
  uniforms.uPicked.value = picked;
  uniforms.uDecal.value.forEach((v, i) => {
    const p = placements[i];
    if (p) v.set(p.at[0], p.at[1], p.width / size, ((p.angle ?? 0) * Math.PI) / 180);
    if (p) uniforms.uDecalFit.value[i].set(...(p.stretch ?? [1, 1]));
    uniforms.uDecalOn.value[i] = p ? p.on : 0;
  });
}

const SEAM_SLACK = 0.02; // les deux moitiés d'une manche laissent une fente d'un cheveu sur le patron
/** Triangle du patron qui contient un point (ou le touche presque), avec la position du point dans ce triangle. */
export function findFace({ uv, index, simTris = index }, [pu, pv]) {
  let best = null, margin = -SEAM_SLACK;
  for (let t = 0; t < simTris.length; t += 3) {
    const a = index[t], b = index[t + 1], c = index[t + 2], ax = uv[2 * a], ay = uv[2 * a + 1];
    const bx = uv[2 * b] - ax, by = uv[2 * b + 1] - ay, cx = uv[2 * c] - ax, cy = uv[2 * c + 1] - ay, det = bx * cy - cx * by;
    if (Math.abs(det) < 1e-12) continue;
    const s = ((pu - ax) * cy - cx * (pv - ay)) / det, r = (bx * (pv - ay) - (pu - ax) * by) / det, inside = Math.min(s, r, 1 - s - r);
    if (inside > margin) { best = { a, b, c, s, r, by, cy, det }; margin = inside; }
    if (inside >= 0) return best;
  }
  return best;
}

// Col cousu à l'encolure : il suit le squelette au lieu d'être simulé.
function createCollar(part, material, mannequin) {
  const geometry = toGeometry(part).setAttribute('rest', new BufferAttribute(part.position, 3))
    .setAttribute('fold', new BufferAttribute(new Float32Array(part.position.length / 3), 1)).setAttribute('under', new BufferAttribute(new Float32Array(part.position.length / 3), 1));
  const collar = new SkinnedMesh(geometry, material);
  collar.boundingSphere = new Sphere(new Vector3(), 50);
  collar.name = 'col';
  collar.castShadow = collar.receiveShadow = true;
  collar.frustumCulled = false;
  mannequin.root.add(collar);
  collar.bind(mannequin.skeleton, collar.matrixWorld.identity());
  return collar;
}

const KNEES = 0.7; // une pièce qui descend plus bas entoure les jambes en marche
const LEGS_FROM = 0.84; // au-dessous, une pièce qui entoure les jambes ne s'appuie plus sur le bas

/** Le col tel que cette tenue le porte sur cette silhouette. @param {object} cloth la pièce taillée (`fitPattern`), sur laquelle un revers est posé */
export const wornCollar = (part, design, silhouette, cloth) => {
  if (modelOf(design.type).lapel) return lapelOn(part, cloth, silhouette);
  // Une encolure descendue emmène son bord-côte : il reste cousu à elle, pas au cou.
  const worn = cloth.scooped ? ribOn(part, cloth, silhouette, cloth.scooped) : silhouette.worn(part);
  return vesteOf(design) ? pressCollar(part, worn) : worn;
};

/** Attache un col à d'autres os. Il garde ses propres tableaux : ceux du fichier servent encore à la pièce d'origine. */
function attach({ geometry }, name, array) {
  const now = geometry.attributes[name];
  if ((now.from ?? now.array) === array) return;
  if (now.from) { now.array.set(array); now.needsUpdate = true; now.from = array; } else geometry.setAttribute(name, Object.assign(new BufferAttribute(array.slice(), 4, now.normalized), { from: array }));
}

/** Pose le col sur une autre silhouette. */
export function dressCollar(collar, { position, normal, skinIndex, skinWeight }) {
  // Le bord-côte d'une encolure descendue s'attache aux os de son bord ; rendu à sa place, il retrouve les siens.
  if (skinIndex) { attach(collar, 'skinIndex', skinIndex); attach(collar, 'skinWeight', skinWeight); }
  if (collar.geometry.attributes.position.array === position) return;
  redraw(collar, 'position', position);
  if (normal) redraw(collar, 'normal', normal); else collar.geometry.computeVertexNormals();
}

/**
 * @param {string} type modèle du registre (models.js)
 * @param {object} geo pièce fabriquée par src/forge ; `collar`, `collarLine` et `buttons` peuvent manquer
 */
export function createGarment(type, geo, mannequin) {
  const layout = layoutOf(type), model = modelOf(type);
  const n = geo.position.length / 3;
  let { skinIndex, skinWeight } = geo, position = geo.position, slack = geo.slack, row = geo.buttons ?? NO_BUTTONS, staticFold = new Float32Array(n), fit = '', tailored = geo;
  let clothParams = weaveOf({ type }).cloth;
  // Un ourlet qui descend jusqu'au soulier bute aussi contre lui.
  const grazes = isDrapedType(type) && model.hem < GRAZE, zones = hitsOf(geo, layout), reaching = () => !model.shins && sewn.some((v, k) => k % 3 === 1 && v < CALF);
  const touching = () => (grazes ? zones.map((zone, i) => (sewn[3 * i + 1] < LOW ? zone | HITS.pieds : zone)) : reaching() ? zones.map((zone, i) => (zone & HITS.cuisses && sewn[3 * i + 1] < KNEE ? zone | HITS.mollets : zone)) : zones);
  const around = volumes(model), whole = volumes({ ...model, shins: true });
  let colliders = around, bodies = resting(colliders), sewn = position, groups = touching();
  // Une jupe entoure les deux jambes : sa place s'écarte d'elles à chaque pas.
  const encircles = () => (isDrapedType(type) ? !model.legs : Boolean(model.around) || reaching());
  let skirted = encircles();
  const strides = () => (skirted ? createStride(position, bodies, groups) : null), hipsAt = 16 * BONE_INDEX.hips;
  const simulate = () => createCloth({ position, tris: geo.simTris, slack, groups, inner: depths(position, bodies), params: clothParams, out: stride?.out, room: stride?.room });
  let stride = strides(), cloth = simulate(), beneath = null, laidOn = [], sewnOn = null;

  const count = geo.simIndex.length;
  const geometry = new BufferGeometry();
  const aPos = new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage);
  const aNor = new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage);
  const aFold = new BufferAttribute(new Float32Array(count), 1).setUsage(DynamicDrawUsage);
  // Place cousue de chaque point sur le corps de base, dans la coupe et le porté du moment : le nuanceur y lit la hauteur de la ceinture.
  const aRest = new BufferAttribute(new Float32Array(count * 3), 3);
  // Ce qu'un autre tissu cache de celui-ci : profondeur sous son bord, en mètres.
  const aUnder = new BufferAttribute(new Float32Array(count).fill(-1), 1);
  let sunk = new Float32Array(n), folded = new Float32Array(n); // de combien un point rentre sous une autre pièce, et sous le revers de la sienne
  const settle = () => { for (let i = 0; i < count; i++) aRest.array.set(sewn.subarray(geo.simIndex[i] * 3, geo.simIndex[i] * 3 + 3), i * 3); aRest.needsUpdate = true; };
  settle();
  geometry.setAttribute('position', aPos).setAttribute('normal', aNor).setAttribute('rest', aRest)
    .setAttribute('fold', aFold).setAttribute('under', aUnder).setAttribute('uv', new BufferAttribute(geo.uv.slice(), 2)); // sa propre copie : une retouche déplace les points sur la feuille
  geometry.setIndex(new BufferAttribute(geo.index, 1));

  const uniforms = createUniforms(type);
  const material = createMaterial(uniforms, layout);
  let edges = patternEdges(geo), hemmed = '{}', drafting = false;
  material.map = baseTexture();
  const asSewn = seamNormals(type, edges); // les pièces du portant montrent la même image : une retouche a la sienne
  material.normalMap = asSewn;
  const mesh = new Mesh(geometry, material);
  mesh.name = type;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  geometry.boundingSphere = new Sphere(new Vector3(), 50); // le tissu bouge : on garde une borne large pour le pointage

  const collarMaterial = createCollarMaterial(type, uniforms);
  const collar = geo.collar ? createCollar(geo.collar, collarMaterial, mannequin) : null, showCollar = (on) => { if (collar) collar.visible = on; }, lapel = collar && model.lapel ? createLapel(collar) : null;

  const buttonCount = row.length / 3;
  const finery = createFinery({ type, uniforms, size: layout.size }), original = buttonOf({ type, garniture: {} }), buttons = new InstancedMesh(original.geometry(), finery.matter(original.role), Math.max(1, buttonCount));
  let seen = row, buttoned = original.key, zipped = false;
  // Une fermeture devant prend la place des boutons.
  const fasten = (hidden) => { seen = openButtons(row, hidden); buttons.count = zipped ? 0 : seen.length / 3; };
  const button = (design) => {
    const { key, role, color, geometry: shape } = buttonOf(design, Boolean(model.lapel));
    zipped = ownTrims(design).fermeture === 'devant'; fasten(concealed);
    if (key !== buttoned) { buttoned = key; buttons.geometry.dispose(); buttons.geometry = shape(); }
    buttons.material = finery.matter(role); if (color) buttons.material.color.set(color);
  };
  let concealed = null; // ce qu'une autre pièce cache de celle-ci
  fasten(null);
  buttons.frustumCulled = false;
  buttons.castShadow = true;
  const group = new Group();
  group.add(mesh, buttons, finery.group);

  const m = new Float32Array(16 * mannequin.bones.length), mat = new Matrix4();
  const skinTargets = (cols) => {
    mannequin.bones.forEach((bone, i) => { mat.multiplyMatrices(bone.matrixWorld, mannequin.skeleton.boneInverses[i]); mat.toArray(m, i * 16); });
    for (let i = 0; i < n; i++) {
      const x = position[3 * i], y = position[3 * i + 1], z = position[3 * i + 2];
      let gx = 0, gy = 0, gz = 0;
      for (let k = 0; k < 4; k++) {
        const w = skinWeight[4 * i + k] / 255;
        if (!w) break;
        const o = skinIndex[4 * i + k] * 16;
        gx += w * (m[o] * x + m[o + 4] * y + m[o + 8] * z + m[o + 12]); gy += w * (m[o + 1] * x + m[o + 5] * y + m[o + 9] * z + m[o + 13]); gz += w * (m[o + 2] * x + m[o + 6] * y + m[o + 10] * z + m[o + 14]);
      }
      cloth.goal[3 * i] = gx; cloth.goal[3 * i + 1] = gy; cloth.goal[3 * i + 2] = gz;
    }
    if (sewnOn) follow(sewnOn);
    stride?.clear(cloth.goal, m.subarray(hipsAt, hipsAt + 16), cols, beneath ?? sewnOn);
  };
  /** Amène au moment présent quelques points d'un bas cousu au corps. */
  const follow = ({ rest, skinIndex: bone, skinWeight: share, pos }) => {
    for (let p = 0, i = 0; p < rest.length; p += 3, i += 4) {
      let x = 0, y = 0, z = 0;
      for (let k = 0; k < 4; k++) { const w = share[i + k], o = bone[i + k] * 16; if (w) { x += w * (m[o] * rest[p] + m[o + 4] * rest[p + 1] + m[o + 8] * rest[p + 2] + m[o + 12]); y += w * (m[o + 1] * rest[p] + m[o + 5] * rest[p + 1] + m[o + 9] * rest[p + 2] + m[o + 13]); z += w * (m[o + 2] * rest[p] + m[o + 6] * rest[p + 1] + m[o + 10] * rest[p + 2] + m[o + 14]); } }
      pos[p] = x; pos[p + 1] = y; pos[p + 2] = z;
    }
  };
  const up = new Vector3(), nor = new Vector3(), side = new Vector3(), at = new Vector3(), turned = new Float64Array(9);
  // Le corps près d'un point du tissu a tourné de cela : un nœud tourne avec lui.
  const turnAt = (i) => {
    turned.fill(0);
    for (let k = 0; k < 4; k++) { const w = skinWeight[4 * i + k] / 255, o = skinIndex[4 * i + k] * 16; if (w) for (let c = 0; c < 9; c++) turned[c] += w * m[o + c + Math.floor(c / 3)]; }
    return turned;
  };
  let asleep = false; // hors de la vue : le tissu garde sa forme, sans être simulé
  let bend = null; // un geste qui emporte la pièce loin du corps (lumineuse/envol.js)
  const upload = () => {
    const { pos, normal, crease } = cloth, P = aPos.array, N = aNor.array, F = aFold.array;
    for (let i = 0; i < count; i++) {
      const si = geo.simIndex[i], s = si * 3, f = geo.offset[i] < 0 ? -1 : 1, o = geo.offset[i] - sunk[si] - folded[si], d = i * 3;
      for (let k = 0; k < 3; k++) { P[d + k] = pos[s + k] + normal[s + k] * o; N[d + k] = normal[s + k] * f; }
      F[i] = Math.min(1, staticFold[si] + crease[si] * 0.65);
    }
    bend?.(P, N);
    aPos.needsUpdate = aNor.needsUpdate = aFold.needsUpdate = true;
    for (let i = 0; i < buttons.count; i++) {
      const [a, b, c] = [0, 1, 2].map((k) => seen[3 * i + k] * 3);
      at.set(0, 0, 0); nor.set(0, 0, 0);
      for (const v of [a, b, c]) { at.x += pos[v] / 3; at.y += pos[v + 1] / 3; at.z += pos[v + 2] / 3; nor.x += normal[v]; nor.y += normal[v + 1]; nor.z += normal[v + 2]; }
      nor.normalize(); side.set(0, 1, 0).cross(nor).normalize(); up.crossVectors(nor, side);
      mat.makeBasis(side, up, nor).setPosition(at.addScaledVector(nor, 0.0022));
      buttons.setMatrixAt(i, mat);
    }
    buttons.instanceMatrix.needsUpdate = true;
    if (finery.pieces.length) finery.follow(cloth, sunk, turnAt);
    lapel?.fall(cloth);
  };

  const find = (point) => {
    if (regionAt(point, layout) !== REGION.collar) return findFace(tailored, point);
    const face = model.collar && collar ? findFace(tailored.collar, point) : null;
    return face && { ...face, collar: true };
  };
  // Un logo garde sa forme sur toutes les silhouettes : il connaît l'étirement du tissu à sa place.
  const stretched = (spot) => {
    const { silhouette } = mannequin, onCollar = geo.collar && regionAt(spot.at, layout) === REGION.collar;
    // Une toile importée a été retaillée : ses mesures à plat ne sont plus celles du vêtement.
    if (model.imported) return { ...spot, stretch: stretchAt(geo, null, position, spot, layout) };
    const flat = tailored.flat && tailored.uv.every((v, i) => v === geo.uv[i]) ? tailored.flat : sewn; // allongé sans changer de patron, le tissu s'est étiré
    if (flat === position) return spot;
    return { ...spot, stretch: onCollar ? stretchAt(geo.collar, geo.collar.position, silhouette.worn(geo.collar).position, spot, layout) : stretchAt(tailored, flat, position, spot, layout) };
  };
  // Le relief des coutures suit un ourlet déplacé. Le repeindre prend un quart de seconde : pendant qu'on tire une épingle, on attend qu'elle soit posée.
  const stitch = ({ long, manche, col }) => {
    const now = JSON.stringify({ long, manche, col });
    if (now === hemmed) return;
    hemmed = now; edges = patternEdges(tailored);
    if (material.normalMap === asSewn) material.normalMap = seamNormals(type, edges, manche); else reseam(material.normalMap, type, edges, manche);
  };
  return {
    type, layout, stretched, group, mesh, collar, lapel, buttons, finery, uniforms, material, collarMaterial,
    /** La pièce telle que Blender l'a cousue, et telle qu'elle est taillée et retouchée en ce moment. */
    geo, get tailored() { return tailored; }, get edges() { return edges; },
    /** Une épingle est tirée : le tissu suit, les coutures attendent. */
    get drafting() { return drafting; }, set drafting(on) { drafting = on; },
    /** Rangée, la pièce rend ses images, soit une soixantaine de mégaoctets : `setDesign` la repeint avant qu'on la revoie. */
    setVisible(v) {
      group.visible = v; showCollar(v);
      if (v) return;
      material.map.dispose(); material.normalMap.dispose();
      Object.assign(material.map.image, { width: 0, height: 0 });
    },
    setDesign(design) {
      uniforms.uWaist.value = design.port === 'rentre' ? WAIST : 0;
      clothParams = weaveOf(design).cloth;
      const { silhouette } = mannequin, cuts = ownRetouch(design), key = [design.coupe, design.port, handOf(design), silhouette.id, JSON.stringify(cuts)].join('-');
      if (fit !== key) {
        fit = key;
        const part = fitPattern(geo, design), { uv } = geometry.attributes;
        tailored = part;
        ({ position: sewn, slack, skinIndex, skinWeight, buttons: row = NO_BUTTONS, fold: staticFold } = part);
        uv.array.set(part.uv); uv.needsUpdate = true;
        groups = touching();
        position = silhouette.clothe(part);
        const low = reaching(); skirted = encircles();
        colliders = silhouette.volumes(low ? whole : around); if (model.shins || low) colliders = snug(colliders, mannequin.skin, silhouette.joint);
        if (grazes) colliders = [...colliders, ...shod(silhouette)];
        bodies = resting(colliders, silhouette.joint);
        fasten(null);
        settle();
        const before = cloth;
        stride = strides(); cloth = simulate();
        const cols = posed(colliders, mannequin.bones);
        skinTargets(cols);
        // Sous les épingles, le tissu continue son mouvement : l'image suivante achève de le poser.
        if (drafting) cloth.carry(before); else { cloth.reset(); for (let k = 0; k < 16; k++) cloth.step(1 / 60, cols); }
        upload();
      } else {
        cloth.setParams(clothParams);
      }
      button(design);
      // Sous les épingles, les garnitures suivent le tissu sans être recousues.
      if (!drafting && finery.sew(design, fit, { position, tris: geo.simTris, row })) { finery.sinkUnder(concealed); upload(); }
      if (!drafting) stitch(cuts);
      if (collar) dressCollar(collar, wornCollar(tailored.collar, design, silhouette, tailored));
      if (lapel?.hold(position)) { folded = underLapel(layered({ position, tris: geo.simTris }, { position: collar.geometry.attributes.position.array, tris: geo.collar.index }).hidden); upload(); }
      applyWeave({ material, collarMaterial, uniforms, detailFor: weaveTexture }, design); finery.dye(design, material);
      if (!material.map.image.width) Object.assign(material.map.image, { width: SIZE, height: SIZE });
      paintBase(material.map.image, design, geo.collarLine, edges);
      material.map.needsUpdate = true;
      collarMaterial.color = new Color(clothCollar(collarMaterial, design, collarApart(design)) ? '#ffffff' : collarTone(design));
    },
    setLogo({ color, normal, rough }) { uniforms.uLogo.value = color; uniforms.uLogoNormal.value = normal; uniforms.uLogoRough.value = rough; },
    find, cut: model.collar && collar ? [mesh, collar] : [mesh], // pièces où l'on peut poser un logo
    // Repère 3D (matrice) d'un point du patron : origine sur le tissu, X le long de la largeur, Z vers l'extérieur.
    locate(point, width = 1, angle = 0, face = find(point)) {
      if (!face) return null;
      const corner = (i) => (face.collar ? collar.getVertexPosition(i, new Vector3()).applyMatrix4(collar.matrixWorld) : new Vector3().fromBufferAttribute(aPos, i));
      const o = corner(face.a), e1 = corner(face.b).sub(o), e2 = corner(face.c).sub(o), a = (angle * Math.PI) / 180;
      const u = e1.clone().multiplyScalar(face.cy / face.det).addScaledVector(e2, -face.by / face.det).normalize();
      const n = e1.clone().cross(e2).normalize(), v = n.clone().cross(u);
      o.addScaledVector(e1, face.s).addScaledVector(e2, face.r).addScaledVector(n, 0.003);
      const x = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, -Math.sin(a)), y = n.clone().cross(x);
      return new Matrix4().makeBasis(x.multiplyScalar(width), y.multiplyScalar(width), n.multiplyScalar(width)).setPosition(o);
    },
    // `placements` : [{ at: [u, v], width (m), angle (degrés), on }], le logo est carré ; `picked` est encadré.
    setPlacements(placements, picked) { place(uniforms, placements.map(stretched), picked, layout); },
    setReveal(y) { uniforms.uReveal.value = y; const done = y > 1.6; mesh.castShadow = done; showCollar(group.visible && y > 1.47); buttons.visible = finery.group.visible = done; },
    reset() { skinTargets(posed(colliders, mannequin.bones)); cloth.reset(); upload(); },
    /** Déplace les points affichés, image après image, sans toucher au tissu simulé. @param {((position: Float32Array, normal: Float32Array) => void)|null} move */
    set bend(move) { bend = move; },
    /** Suspend le calcul du tissu tant qu'on ne voit pas la pièce tomber. @param {boolean} on */
    set asleep(on) { asleep = on; },
    /** Remet à l'écran le tissu là où il est simulé. */
    refresh() { upload(); },
    /** @param {number} dt @param {(x: number, z: number) => number} [ground] hauteur du sol, pour une pièce qui le touche @param {number} [passes] finesse du calcul (voir cloth.js) */
    step(dt, ground, passes) { if (asleep) { if (mesh.visible) upload(); return; } const cols = posed(colliders, mannequin.bones); skinTargets(cols); cloth.step(dt, cols, model.floor ? ground : null, passes); upload(); },
    /** Façon dont la pièce est taillée et posée en ce moment : change avec la coupe, le porté et le corps. */
    get fit() { return fit; },
    /** Le tissu à sa place au repos, sur la silhouette du moment. */
    get laid() { return { position, tris: geo.simTris }; },
    /** Pose la pièce sur d'autres, simulées elles aussi ; sans rien, l'en détache. @param {...object} inners @returns {{ hidden: Float32Array, press: Float32Array|null }[]} ce qu'elle cache de chacune, et ce qu'elle en plaque */
    layOver(...inners) {
      const pairs = inners.map((inner) => ({ below: inner.cloth, ...layered(inner.laid, { position, tris: geo.simTris }, { tight: Boolean(model.lapel) && !isDrapedType(inner.type) }) }));
      // Autour des jambes, l'enjambée écarte déjà la pièce : appuyée sur un pantalon qui part avec la jambe, elle se froisserait.
      beneath = inners.find((inner) => isDrapedType(inner.type))?.cloth ?? null;
      laidOn = inners.map((inner, k) => ({ inner, bind: pairs[k].bind, press: pairs[k].give }));
      const free = ({ inner, bind }) => (skirted && isDrapedType(inner.type) ? bind.map((j, i) => (position[3 * i + 1] < LEGS_FROM ? -1 : j)) : bind);
      laidOn.forEach((pair) => { pair.bind = free(pair); });
      this.relay();
      return pairs.map(({ hidden, press }) => ({ hidden, press }));
    },
    /** Contourne aussi un bas cousu au corps, pantalon droit ou short, qui n'est pas un tissu simulé. @param {{ position: Float32Array, skinIndex: ArrayLike<number>, skinWeight: ArrayLike<number> }|null} part */
    wrapOver(part) { sewnOn = part && skirted ? sampled(part, position) : null; },
    /** Se repose sur les mêmes pièces, point pour point, quand l'une vient d'être recoupée sous les épingles. */
    relay() { cloth.layOn(laidOn.map(({ inner, bind, press }) => ({ pos: inner.cloth.pos, normal: inner.cloth.normal, bind, press }))); if (beneath) beneath = laidOn.find(({ inner }) => isDrapedType(inner.type))?.inner.cloth ?? null; },
    /** Ce qu'une autre pièce cache de celle-ci et ce qu'elle en plaque, rendus par son `layOver`. @param {Float32Array|null} hidden @param {Float32Array|null} [press] */
    sinkUnder(hidden, press = null) {
      concealed = hidden; fasten(hidden); finery.sinkUnder(hidden);
      const deep = hidden && !isDrapedType(type) ? lasting(hidden, position) : hidden;
      sunk = Float32Array.from({ length: n }, (_, i) => Math.max(sinkAt(deep?.[i] ?? 0, position[3 * i + 1]), press?.[i] ?? 0));
      for (let i = 0; i < count; i++) aUnder.array[i] = deep?.[geo.simIndex[i]] ?? -1;
      aUnder.needsUpdate = true;
    },
    get cloth() { return cloth; },
    /** La pièce entoure-t-elle les deux jambes ? Robe, jupe ou manteau. */
    get swings() { return isDrapedType(type) ? !model.legs : model.hem < KNEES; },
    coarsest: coarsestOf(type),
    /** Rend la mémoire de la carte graphique : une tenue importée est refaite à chaque retouche. */
    dispose() {
      group.removeFromParent(); collar?.removeFromParent(); clothCollar(collarMaterial, null, true);
      [geometry, material.map, asSewn, material.normalMap, material, collarMaterial.map, collarMaterial.normalMap, collarMaterial, buttons.geometry, finery].forEach((x) => x?.dispose());
    },
  };
}
