// Vêtement porté : simulation, matière, plis, logos posés et effet de tissage.
import {
  BufferAttribute, BufferGeometry, Color, CylinderGeometry, DataTexture, DoubleSide, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshPhysicalMaterial,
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
import { baseTexture, collarTone, detailNormals, paintBase, patternEdges, seamNormals, weaveTexture } from './fabric.js';
import { lasting, layered, openButtons, pressCollar, sinkAt, underLapel } from './couches.js';
import { createStride } from './enjambee.js';
import { createLapel, lapelOn } from './col-veste.js';
import { buttonColor, coarsestOf, isDrapedType, layoutOf, modelOf, vesteOf, WAIST } from './models.js';

const NO_BUTTONS = new Uint32Array(0);
export const FRAME = 0.57; // demi-côté du cadre de sélection, en part de la largeur du logo
const VERTEX_HEAD = '#include <common>\nattribute vec3 rest; attribute float fold, under; uniform float uRecede; varying vec3 vRest; varying float vFold;';
// Sous la taille, un tissu couvert s'affiche toujours derrière l'autre, dès l'approche du bord : ni l'arête d'un pli, ni une cuisse qui se lève ne traversent l'ourlet.
// Au-dessus, seulement sous les bras : devant, l'encolure de la veste laisse voir le haut, qui doit rester à sa place. Une manche ne recule pas : par la manchette, elle passerait derrière celle de la veste.
const COVERED = 'smoothstep(-0.03, -0.01, under) * max(1.0 - smoothstep(1.05, 1.12, rest.y), smoothstep(0.13, 0.17, abs(rest.x))) * (1.0 - smoothstep(0.24, 0.28, abs(rest.x))) * uRecede';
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
uniform float uWeaveGrain, uRoughVar, uFoldAmp;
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
  float roughMod = (gWeave.a - 0.5) * 2.0 * uRoughVar + gFoldAO * 0.08;
  float roughnessFactor = mix(clamp(roughness + roughMod, 0.20, 1.0), uLogoRough, gLogoA);
`;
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
  uWeaveGrain: { value: 0.05 }, uRoughVar: { value: 0.07 }, uFoldAmp: { value: 1.0 },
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

const LEGS_FROM = 0.84; // au-dessous, une pièce qui entoure les jambes ne s'appuie plus sur le bas

/** Le col tel que cette tenue le porte sur cette silhouette. @param {object} cloth la pièce taillée (`fitPattern`), sur laquelle un revers est posé */
export const wornCollar = (part, design, silhouette, cloth) => (modelOf(design.type).lapel ? lapelOn(part, cloth, silhouette) : vesteOf(design) ? pressCollar(part, silhouette.worn(part)) : silhouette.worn(part));

/** Pose le col sur une autre silhouette. */
export function dressCollar(collar, { position, normal }) {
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
  const { skinIndex, skinWeight } = geo;
  let position = geo.position, slack = geo.slack, row = geo.buttons ?? NO_BUTTONS, staticFold = new Float32Array(n), fit = '', tailored = geo;
  let clothParams = weaveOf({ type }).cloth;
  // Un ourlet qui descend jusqu'au soulier bute aussi contre lui.
  const grazes = isDrapedType(type) && model.hem < GRAZE, groups = hitsOf(geo, layout).map((zones, i) => (grazes && geo.position[3 * i + 1] < LOW ? zones | HITS.pieds : zones));
  const around = volumes(model);
  let colliders = around, bodies = resting(colliders), sewn = position;
  // Une jupe entoure les deux jambes : sa place s'écarte d'elles à chaque pas.
  const skirted = isDrapedType(type) ? !model.legs : Boolean(model.around), strides = () => (skirted ? createStride(position, bodies, groups) : null), hipsAt = 16 * BONE_INDEX.hips;
  const simulate = () => createCloth({ position, tris: geo.simTris, slack, groups, inner: depths(position, bodies), params: clothParams, out: stride?.out, room: stride?.room });
  let stride = strides(), cloth = simulate(), beneath = null;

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
    .setAttribute('fold', aFold).setAttribute('under', aUnder).setAttribute('uv', new BufferAttribute(geo.uv, 2));
  geometry.setIndex(new BufferAttribute(geo.index, 1));

  const uniforms = createUniforms(type);
  const material = createMaterial(uniforms, layout);
  const edges = patternEdges(geo);
  material.map = baseTexture();
  material.normalMap = seamNormals(type, edges);
  const mesh = new Mesh(geometry, material);
  mesh.name = type;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  geometry.boundingSphere = new Sphere(new Vector3(), 50); // le tissu bouge : on garde une borne large pour le pointage

  const collarMaterial = createCollarMaterial(type, uniforms);
  const collar = geo.collar ? createCollar(geo.collar, collarMaterial, mannequin) : null, showCollar = (on) => { if (collar) collar.visible = on; }, lapel = collar && model.lapel ? createLapel(collar) : null;

  const buttonCount = row.length / 3;
  const buttons = new InstancedMesh(new CylinderGeometry(0.0066, 0.007, 0.003, 28).rotateX(Math.PI / 2), new MeshPhysicalMaterial({ color: '#caa66b', metalness: .57, roughness: .27, clearcoat: .6 }), Math.max(1, buttonCount));
  let seen = row;
  const fasten = (hidden) => { seen = openButtons(row, hidden); buttons.count = seen.length / 3; };
  fasten(null);
  buttons.frustumCulled = false;
  buttons.castShadow = true;
  const group = new Group();
  group.add(mesh, buttons);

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
    stride?.clear(cloth.goal, m.subarray(hipsAt, hipsAt + 16), cols, beneath);
  };
  const up = new Vector3(), nor = new Vector3(), side = new Vector3(), at = new Vector3();
  const upload = () => {
    const { pos, normal, crease } = cloth, P = aPos.array, N = aNor.array, F = aFold.array;
    for (let i = 0; i < count; i++) {
      const si = geo.simIndex[i], s = si * 3, f = geo.offset[i] < 0 ? -1 : 1, o = geo.offset[i] - sunk[si] - folded[si], d = i * 3;
      for (let k = 0; k < 3; k++) { P[d + k] = pos[s + k] + normal[s + k] * o; N[d + k] = normal[s + k] * f; }
      F[i] = Math.min(1, staticFold[si] + crease[si] * 0.65);
    }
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
    lapel?.fall(cloth);
  };

  const find = (point) => {
    if (regionAt(point, layout) !== REGION.collar) return findFace(geo, point);
    const face = model.collar && collar ? findFace(geo.collar, point) : null;
    return face && { ...face, collar: true };
  };
  // Un logo garde sa forme sur toutes les silhouettes : il connaît l'étirement du tissu à sa place.
  const stretched = (spot) => {
    const { silhouette } = mannequin, onCollar = geo.collar && regionAt(spot.at, layout) === REGION.collar;
    // Une toile importée a été retaillée : ses mesures à plat ne sont plus celles du vêtement.
    if (model.imported) return { ...spot, stretch: stretchAt(geo, null, position, spot, layout) };
    if (sewn === position) return spot;
    return { ...spot, stretch: onCollar ? stretchAt(geo.collar, geo.collar.position, silhouette.worn(geo.collar).position, spot, layout) : stretchAt(geo, sewn, position, spot, layout) };
  };
  return {
    type, layout, stretched, group, mesh, collar, lapel, buttons, uniforms, material, collarMaterial, geo, edges,
    /** Rangée, la pièce rend ses images, soit une soixantaine de mégaoctets : `setDesign` la repeint avant qu'on la revoie. */
    setVisible(v) {
      group.visible = v; showCollar(v);
      if (v) return;
      material.map.dispose(); material.normalMap.dispose();
      Object.assign(material.map.image, { width: 0, height: 0 });
    },
    setDesign(design) {
      uniforms.uWaist.value = design.port === 'rentre' ? WAIST : 0;
      buttons.material.color.set(buttonColor(design));
      clothParams = weaveOf(design).cloth;
      const { silhouette } = mannequin, key = [design.coupe, design.port, silhouette.id].join('-');
      if (fit !== key) {
        fit = key;
        const part = fitPattern(geo, design);
        tailored = part;
        ({ position: sewn, slack, buttons: row = NO_BUTTONS, fold: staticFold } = part);
        position = silhouette.clothe(part);
        colliders = silhouette.volumes(around); if (model.shins) colliders = snug(colliders, mannequin.skin, silhouette.joint);
        if (grazes) colliders = [...colliders, ...shod(silhouette)];
        bodies = resting(colliders, silhouette.joint);
        fasten(null);
        settle();
        stride = strides(); cloth = simulate();
        const cols = posed(colliders, mannequin.bones);
        skinTargets(cols); cloth.reset();
        for (let k = 0; k < 16; k++) cloth.step(1 / 60, cols);
        upload();
      } else {
        cloth.setParams(clothParams);
      }
      if (collar) dressCollar(collar, wornCollar(geo.collar, design, silhouette, tailored));
      if (lapel?.hold(position)) { folded = underLapel(layered({ position, tris: geo.simTris }, { position: collar.geometry.attributes.position.array, tris: geo.collar.index }).hidden); upload(); }
      applyWeave({ material, collarMaterial, uniforms, detailFor: weaveTexture }, design);
      if (!material.map.image.width) Object.assign(material.map.image, { width: SIZE, height: SIZE });
      paintBase(material.map.image, design, geo.collarLine);
      material.map.needsUpdate = true;
      collarMaterial.color = new Color(collarTone(design));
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
    setReveal(y) { uniforms.uReveal.value = y; const done = y > 1.6; mesh.castShadow = done; showCollar(group.visible && y > 1.47); buttons.visible = done; },
    reset() { skinTargets(posed(colliders, mannequin.bones)); cloth.reset(); upload(); },
    /** @param {number} dt @param {(x: number, z: number) => number} [ground] hauteur du sol, pour une pièce qui le touche @param {number} [passes] finesse du calcul (voir cloth.js) */
    step(dt, ground, passes) { const cols = posed(colliders, mannequin.bones); skinTargets(cols); cloth.step(dt, cols, model.floor ? ground : null, passes); upload(); },
    /** Façon dont la pièce est taillée et posée en ce moment : change avec la coupe, le porté et le corps. */
    get fit() { return fit; },
    /** Le tissu à sa place au repos, sur la silhouette du moment. */
    get laid() { return { position, tris: geo.simTris }; },
    /** Pose la pièce sur d'autres, simulées elles aussi ; sans rien, l'en détache. @param {...object} inners @returns {Float32Array[]} ce qu'elle cache de chacune */
    layOver(...inners) {
      const pairs = inners.map((inner) => ({ below: inner.cloth, ...layered(inner.laid, { position, tris: geo.simTris }) }));
      // Autour des jambes, l'enjambée écarte déjà la pièce : appuyée sur un pantalon qui part avec la jambe, elle se froisserait.
      beneath = inners.find((inner) => isDrapedType(inner.type))?.cloth ?? null;
      const free = (bind) => (skirted ? bind.map((j, i) => (position[3 * i + 1] < LEGS_FROM ? -1 : j)) : bind);
      cloth.layOn(pairs.map(({ below, bind }) => ({ pos: below.pos, normal: below.normal, bind: free(bind) })));
      return pairs.map(({ hidden }) => hidden);
    },
    /** Ce qu'une autre pièce cache de celle-ci, rendu par son `layOver`. @param {Float32Array|null} hidden */
    sinkUnder(hidden) {
      fasten(hidden);
      const deep = hidden && !isDrapedType(type) ? lasting(hidden, position) : hidden;
      sunk = Float32Array.from({ length: n }, (_, i) => sinkAt(deep?.[i] ?? 0, position[3 * i + 1]));
      for (let i = 0; i < count; i++) aUnder.array[i] = deep?.[geo.simIndex[i]] ?? -1;
      aUnder.needsUpdate = true;
    },
    get cloth() { return cloth; },
    coarsest: coarsestOf(type),
    /** Rend la mémoire de la carte graphique : une tenue importée est refaite à chaque retouche. */
    dispose() {
      group.removeFromParent(); collar?.removeFromParent();
      [geometry, material.map, material.normalMap, material, collarMaterial, buttons.geometry, buttons.material].forEach((x) => x.dispose());
    },
  };
}
