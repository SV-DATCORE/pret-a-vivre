import { MODELS, hemOf } from '../garment/models.js';
import { createBelt } from './belt.js';
// Assemble le squelette et les maillages, et pose les pieds au sol sans glissement.
import { Bone, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, MeshPhysicalMaterial, Skeleton, SkinnedMesh, SphereGeometry, Vector2, Vector3 } from 'three';
import { smoothstep } from '../core/sdf.js';
import { createFace } from './head.js';
import { humanize, level } from './proportions.js';
import { BONES, BONE_INDEX, restPos } from './skeleton.js';

// Repères de hauteur sur le corps réel : haut des chaussettes, ourlets, longueur de bras cachée par la manche.
export const SOCK_TOP = level(0.4315);
// La cuisse s'arrête un peu au-dessus de l'ourlet du short : plus haut, rien ne peut percer sous le maillot.
const THIGH_TOP = level(0.565) + 0.07;
const CONTACTS = [
  ['footL', [0.097, 0, -0.085]], ['toeL', [0.101, 0.002, 0.115]], ['footR', [-0.097, 0, -0.085]], ['toeR', [-0.101, 0.002, 0.115]],
].map(([bone, p]) => ({ bone: BONE_INDEX[bone], local: new Vector3(...humanize(p).map((v, k) => v - restPos(bone)[k])) }));

// Ce qui est porté dessous recule le long du regard : même place à l'écran, mais toujours derrière le tissu.
const UNDER = 0.07, OPENING = level(1.352);
const behind = (amount) => `#include <project_vertex>
mvPosition.xyz *= 1.0 + ${UNDER.toFixed(2)} * (${amount}) / length(mvPosition.xyz); gl_Position = projectionMatrix * mvPosition;`;

export const toGeometry = (part) => {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(part.position, 3));
  if (part.normal) g.setAttribute('normal', new BufferAttribute(part.normal, 3));
  if (part.uv) g.setAttribute('uv', new BufferAttribute(part.uv, 2));
  g.setAttribute('skinIndex', new BufferAttribute(part.skinIndex, 4));
  g.setAttribute('skinWeight', new BufferAttribute(part.skinWeight, 4, true));
  g.setIndex(new BufferAttribute(part.index, 1));
  if (!part.normal) g.computeVertexNormals();
  return g;
};

// Joues légèrement rosées, peintes d'après la position de repos.
const blush = (skin) => {
  const material = skin.clone();
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFace;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFace = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFace;')
      .replace('#include <color_fragment>', `float rosy = exp(-pow(length((vec3(abs(vFace.x), vFace.yz) - vec3(0.046, ${level(1.628).toFixed(4)}, 0.084)) / vec3(0.019, 0.014, 0.03)), 2.0));\ndiffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.18, 0.72, 0.66) + vec3(0.06, 0.0, 0.0), rosy * 0.3);`);
  };
  return material;
};

// Marquer le pli repassé du pantalon, un léger cassé devant la chaussure et un discret pli au creux du genou.
// Le GLB et la scène utilisent la même géométrie, sans altérer le binaire partagé.
export function tailorBottom(part, kind) {
  if (kind === 'shorts') return part;
  const position = part.position.slice();
  for (let i = 0; i < position.length; i += 3) {
    const x = Math.abs(position[i]), y = position[i + 1], z = position[i + 2];
    const crease = Math.exp(-(((x - .10) / .013) ** 2)) * smoothstep(.90, .73, y);
    const ankleEnv = Math.exp(-(((y - .185) / .062) ** 2));
    const frontBreak = z > 0 ? 1.15 : .72;
    const fold = (.0032 * Math.sin(y * 92 + x * 28) + .0014 * Math.sin(y * 145 - x * 18)) * ankleEnv * frontBreak;
    const kneeBack = z < 0 ? .0016 * Math.sin(y * 115 + x * 16) * Math.exp(-(((y - .47) / .042) ** 2)) : 0;
    position[i + 2] += Math.sign(z) * (.0078 * crease + fold + kneeBack) * smoothstep(.02, .05, Math.abs(z));
  }
  return { ...part, position, normal: null };
}

