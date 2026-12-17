// Vêtement porté : simulation, matière, logos posés et effet de tissage.
import {
  BufferAttribute, BufferGeometry, Color, CylinderGeometry, DataTexture, DoubleSide, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshPhysicalMaterial,
  SkinnedMesh, Sphere, Vector2, Vector3, Vector4,
} from 'three';
import { humanize } from '../body/proportions.js';
import { BONE_INDEX, bonePos, restPos } from '../body/skeleton.js';
import { toGeometry } from '../body/mannequin.js';
import { createCloth } from './cloth.js';
import { ATLAS, REGION, SPLIT } from './atlas.js';
import { MAX_LOGOS, regionAt } from './design.js';
import { baseTexture, collarTone, detailNormals, paintBase, patternEdges, seamNormals } from './fabric.js';

export const FRAME = 0.57; // demi-côté du cadre de sélection, en part de la largeur du logo
// Volumes du corps contre lesquels le tissu vient buter : [groupe, os A, point A, rayon A, os B, point B, rayon B].
const colliderTable = (type) => {
  const leg = type === 'maillot' ? [0.112, 0.116] : [0.113, 0.092];
  const side = (s, S) => [
    [0, 'chest', [s * 0.07, 1.36, -0.006], 0.095, 'chest', [s * 0.07, 1.27, 0.002], 0.108],
    [0, 'chest', [s * 0.07, 1.27, 0.002], 0.108, 'spine', [s * 0.055, 1.09, 0], 0.094],
    [0, 'spine', [s * 0.055, 1.09, 0], 0.094, 'hips', [s * 0.068, 0.93, -0.01], 0.122],
    [0, `thigh${S}`, [s * 0.093, 0.87, 0], leg[0], `thigh${S}`, [s * 0.11, 0.62, 0.003], leg[1]],
    [s > 0 ? 1 : 2, `arm${S}`, bonePos(`arm${S}`), 0.053, `fore${S}`, bonePos(`fore${S}`), 0.041],
    [s > 0 ? 1 : 2, `fore${S}`, bonePos(`fore${S}`), 0.041, `hand${S}`, bonePos(`hand${S}`), 0.029],
  ];
  const belly = [[0, 'spine', [0, 1.08, 0.004], 0.1, 'hips', [0, 0.98, -0.004], 0.118], [0, 'hips', [0, 0.98, -0.004], 0.118, 'hips', [0, 0.84, -0.006], 0.126]];
  return [...side(1, 'L'), ...side(-1, 'R'), ...belly].map(([group, a, pa, ra, b, pb, rb]) => ({
    group, ra, rb, a: BONE_INDEX[a], b: BONE_INDEX[b], la: new Vector3(...humanize(pa).map((v, k) => v - restPos(a)[k])), lb: new Vector3(...humanize(pb).map((v, k) => v - restPos(b)[k])),
  }));
};

const VERTEX_HEAD = '#include <common>\nattribute vec3 rest; varying vec3 vRest;';
const FRAGMENT_HEAD = `#include <common>
varying vec3 vRest;
uniform sampler2D uLogo, uLogoNormal, uDetail;
uniform vec4 uDecal[${MAX_LOGOS}];
uniform float uDecalOn[${MAX_LOGOS}], uReveal, uLogoRough, uDetailScale, uDetailAmp, uPicked;
vec2 pieceOf(vec2 uv) { return uv.y > 1.0 ? vec2(2.0) : step(vec2(0.5, ${SPLIT.toFixed(5)}), uv); }
vec3 gLogoN = vec3(0.0, 0.0, 1.0); float gLogoA = 0.0;`;
const REVEAL = `
  float above = vRest.y - uReveal;
  if (above > 0.0) discard;
  float yarn = fract(vMapUv.y * ${(ATLAS / 0.011).toFixed(1)});
  if (above > -0.16 && abs(yarn - 0.5) * 2.0 > -above / 0.16 + 0.16) discard;
`;
// Chaque logo : centre, largeur et angle. Le logo choisi est entouré d'un fil de bâti.
const DECALS = `
  for (int i = 0; i < ${MAX_LOGOS}; i++) {
    float size = uDecal[i].z, ca = cos(uDecal[i].w), sa = sin(uDecal[i].w);
    vec2 d = (vMapUv - uDecal[i].xy) / size, q = vec2(d.x * ca - d.y * sa, d.x * sa + d.y * ca) + 0.5;
    vec2 gx = dFdx(q), gy = dFdy(q), e = abs(q - 0.5);
    if (uDecalOn[i] < 0.01 || pieceOf(vMapUv) != pieceOf(uDecal[i].xy)) continue;
    float metres = size * ${ATLAS.toFixed(3)}, rim = abs(max(e.x, e.y) - ${FRAME.toFixed(3)}), px = max(length(gx), length(gy));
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
`;
const NORMALS = `
  vec3 mapN = texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0;
  mapN.xy *= normalScale;
  mapN.xy += (texture2D(uDetail, vMapUv * uDetailScale).xy * 2.0 - 1.0) * uDetailAmp * (1.0 - gLogoA);
  mapN = mix(mapN, gLogoN, gLogoA);
  normal = normalize(tbn * mapN);
`;

