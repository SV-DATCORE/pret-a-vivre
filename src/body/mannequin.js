// Assemble le squelette et les maillages, et pose les pieds au sol sans glissement.
import { Bone, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, MeshPhysicalMaterial, Skeleton, SkinnedMesh, SphereGeometry, Vector2, Vector3 } from 'three';
import { createFace } from './head.js';
import { humanize, level } from './proportions.js';
import { BONES, BONE_INDEX, restPos } from './skeleton.js';

// Repères de hauteur sur le corps réel : haut des chaussettes, ourlets, longueur de bras cachée par la manche.
export const SOCK_TOP = level(0.4315), TUCK = { shorts: [level(0.826), 0], trousers: [level(0.765), 0.077] }, SLEEVE = { shorts: 0.1, trousers: 0.48 };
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

  const skin = new MeshPhysicalMaterial({ color: '#8d5a3b', roughness: 0.52, sheen: 0.5, sheenRoughness: 0.45, sheenColor: new Color('#ffb48a') });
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
      .replace('#include <color_fragment>', 'if (vAlong > 0.0 && vAlong < uSleeve && vHigh < uReveal - 0.03) discard;');
  };
  // Débardeur de cabine : visible seulement là où la tenue n'est pas encore tissée.
  const trunk = skin.clone(), tuck = { value: new Vector2(...TUCK.shorts) };
  trunk.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uReveal: reveal, uTuck: tuck });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTrunk;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTrunk = position;')
      .replace('#include <project_vertex>', behind(`max(1.0 - smoothstep(${(OPENING - 0.03).toFixed(4)}, ${(OPENING - 0.01).toFixed(4)}, position.y), smoothstep(0.1, 0.13, abs(position.x)))`));
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTrunk; uniform float uReveal; uniform vec2 uTuck;')
      .replace('#include <color_fragment>', `if (vTrunk.y < uTuck.x + uTuck.y * min(1.0, vTrunk.x * vTrunk.x * 25.0) + 0.085) discard;
        float neckline = (vTrunk.z > 0.0 ? 1.43 : 1.47) + 6.0 * vTrunk.x * vTrunk.x;
        float vest = step(vTrunk.y, neckline) * step(uReveal - 0.03, vTrunk.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.87, 0.85, 0.8) * (0.93 + 0.07 * step(0.5, fract(vTrunk.x * 130.0))), vest);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.95, vest);');
  };
  const shoe = new MeshPhysicalMaterial({ color: '#f4f1ea', roughness: 0.6 });
  const sole = new MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.75 });
  const cloth = new MeshPhysicalMaterial({ color: '#1b2a4a', side: DoubleSide, roughness: 0.92, sheen: 0.5, sheenRoughness: 0.6 });

  // Sous le haut, le bas s'efface vers l'intérieur : il ne doit jamais percer le tissu simulé.
  cloth.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTuck: tuck });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uTuck; varying float vOver;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOver = position.y - uTuck.x - uTuck.y * min(1.0, position.x * position.x * 25.0); transformed -= objectNormal * smoothstep(-0.004, 0.034, vOver) * 0.034;')
      .replace('#include <project_vertex>', behind('smoothstep(-0.075, -0.035, vOver)'));
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vOver;')
      .replace('#include <color_fragment>', 'if (vOver > 0.1) discard;');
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
    shorts: add(geo.bottoms.shorts, cloth, 'short'), trousers: add(geo.bottoms.trousers, cloth, 'pantalon'),
  };

  // Rotule du poignet : elle comble le jour entre le bras et la main quand le poignet plie.
  ['handL', 'handR'].forEach((name) => { const ball = new Mesh(new SphereGeometry(0.0235, 20, 14), skin); ball.name = `rotule-${name}`; bones[BONE_INDEX[name]].add(ball); });

  const face = createFace(geo.face);
  bones[BONE_INDEX.head].add(face.root);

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
    setBottoms(kind) {
      meshes.shorts.visible = kind === 'shorts';
      meshes.trousers.visible = kind === 'trousers';
      // Hauteur de l'ourlet du haut porté avec ce bas (et son arrondi sur les côtés).
      tuck.value.set(...TUCK[kind]);
      sleeve.value = SLEEVE[kind];
      meshes.legs.visible = kind === 'shorts';
      socks.on.value = kind === 'shorts' ? 1 : 0;
    },
    // Hauteur déjà tissée : le corps se cache sous le tissu au même rythme.
    setReveal(y) { reveal.value = y; },
    setSkin(color) { [skin, trunk, arms, legs, meshes.head.material].forEach((m) => m.color.set(color)); face.setSkin(color); },
  };
}