export function createMannequin(geo) {
  const root = new Group();
  root.name = 'mannequin';
  const bones = BONES.map((b) => {
    const bone = new Bone();
    bone.name = b.name;
    const parent = b.parent ? restPos(b.parent) : [0, 0, 0];
    bone.position.set(...restPos(b.name).map((v, k) => v - parent[k]));
    return bone;
  });
  BONES.forEach((b, i) => (b.parent ? bones[BONE_INDEX[b.parent]] : root).add(bones[i]));
  root.updateMatrixWorld(true);
  const skeleton = new Skeleton(bones);

  const skin = new MeshPhysicalMaterial({ color: '#8d5a3b', roughness: .62, sheen: .35, sheenRoughness: .55, sheenColor: new Color('#ffb48a') });
  const socks = { color: { value: new Color('#ffffff') }, on: { value: 1 } };
  const legs = skin.clone();
  legs.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uSock: socks.color, uSockOn: socks.on });
    // Chaussettes : la jambe change de matière sous le genou, à une hauteur mesurée dans la pose de repos.
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vRestY; uniform float uSockOn;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvRestY = position.y; transformed += objectNormal * smoothstep(${(SOCK_TOP + 0.0055).toFixed(4)}, ${(SOCK_TOP - 0.0065).toFixed(4)}, position.y) * 0.004 * uSockOn;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRestY; uniform vec3 uSock; uniform float uSockOn;')
      .replace('#include <color_fragment>', `if (vRestY > ${THIGH_TOP.toFixed(4)}) discard;
        float sockMask = smoothstep(${SOCK_TOP.toFixed(4)}, ${(SOCK_TOP - 0.001).toFixed(4)}, vRestY) * uSockOn;
        float rib = vRestY > ${(SOCK_TOP - 0.0315).toFixed(4)} ? 0.94 + 0.06 * step(0.5, fract(vRestY * 110.0)) : 1.0;
        diffuseColor.rgb = mix(diffuseColor.rgb, uSock * rib, sockMask);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.95, sockMask);');
  };
  // Sous la manche, le bras s'efface : un coude plié ne doit jamais percer le tissu.
  const sleeve = { value: 0 }, reveal = { value: 2 }, arms = skin.clone(), shoulder = restPos('armL'), elbow = restPos('foreL');
  const along = new Vector3(elbow[0] - shoulder[0], elbow[1] - shoulder[1], 0).normalize();
  arms.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uSleeve: sleeve, uReveal: reveal });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vAlong, vHigh;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvHigh = position.y; vAlong = dot(vec2(abs(position.x), position.y) - vec2(${shoulder[0].toFixed(4)}, ${shoulder[1].toFixed(4)}), vec2(${along.x.toFixed(4)}, ${along.y.toFixed(4)}));`)
      .replace('#include <common>', '#include <common>\nuniform float uSleeve;').replace('#include <project_vertex>', behind('1.0 - smoothstep(uSleeve - 0.03, uSleeve, vAlong)'));
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAlong, vHigh; uniform float uSleeve, uReveal;')
      .replace('#include <color_fragment>', 'if (vAlong < uSleeve && vHigh < uReveal - 0.03) discard;');
  };
  // Débardeur de cabine : visible seulement là où la tenue n'est pas encore tissée.
  const trunk = skin.clone(), tuck = { value: new Vector2(...hemOf({ type: 'maillot' })) };
  trunk.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uReveal: reveal, uTuck: tuck });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTrunk;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTrunk = position;')
      .replace('#include <project_vertex>', behind(`max(max(1.0 - smoothstep(${(OPENING - 0.03).toFixed(4)}, ${(OPENING - 0.01).toFixed(4)}, position.y), smoothstep(0.1, 0.13, abs(position.x))), step(position.z, 0.0) * (1.0 - smoothstep(${level(1.455).toFixed(4)}, ${level(1.475).toFixed(4)}, position.y)))`));
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTrunk; uniform float uReveal; uniform vec2 uTuck;')
      .replace('#include <color_fragment>', `if (abs(vTrunk.x) > .1 && vTrunk.y < uReveal - .03) discard;
        if (vTrunk.y < uTuck.x + uTuck.y * min(1.0, vTrunk.x * vTrunk.x * 25.0) + 0.085) discard;
        float neckline = (vTrunk.z > 0.0 ? 1.43 : 1.47) + 6.0 * vTrunk.x * vTrunk.x;
        float vest = step(vTrunk.y, neckline) * step(uReveal - 0.03, vTrunk.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.87, 0.85, 0.8) * (0.93 + 0.07 * step(0.5, fract(vTrunk.x * 130.0))), vest);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.95, vest);');
  };
  const shoe = new MeshPhysicalMaterial({ color: '#f4f1ea', roughness: 0.6 });
  const sole = new MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.75 });
  const cloth = new MeshPhysicalMaterial({ color: '#1b2a4a', side: DoubleSide, roughness: 0.87, specularIntensity: 0.24, sheen: 0.40, sheenRoughness: 0.62 });
  const trousersOn = { value: 1 }, white = new Color('#ffffff');

  // Sous le haut, le bas s'efface vers l'intérieur : il ne doit jamais percer le tissu simulé.
  // En surface, un sergé fin antialiasé et les coutures tailleur (ceinture montée, braguette, poches biais, côté).
  cloth.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTuck: tuck, uTrousers: trousersOn });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uTuck; varying float vOver; varying vec3 vBottom, vBottomN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBottom = position; vBottomN = normalize(objectNormal); vOver = position.y - uTuck.x - uTuck.y * min(1.0, position.x * position.x * 25.0); transformed -= objectNormal * smoothstep(-0.004, 0.034, vOver) * 0.034;')
      .replace('#include <project_vertex>', behind('smoothstep(-0.075, -0.035, vOver)'));
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 uTuck; uniform float uTrousers; varying float vOver; varying vec3 vBottom, vBottomN; float gTwill = 0.0; float gSeam = 0.0;')
      .replace('#include <color_fragment>', `if (vOver > 0.1) discard;
        float uT = mix(vBottom.z, vBottom.x, smoothstep(0.35, 0.65, abs(vBottomN.z)));
        float fw = max(length(vec2(dFdx(uT), dFdy(uT))), length(vec2(dFdx(vBottom.y), dFdy(vBottom.y))));
        float fade = 1.0 - smoothstep(0.0009, 0.0038, fw);
        float twill = sin((uT * 1.15 + vBottom.y * 0.95) * 1850.0) * 0.5 + 0.5;
        float weft = sin(vBottom.y * 1650.0) * 0.5 + 0.5;
        gTwill = ((twill * 0.72 + weft * 0.28) - 0.5) * fade;
        float isT = step(0.5, uTrousers);
        float wbSeam = exp(-pow((vBottom.y - 1.011) / 0.0014, 2.0)) * 0.13;
        float topRim = smoothstep(1.040, 1.048, vBottom.y) * 0.14;
        float tucked = step(1.08, uTuck.x);
        float beltShadow = tucked * exp(-pow((vBottom.y - 1.014) / 0.011, 2.0)) * smoothstep(1.022, 1.010, vBottom.y) * 0.16;
        float frontMask = smoothstep(0.05, 0.08, vBottom.z);
        float flyY = smoothstep(0.870, 0.882, vBottom.y) * smoothstep(1.013, 1.008, vBottom.y);
        float flyCurve = mix(0.0, 0.0175, smoothstep(0.872, 0.902, vBottom.y));
        float flyLine = exp(-pow((vBottom.x - flyCurve) / 0.0013, 2.0)) * flyY * frontMask * 0.11;
        float flyCenter = exp(-pow(vBottom.x / 0.0016, 2.0)) * smoothstep(0.875, 0.895, vBottom.y) * smoothstep(1.014, 1.008, vBottom.y) * frontMask * 0.12;
        float pocketY = smoothstep(0.882, 0.894, vBottom.y) * smoothstep(1.011, 1.004, vBottom.y);
        float pocketX = mix(0.194, 0.154, clamp((vBottom.y - 0.885) / 0.123, 0.0, 1.0));
        float pocketLine = exp(-pow((abs(vBottom.x) - pocketX) / 0.0018, 2.0)) * pocketY * smoothstep(-0.005, 0.025, vBottom.z) * 0.13;
        float sideLine = exp(-pow((vBottom.z + 0.008 * smoothstep(0.75, 1.02, vBottom.y)) / 0.0019, 2.0)) * smoothstep(0.72, 0.90, abs(vBottomN.x)) * 0.08;
        float creaseLine = exp(-pow((abs(vBottom.x) - 0.10) / 0.006, 2.0)) * smoothstep(0.90, 0.74, vBottom.y) * smoothstep(0.04, 0.06, abs(vBottom.z)) * 0.035;
        gSeam = isT * clamp(wbSeam + topRim + beltShadow + flyLine + flyCenter + pocketLine + sideLine, 0.0, 0.36);
        diffuseColor.rgb *= (1.0 + gTwill * 0.065 + isT * creaseLine) * (1.0 - gSeam);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness - gTwill * 0.05 + gSeam * 0.12, 0.45, 1.0);');
  };
  const add = (part, material, name) => {
    const mesh = new SkinnedMesh(toGeometry(part), material);
    mesh.name = name;
    mesh.bind(skeleton, mesh.matrixWorld);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    root.add(mesh);
    return mesh;
  };
  const meshes = {
    torso: add(geo.body.torso, trunk, 'buste'), head: add(geo.body.head, blush(skin), 'tete'), arms: add(geo.body.arms, arms, 'bras'), hands: add(geo.body.hands, skin, 'mains'),
    legs: add(geo.body.legs, legs, 'jambes'), shoes: add(geo.body.shoes, shoe, 'chaussures'), soles: add(geo.body.soles, sole, 'semelles'),
    shorts: add(tailorBottom(geo.bottoms.shorts, 'shorts'), cloth, 'short'), trousers: add(tailorBottom(geo.bottoms.trousers, 'trousers'), cloth, 'pantalon'),
  };

  // Rotule du poignet : elle comble le jour entre le bras et la main quand le poignet plie.
  ['handL', 'handR'].forEach((name) => { const ball = new Mesh(new SphereGeometry(0.0235, 20, 14), skin); ball.name = `rotule-${name}`; bones[BONE_INDEX[name]].add(ball); });

  const face = createFace(geo.face);
  bones[BONE_INDEX.head].add(face.root);

  const belt = createBelt();
  bones[BONE_INDEX.hips].add(belt.root);
  const hipsRest = new Vector3(...restPos('hips'));
  const points = CONTACTS.map(() => new Vector3());
  let last = null;

  // Applique une pose puis déduit l'avancée des pieds d'appui : pas de patinage, même en pivotant.
  const apply = ({ pose, yaw, walk }) => {
    pose.q.forEach((q, i) => bones[i].quaternion.copy(q));
    bones[0].position.copy(hipsRest).add(pose.shift);
    const { x, y, z } = root.position;
    root.position.set(0, 0, 0);
    root.rotation.set(0, yaw, 0);
    root.updateMatrixWorld(true);
    CONTACTS.forEach((c, i) => points[i].copy(c.local).applyMatrix4(bones[c.bone].matrixWorld));
    const low = Math.min(...points.map((p) => p.y));
    bones[0].position.y -= low;
    const move = { x: 0, z: 0 };
    if (last && walk > 0.02) {
      const grip = points.map((p) => Math.exp(-(p.y - low) / 0.006)), total = grip.reduce((s, g) => s + g, 0);
      points.forEach((p, i) => { move.x -= ((p.x - last[i].x) * grip[i]) / total; move.z -= ((p.z - last[i].z) * grip[i]) / total; });
    }
    last = points.map((p) => p.clone());
    root.position.set(x + move.x, y, z + move.z);
    root.updateMatrixWorld(true);
    return move;
  };

  return {
    root, bones, skeleton, meshes, face, apply, materials: { skin, arms, legs, shoe, sole, cloth }, socks,
    setBottoms(kind, design = { type: kind === 'shorts' ? 'maillot' : 'chemise' }) {
      belt.update(design);
      meshes.shorts.visible = kind === 'shorts';
      meshes.trousers.visible = kind === 'trousers';
      trousersOn.value = kind === 'trousers' ? 1 : 0;
      cloth.roughness = kind === 'trousers' ? 0.87 : 0.84;
      cloth.sheenColor.copy(cloth.color).lerp(white, 0.18);
      // Hauteur de l'ourlet du haut porté avec ce bas (et son arrondi sur les côtés).
      shoe.color.set(kind === 'shorts' ? '#f4f1ea' : '#43261d');
      sole.color.set(kind === 'shorts' ? '#ffffff' : '#251b19');
      shoe.roughness = kind === 'shorts' ? .62 : .34;
      tuck.value.set(...hemOf(design));
      sleeve.value = MODELS[design.type].sleeve;
      meshes.legs.visible = kind === 'shorts';
      socks.on.value = kind === 'shorts' ? 1 : 0;
    },
    // Hauteur déjà tissée : le corps se cache sous le tissu au même rythme.
    setReveal(y) { reveal.value = y; },
    setSkin(color) { [skin, trunk, arms, legs, meshes.head.material].forEach((m) => m.color.set(color)); face.setSkin(color); },
  };
}
