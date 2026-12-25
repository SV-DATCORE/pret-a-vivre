// Assemble le squelette et les maillages, et pose les pieds au sol sans glissement.
import { Bone, BufferAttribute, BufferGeometry, Color, Group, Mesh, Quaternion, Skeleton, SkinnedMesh, SphereGeometry, Vector3 } from 'three';
import { beltHidden, coverOf } from '../garment/cover.js';
import { retouchOf } from '../garment/models.js';
import { SOUPLES } from '../garment/souples.js';
import { createCloth } from './bas.js';
import { BELT, beltFront, beltMaterials, beltPart, dressBelt } from './belt.js';
import { pairOf, shoeMaterials, SHOES, shoesOf } from './souliers.js';
import { humanize, level } from './proportions.js';
import { LIMBS, PLAIN } from './silhouettes.js';
import { BONES, BONE_INDEX, restPos } from './skeleton.js';
import { createStand } from './stand.js';
import { createBodySurface } from './surface.js';

const CONTACTS = [
  ['footL', [0.097, 0, -0.085]], ['toeL', [0.101, 0.002, 0.115]], ['footR', [-0.097, 0, -0.085]], ['toeR', [-0.101, 0.002, 0.115]],
].map(([bone, p]) => ({ name: bone, bone: BONE_INDEX[bone], at: humanize(p) }));
const UP = new Vector3(0, 0, 1), DEG = Math.PI / 180;