export const createUniforms = (type) => ({
  uLogo: { value: null }, uLogoNormal: { value: null }, uDetail: { value: detailNormals(type) },
  uDecal: { value: Array.from({ length: MAX_LOGOS }, () => new Vector4(0, 0, 1, 0)) }, uDecalOn: { value: new Array(MAX_LOGOS).fill(0) },
  uReveal: { value: 2 }, uPicked: { value: -1 }, uLogoRough: { value: 0.42 }, uDetailScale: { value: type === 'maillot' ? 92 : 150 }, uDetailAmp: { value: type === 'maillot' ? 0.2 : 0.14 },
});

export function createMaterial(uniforms) {
  const material = new MeshPhysicalMaterial({ side: DoubleSide, roughness: 0.86, sheen: 0.45, sheenRoughness: 0.55, normalScale: new Vector2(0.9, 0.9) });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', VERTEX_HEAD).replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = rest;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', FRAGMENT_HEAD)
      .replace('#include <map_fragment>', `${REVEAL}\n#include <map_fragment>\n${DECALS}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, uLogoRough, gLogoA);')
      .replace('#include <normal_fragment_maps>', NORMALS);
  };
  return material;
}

const pixel = (...rgb) => Object.assign(new DataTexture(new Uint8Array([...rgb, 255]), 1, 1), { needsUpdate: true });
// Le col de la chemise porte des logos comme le reste du tissu ; le bord-côte du maillot reste uni.
export function createCollarMaterial(type, uniforms) {
  if (type === 'maillot') return new MeshPhysicalMaterial({ side: DoubleSide, roughness: 0.88, sheen: 0.4, sheenRoughness: 0.6 });
  return Object.assign(createMaterial(uniforms), { map: pixel(255, 255, 255), normalMap: pixel(128, 128, 255) });
}

export function place(uniforms, placements, picked = -1) {
  uniforms.uPicked.value = picked;
  uniforms.uDecal.value.forEach((v, i) => {
    const p = placements[i];
    if (p) v.set(p.at[0], p.at[1], p.width / ATLAS, ((p.angle ?? 0) * Math.PI) / 180);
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

export function createGarment(type, geo, mannequin) {
  const n = geo.position.length / 3;
  const { skinIndex, skinWeight, position } = geo;
  const groups = new Uint8Array(n);
  for (let i = 0; i < geo.simIndex.length; i++) {
    const v = geo.uv[2 * i + 1] * ATLAS, u = geo.uv[2 * i] * ATLAS;
    if (v < 0.599) groups[geo.simIndex[i]] = u < ATLAS / 2 ? 1 : 2;
  }
  const cloth = createCloth({ position, tris: geo.simTris, slack: geo.slack, groups });
  const colliders = colliderTable(type);

  const count = geo.simIndex.length;
  const geometry = new BufferGeometry();
  const aPos = new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage), aNor = new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage);
  const rest = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) rest.set(position.subarray(geo.simIndex[i] * 3, geo.simIndex[i] * 3 + 3), i * 3);
  geometry.setAttribute('position', aPos).setAttribute('normal', aNor).setAttribute('rest', new BufferAttribute(rest, 3)).setAttribute('uv', new BufferAttribute(geo.uv, 2));
  geometry.setIndex(new BufferAttribute(geo.index, 1));

  const uniforms = createUniforms(type);
  const material = createMaterial(uniforms);
  const edges = patternEdges(geo);
  material.map = baseTexture();
  material.normalMap = seamNormals(type, edges);
  const mesh = new Mesh(geometry, material);
  mesh.name = type;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  geometry.boundingSphere = new Sphere(new Vector3(), 50); // le tissu bouge : on garde une borne large pour le pointage

  const collarMaterial = createCollarMaterial(type, uniforms);
  const collar = new SkinnedMesh(toGeometry(geo.collar).setAttribute('rest', new BufferAttribute(geo.collar.position, 3)), collarMaterial);
  collar.boundingSphere = new Sphere(new Vector3(), 50);
  collar.name = 'col';
  collar.castShadow = collar.receiveShadow = true;
  collar.frustumCulled = false;
  mannequin.root.add(collar);
  collar.bind(mannequin.skeleton, collar.matrixWorld.identity());

  const buttonCount = geo.buttons.length / 3;
  const buttons = new InstancedMesh(new CylinderGeometry(0.0058, 0.0064, 0.0024, 20).rotateX(Math.PI / 2), new MeshPhysicalMaterial({ color: '#f3ead9', roughness: 0.28, clearcoat: 0.6 }), Math.max(1, buttonCount));
  buttons.count = buttonCount;
  buttons.frustumCulled = false;
  buttons.castShadow = true;
  const group = new Group();
  group.add(mesh, buttons);

  const m = new Float32Array(16 * mannequin.bones.length), mat = new Matrix4();
  const skinTargets = () => {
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
  };
  const va = new Vector3(), vb = new Vector3();
  const posed = () => colliders.map((c) => {
    va.copy(c.la).applyMatrix4(mannequin.bones[c.a].matrixWorld); vb.copy(c.lb).applyMatrix4(mannequin.bones[c.b].matrixWorld).sub(va);
    return { group: c.group, ax: va.x, ay: va.y, az: va.z, bx: vb.x, by: vb.y, bz: vb.z, ll: vb.lengthSq() || 1e-9, ra: c.ra, rb: c.rb };
  });
  const up = new Vector3(), nor = new Vector3(), side = new Vector3(), at = new Vector3();
  const upload = () => {
    const { pos, normal } = cloth, P = aPos.array, N = aNor.array;
    for (let i = 0; i < count; i++) {
      const s = geo.simIndex[i] * 3, o = geo.offset[i], f = o < 0 ? -1 : 1, d = i * 3;
      for (let k = 0; k < 3; k++) { P[d + k] = pos[s + k] + normal[s + k] * o; N[d + k] = normal[s + k] * f; }
    }
    aPos.needsUpdate = aNor.needsUpdate = true;
    for (let i = 0; i < buttonCount; i++) {
      const [a, b, c] = [0, 1, 2].map((k) => geo.buttons[3 * i + k] * 3);
      at.set(0, 0, 0); nor.set(0, 0, 0);
      for (const v of [a, b, c]) { at.x += pos[v] / 3; at.y += pos[v + 1] / 3; at.z += pos[v + 2] / 3; nor.x += normal[v]; nor.y += normal[v + 1]; nor.z += normal[v + 2]; }
      nor.normalize(); side.set(0, 1, 0).cross(nor).normalize(); up.crossVectors(nor, side);
      mat.makeBasis(side, up, nor).setPosition(at.addScaledVector(nor, 0.0022));
      buttons.setMatrixAt(i, mat);
    }
    buttons.instanceMatrix.needsUpdate = true;
  };

  const find = (point) => {
    if (regionAt(point) !== REGION.collar) return findFace(geo, point);
    const face = type === 'chemise' ? findFace(geo.collar, point) : null;
    return face && { ...face, collar: true };
  };
  return {
    type, group, mesh, collar, buttons, uniforms, material, collarMaterial, geo, edges,
    setVisible(v) { group.visible = v; collar.visible = v; },
    setDesign(design) {
      paintBase(material.map.image, design, geo.collarLine);
      material.map.needsUpdate = true;
      collarMaterial.color = new Color(collarTone(design));
    },
    setLogo({ color, normal, rough }) { uniforms.uLogo.value = color; uniforms.uLogoNormal.value = normal; uniforms.uLogoRough.value = rough; },
    find, cut: type === 'chemise' ? [mesh, collar] : [mesh], // pièces où l'on peut poser un logo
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
    setPlacements(placements, picked) { place(uniforms, placements, picked); },
    setReveal(y) { uniforms.uReveal.value = y; const done = y > 1.6; mesh.castShadow = done; collar.visible = group.visible && y > 1.47; buttons.visible = done; },
    reset() { skinTargets(); cloth.reset(); upload(); },
    step(dt) { skinTargets(); cloth.step(dt, posed()); upload(); },
    cloth,
  };
}