/** Remplace les valeurs d'une pièce affichée. Elle garde ses propres tableaux : ceux du fichier servent encore au corps de base. */
export const redraw = ({ geometry }, name, array) => {
  const own = geometry.attributes[name];
  if (own.own) { own.array.set(array); own.needsUpdate = true; } else geometry.setAttribute(name, Object.assign(new BufferAttribute(array.slice(), 3), { own: true }));
};
export const toGeometry = (part) => {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(part.position, 3));
  if (part.normal) g.setAttribute('normal', new BufferAttribute(part.normal, 3));
  if (part.uv) g.setAttribute('uv', new BufferAttribute(part.uv, 2));
  if (part.trace) g.setAttribute('trace', new BufferAttribute(part.trace, 3));
  if (part.color) g.setAttribute('color', new BufferAttribute(part.color, 3));
  g.setAttribute('skinIndex', new BufferAttribute(part.skinIndex, 4));
  g.setAttribute('skinWeight', new BufferAttribute(part.skinWeight, 4, true));
  g.setIndex(new BufferAttribute(part.index, 1));
  if (!part.normal) g.computeVertexNormals();
  return g;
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

  // Tout ce que la tenue cache du corps vient de `coverOf`.
  const surface = createBodySurface(coverOf({ type: 'maillot' })), { body, limb, uniforms } = surface;
  const shoes = Object.fromEntries(Object.keys(SHOES).map((kind) => [kind, shoeMaterials(kind)])), belt = beltMaterials();
  const { cloth, trousersOn } = createCloth(uniforms), white = new Color('#ffffff');
  const sources = new Map();
  const add = (part, material, name) => {
    const mesh = new SkinnedMesh(toGeometry(part), material);
    // Ce qui s'efface sous la tenue se lit toujours sur le corps de base.
    if (material === body || material === cloth) mesh.geometry.setAttribute('rest', mesh.geometry.attributes.position);
    sources.set(mesh, part);
    mesh.name = name;
    mesh.bind(skeleton, mesh.matrixWorld);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    root.add(mesh);
    return mesh;
  };
  // Le corps d'abord. Bas, souliers et ceinture s'ajoutent dès que `geo` les a : l'atelier ne charge que ce qui est porté.
  const wardrobe = [
    ...['shorts', 'trousers'].map((kind) => ({ key: kind, name: kind === 'shorts' ? 'short' : 'pantalon', material: cloth, part: () => geo.bottoms[kind] })),
    ...Object.keys(SHOES).flatMap((kind) => Object.entries(shoes[kind]).map(([part, material]) => ({ key: `${kind}-${part}`, material, part: () => geo.shoes[kind] && pairOf(geo.shoes[kind][part]) }))),
    // Le pied que l'escarpin laisse voir : de la matière du mannequin, jamais cachée.
    ...Object.keys(SHOES).map((kind) => ({ key: `${kind}-pied`, material: limb, part: () => geo.shoes[kind]?.foot && pairOf(geo.shoes[kind].foot) })),
    ...Object.keys(BELT).map((part) => ({ key: `ceinture-${part}`, material: belt[part], part: () => geo.belt && beltPart(geo.belt[part]) })),
  ];
  const meshes = { figure: add(geo.body.figure, body, 'corps'), hands: add(geo.body.hands, limb, 'mains') };
  let belts = [], silhouette = PLAIN;
  const refit = (mesh) => { const worn = silhouette.worn(sources.get(mesh)); redraw(mesh, 'position', worn.position); redraw(mesh, 'normal', worn.normal); };
  /** Monte les pièces arrivées depuis la dernière fois, à la taille du corps du moment. Aucune ne se montre avant d'être portée. */
  const grow = () => {
    for (const { key, name = key, material, part } of wardrobe) {
      const piece = meshes[key] ? null : part();
      if (!piece) continue;
      meshes[key] = add(piece, material, name); meshes[key].visible = false;
      if (silhouette !== PLAIN) refit(meshes[key]);
    }
    if (!belts.length && geo.belt) belts = Object.keys(BELT).map((part) => { const { geometry } = meshes[`ceinture-${part}`], whole = geometry.index; return { geometry, whole, front: new BufferAttribute(beltFront(geo.belt[part], whole.array), 1) }; });
  };
  grow();
  // Montre ou cache toutes les pièces d'un accessoire.
  const wear = (accessory, on) => Object.entries(meshes).forEach(([name, mesh]) => { if (name.startsWith(`${accessory}-`)) mesh.visible = on; });
  const wearShoes = (kind) => Object.keys(SHOES).forEach((name) => wear(name, name === kind));
  const wearLegs = (kind) => ['shorts', 'trousers'].forEach((name) => { if (meshes[name]) meshes[name].visible = name === kind; });
  [meshes.shorts, meshes.trousers].forEach((m) => { if (m) m.visible = true; });
  wearShoes('tennis');

  // Rotule du poignet : elle comble le jour entre le bras et la main quand le poignet plie.
  // Un vrai poignet est plus large que haut : la rotule aussi.
  const balls = ['handL', 'handR'].map((name) => { const ball = new Mesh(new SphereGeometry(1, 20, 14).scale(0.0162, 0.0162, 0.022), limb); ball.name = `rotule-${name}`; bones[BONE_INDEX[name]].add(ball); return ball; });

  const stand = createStand(bones);
  root.add(stand.root);
  const hipsRest = new Vector3(...restPos('hips'));
  const points = CONTACTS.map(() => new Vector3()), contacts = CONTACTS.map(({ bone }) => ({ bone, local: new Vector3() }));
  let last = null;
  const turn = new Quaternion(), chain = new Quaternion();

  const place = () => {
    const { joint } = silhouette;
    BONES.forEach(({ name, parent }, i) => {
      const at = joint(name), from = parent ? joint(parent) : [0, 0, 0];
      bones[i].position.set(...at.map((v, k) => v - from[k]));
      skeleton.boneInverses[i].makeTranslation(...at.map((v) => -v));
    });
    hipsRest.set(...joint('hips'));
    contacts.forEach(({ local }, i) => local.set(...silhouette.sole(CONTACTS[i].at).map((v, k) => v - joint(CONTACTS[i].name)[k])));
    balls.forEach((ball) => ball.scale.setScalar(silhouette.hand));
    stand.fit(silhouette);
  };
  place();
  /** Change la silhouette de tout le corps et de ce qu'il porte. Les hauts la relisent dans `setDesign`. */
  const setSilhouette = (next) => {
    if (next === silhouette) return;
    silhouette = next; last = null;
    place();
    sources.forEach((_, mesh) => refit(mesh));
  };
  // Bras décollés d'un buste plus large, cuisses écartées de ce qu'il faut ; la semelle, elle, reste à plat.
  const spread = () => {
    if (silhouette.open) LIMBS.arms.forEach(([arm, side]) => bones[arm].quaternion.premultiply(turn.setFromAxisAngle(UP, side * silhouette.open * DEG)));
    if (silhouette.apart) LIMBS.legs.forEach(([thigh, shin, foot, side]) => {
      const [a, b, c] = [thigh, shin, foot].map((i) => bones[i].quaternion);
      turn.setFromAxisAngle(UP, side * silhouette.apart * DEG);
      c.premultiply(b).premultiply(a);
      a.premultiply(turn);
      c.premultiply(chain.copy(a).multiply(b).invert());
    });
  };

  // Applique une pose puis déduit l'avancée des pieds d'appui : pas de patinage, même en pivotant.
  const apply = ({ pose, yaw, walk }) => {
    pose.q.forEach((q, i) => bones[i].quaternion.copy(q));
    spread();
    bones[0].position.copy(hipsRest).add(pose.shift);
    const { x, y, z } = root.position;
    root.position.set(0, 0, 0);
    root.rotation.set(0, yaw, 0);
    root.updateMatrixWorld(true);
    contacts.forEach((c, i) => points[i].copy(c.local).applyMatrix4(bones[c.bone].matrixWorld));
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
    stand.follow(root);
    return move;
  };

  return {
    root, bones, skeleton, meshes, stand, apply, grow, setSilhouette, get silhouette() { return silhouette; }, /** La peau au repos, sur la silhouette du moment. */ get skin() { return silhouette.worn(geo.body.figure).position; }, materials: { body, limb, shoes, belt, cloth }, setFinish: surface.setFinish,
    setBottoms(kind, design = { type: kind === 'shorts' ? 'maillot' : 'chemise' }) {
      const { hem, crop, sleeve: covered, cuff, shut, scoop, open, skirt, legs: below, waist, top, wide, socks: worn } = coverOf(design);
      wear('ceinture', design.port === 'rentre');
      belts.forEach(({ geometry, whole: all, front }) => geometry.setIndex(beltHidden(design) ? front : all));
      const whole = kind === 'combinaison' ? design.corps : null;
      dressBelt(belt, whole);
      if (design.bas) belt.passants.color.set(whole ?? design.bas);
      wearLegs(kind);
      trousersOn.value = kind === 'trousers' ? 1 : 0;
      cloth.roughness = kind === 'trousers' ? 0.87 : 0.84;
      cloth.sheenColor.copy(cloth.color).lerp(white, 0.18);
      // Hauteur de l'ourlet du haut porté avec ce bas (et son arrondi sur les côtés).
      wearShoes(shoesOf(kind));
      stand.hide(SOUPLES[kind]?.legs ? undefined : SOUPLES[kind] && SOUPLES[kind].hem - (retouchOf(design, 'bas').long ?? 0));
      uniforms.uTuck.value.set(...hem);
      uniforms.uSleeve.value = covered; uniforms.uCuff.value = cuff; uniforms.uShut.value = Number(shut); uniforms.uScoop.value = scoop; uniforms.uCrop.value = Number(crop); uniforms.uOpen.value = level(open); uniforms.uSkirt.value = Number(skirt);
      uniforms.uBare.value = below;
      uniforms.uWaist.value = waist;
      uniforms.uTop.value = top; uniforms.uWide.value = wide;
      uniforms.uSockOn.value = worn ? 1 : 0;
    },
    /** Le bas cousu au corps, pantalon droit ou short, à sa place au repos ; `null` si la tenue n'en a pas. */
    get legwear() { const mesh = [meshes.trousers, meshes.shorts].find((m) => m?.visible), at = mesh?.geometry.attributes; return at ? { name: mesh.name, position: at.position.array, skinIndex: at.skinIndex.array, skinWeight: at.skinWeight.array } : null; },
    setSocks(color) { uniforms.uSock.value.set(color); },
    // Corps nu sur son socle : plus rien n'est caché.
    undress() {
      wear('ceinture', false);
      wearLegs(null);
      Object.assign(uniforms.uBare, { value: 9 }); uniforms.uSleeve.value = 0; uniforms.uCuff.value = 0; uniforms.uShut.value = 0; uniforms.uCrop.value = 0; uniforms.uSockOn.value = 0; uniforms.uReveal.value = 0;
    },
    // Hauteur déjà tissée : le corps se cache sous le tissu au même rythme.
    setReveal(y) { uniforms.uReveal.value = y; },
  };
}
