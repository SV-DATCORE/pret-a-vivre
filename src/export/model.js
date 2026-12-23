// Modèle 3D (GLB) : mannequin habillé, squelette, marche et poses de vitrine. La marche est « sur place » (aucun déplacement de la racine).
import { AnimationClip, BufferAttribute, CanvasTexture, DoubleSide, Scene, NoColorSpace, QuaternionKeyframeTrack, RepeatWrapping, SkinnedMesh, SRGBColorSpace, Vector3, VectorKeyframeTrack } from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { createMannequin, toGeometry } from '../body/mannequin.js';
import { cycles } from '../body/motion.js';
import { stitched } from '../body/piqures.js';
import { level } from '../body/proportions.js';
import { NAME } from '../config.js';
import { REGION } from '../garment/atlas.js';
import { regionAt, resolveDesign, resolvePlacements } from '../garment/design.js';
import { wornCollar } from '../garment/garment.js';
import { bottomsOf, modelOf, ownTrims } from '../garment/models.js';
import { buttonOf, clothTile, plainOf } from '../garment/parure.js';
import { shownIn, tuckedUnder, wornPieces } from '../garment/portees.js';
import { lifted } from '../garment/col-veste.js';
import { coverOf } from '../garment/cover.js';
import { fitPattern, weaveOf } from '../garment/tailoring.js';
import { dyed } from '../garment/teinture.js';
import { couponSheet } from '../garment/coupon.js';
import { collarApart, collarTone, paintBase } from '../garment/fabric.js';
import { breathe } from './files.js';
import { bodyTone, dressBody, plain } from './pieces.js';
import { openButtons } from '../garment/couches.js';
import { decalPatch, followBelow, garmentSurface, keepTriangles } from './surface.js';
import { carried, fallsOf, fallTrack, filmCloth, mapFalls, withFalls } from './tombe.js';

const TEXTURE = 2048, COLLAR_AT = 1; // le col occupe la feuille au-dessus de celle-ci
const SHOWN_LEG = 0.3; // au-dessous, seule la cheville se voit : la jambe est retirée du fichier
const picture = (canvas, colorSpace) => Object.assign(new CanvasTexture(canvas), { colorSpace });
const halfSize = (source, size) => { const c = Object.assign(document.createElement('canvas'), { width: size, height: size }); c.getContext('2d').drawImage(source, 0, 0, size, size); return c; };

const raised = (collar) => ({ ...collar, position: lifted(collar.position, toGeometry(collar).attributes.normal.array) });
// Une pièce de tissu : sa surface au repos, rangée sous celles qui la couvrent, puis son col et ses boutons.
function dressPiece({ label, garment, design, role }, above, { geo, look, silhouette, add, shots }) {
  const main = role === 'haut', { layout } = garment, source = garment.geo, bottom = main && geo.bottoms[bottomsOf(design)];
  const part = fitPattern(source, design), under = tuckedUnder({ position: silhouette.clothe(part), simTris: part.simTris, role }, above);
  const worn = { ...part, position: under.position, collar: part.collar && wornCollar(part.collar, design, silhouette, part) };
  // Les poids et la partie rentrée se lisent sur le corps de base, puis la pièce prend sa place sur la silhouette.
  const still = garmentSurface(part), held = bottom ? followBelow(still, bottom, { from: level(0.99), to: level(0.87) }) : still;
  const views = (key) => shots.map(({ moves, cloths }) => ({ moves, position: cloths.get(garment)[key] }));
  const { position, normal } = garmentSurface(worn), surface = withFalls({ ...held, position, normal }, views('surface'));
  const base = dyed(paintBase(Object.assign(document.createElement('canvas'), { width: TEXTURE, height: TEXTURE }), design, part.collarLine, garment.edges), design);
  const relief = halfSize(garment.material.normalMap.image, TEXTURE / 2), { rough, metal = 0 } = weaveOf(design);
  const seen = shownIn({ depth: (i) => under.hidden[part.simIndex[i]], height: (i) => still.position[3 * i + 1], wide: (i) => Math.abs(still.position[3 * i]), trunk: design.port === 'rentre' ? layout.trunk : null });
  add(label, keepTriangles(surface, seen), plain(main ? 'Tissu' : label, '#ffffff', rough, { side: DoubleSide, metalness: metal, map: picture(base, SRGBColorSpace), normalMap: picture(relief, NoColorSpace) }));
  const named = main ? '' : ` ${label.toLowerCase()}`;
  const sewn = withFalls(worn, views('points'));
  // Un bord-côte reste uni, comme à l'écran. Un col se déplie au-dessus du patron : ramené dans la feuille, il se lit dans n'importe quel logiciel.
  const { collar: folded, lapel } = modelOf(design.type), own = part.collar && (folded || lapel) && !collarApart(design) && couponSheet(design), cut = own ? { ...worn.collar, uv: worn.collar.uv.map((v, i) => (i % 2 ? v - COLLAR_AT : v)) } : worn.collar;
  if (part.collar) add(`Col${named}`, lapel ? carried(raised(cut), sewn) : cut, plain(`Col${named}`, own ? '#ffffff' : collarTone(design), rough, { side: DoubleSide, ...(own && { map: picture(own, SRGBColorSpace) }) }));
  const buttons = part.buttons && openButtons(part.buttons, under.hidden);
  if (buttons?.length && ownTrims(design).fermeture !== 'devant') { const { role: matter, color, geometry } = buttonOf(design, Boolean(modelOf(design.type).lapel)); add(`Boutons${named}`, buttonRow({ ...sewn, buttons }, geometry()), trimTone(`Boutons${named}`, matter, design, color)); }
  for (const trim of garment.finery.atRest(sewn, under.hidden, (moved) => mapFalls(sewn, moved))) add(`${trim.name}${named}`, ...cutTrim(`${trim.name}${named}`, trim, design));
  if (main) placeLogos({ part, worn, surface, layout, design, look, garment, add });
  return worn;
}

const trimTone = (name, role, design, own = null) => { const { color, roughness, ...more } = plainOf(role, design); return plain(name, own ?? color, roughness, { ...more, side: DoubleSide }); };

/** Une garniture et sa matière. Coupée dans le tissu photographié, elle en porte le motif à sa vraie taille : la répétition passe dans ses coordonnées, que tous les logiciels savent lire. */
function cutTrim(name, { role, part }, design) {
  const cloth = role === 'tissu' && part.uv ? clothTile(design) : null, tone = trimTone(name, role, design, cloth && '#ffffff');
  if (!cloth) return [part, tone];
  return [{ ...part, uv: part.uv.map((v, i) => v * cloth.repeat[i % 2]) }, Object.assign(tone, { map: Object.assign(picture(cloth.tile, SRGBColorSpace), { wrapS: RepeatWrapping, wrapT: RepeatWrapping }) })];
}

function placeLogos({ part, worn, surface, layout, design, look: { studio, placements }, garment, add }) {
  const logo = plain('Logo', '#ffffff', design.finition === 'broderie' ? 0.45 : 0.55, { transparent: true, map: picture(studio.baker.toCanvas('color'), SRGBColorSpace), normalMap: picture(studio.baker.toCanvas('normal'), NoColorSpace) });
  const collar = worn.collar && { ...worn.collar, normal: toGeometry(worn.collar).attributes.normal.array };
  placements.map(garment.stretched).forEach((p) => add(`Logo_${p.id}`, regionAt(p.at, layout) === REGION.collar ? decalPatch(collar, collar.index.length, p, { layout }) : decalPatch(surface, part.simTris.length, p, { layout }), logo));
}

/** Toutes les pièces de tissu, de la plus visible à la plus couverte : chacune se range sous les précédentes. Rentré, le haut ne passe pas sous le bas, il s'arrête à la ceinture. */
function dressGarments(studio, design, tools) {
  const above = [];
  for (const piece of wornPieces(studio, design).reverse()) {
    const over = piece.role === 'haut' && design.port === 'rentre' ? above.filter((o) => o.role === 'veste') : above, { position, simTris } = dressPiece(piece, over, tools);
    above.push({ position, simTris, role: piece.role });
  }
}

/**
 * Copie de la géométrie telle que glTF l'attend : normales de longueur 1 (une normale nulle pointe vers le haut),
 * et aucun os cité avec un poids nul.
 * @param {import('three').BufferGeometry} geometry
 */
export function tidyForGltf(geometry) {
  const n = Float32Array.from(geometry.attributes.normal.array);
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]);
    if (l < 1e-6) n.set([0, 1, 0], i); else for (let k = 0; k < 3; k++) n[i + k] /= l;
  }
  const copy = geometry.clone(), { skinIndex, skinWeight } = geometry.attributes;
  copy.setAttribute('normal', new BufferAttribute(n, 3));
  // Les reflets peints dans le studio peuvent dépasser 1 en lumière linéaire.
  const color = copy.attributes.color;
  if (color && !color.normalized) color.array = color.array.map((v) => Math.max(0, Math.min(1, v)));
  if (skinIndex && skinWeight) {
    const bones = skinIndex.array.map((bone, i) => (skinWeight.array[i] ? bone : 0));
    copy.setAttribute('skinIndex', new BufferAttribute(bones, 4, skinIndex.normalized));
  }
  return copy;
}

/** Tangentes prêtes pour un fichier glTF. Un triangle sans surface sur le patron n'en donne pas : on en prend une, d'équerre avec la normale. */
export function withTangents(geometry) {
  geometry.computeTangents();
  const { normal, tangent } = geometry.attributes, n = new Vector3(), t = new Vector3();
  for (let i = 0; i < tangent.count; i++) {
    if (t.fromBufferAttribute(tangent, i).lengthSq() > 0.5) continue;
    n.fromBufferAttribute(normal, i); t.set(1, 0, 0);
    if (Math.abs(n.x) > 0.9) t.set(0, 1, 0);
    t.addScaledVector(n, -t.dot(n)).normalize(); tangent.setXYZW(i, t.x, t.y, t.z, 1);
  }
  return geometry;
}

// Boutons réunis en une seule pièce, chacun attaché au tissu qui le porte.
function buttonRow(part, disc) {
  const count = part.buttons.length / 3, n = disc.attributes.position.count;
  const { color } = disc.attributes, out = { ...(color && { color: Float32Array.from({ length: count * n * 3 }, (_, i) => color.array[i % (n * 3)]) }), position: new Float32Array(count * n * 3), normal: new Float32Array(count * n * 3), skinIndex: new Uint8Array(count * n * 4), skinWeight: new Uint8Array(count * n * 4), index: new Uint32Array(count * disc.index.count) };
  for (let b = 0; b < count; b++) {
    const tri = part.buttons.subarray(3 * b, 3 * b + 3), c = [0, 1, 2].map((k) => tri.reduce((s, i) => s + part.position[3 * i + k] / 3, 0));
    for (let i = 0; i < n; i++) {
      const o = (b * n + i);
      for (let k = 0; k < 3; k++) { out.position[3 * o + k] = disc.attributes.position.array[3 * i + k] + c[k] + (k === 2 ? 0.0022 : 0); out.normal[3 * o + k] = disc.attributes.normal.array[3 * i + k]; }
      out.skinIndex.set(part.skinIndex.subarray(4 * tri[0], 4 * tri[0] + 4), 4 * o); out.skinWeight.set(part.skinWeight.subarray(4 * tri[0], 4 * tri[0] + 4), 4 * o);
    }
    for (let i = 0; i < disc.index.count; i++) out.index[b * disc.index.count + i] = disc.index.array[i] + b * n;
  }
  // Un bouton suit d'un bloc le tissu qui le porte.
  return { ...out, ...mapFalls(part, (fall) => Float32Array.from(out.position, (_, i) => { const tri = 3 * Math.floor(i / 3 / n); return [0, 1, 2].reduce((s, v) => s + fall[3 * part.buttons[tri + v] + (i % 3)] / 3, 0); })) };
}

export function bakeClip(name, { duration, fps, at }, mannequin) {
  const frames = Math.round(duration * fps), times = Float32Array.from({ length: frames + 1 }, (_, i) => i / fps), { bones } = mannequin;
  const turns = bones.map(() => new Float32Array((frames + 1) * 4)), hips = new Float32Array((frames + 1) * 3);
  times.forEach((t, f) => {
    mannequin.apply({ pose: at(f === frames ? 0 : t), yaw: 0, walk: 0 });
    bones.forEach((bone, b) => bone.quaternion.toArray(turns[b], f * 4));
    bones[0].position.toArray(hips, f * 3);
  });
  return new AnimationClip(name, duration, [new VectorKeyframeTrack(`${bones[0].name}.position`, times, hips), ...bones.map((bone, b) => new QuaternionKeyframeTrack(`${bone.name}.quaternion`, times, turns[b]))]);
}

export async function exportModel({ studio, look, onProgress }) {
  const { geo, clips } = studio, design = resolveDesign(look.design), kind = bottomsOf(design), tone = bodyTone(look.mannequin);
  onProgress(0.15); await breathe();
  const mannequin = createMannequin(geo), root = mannequin.root, { silhouette } = studio.mannequin;
  mannequin.setSilhouette(silhouette);
  // Le socle reste au studio : le modèle marche.
  root.remove(mannequin.stand.root, ...Object.values(mannequin.meshes));
  root.name = NAME; root.position.copy(new Vector3());
  mannequin.setBottoms(kind, design);
  mannequin.bones.forEach((b) => b.children.filter((c) => c.name.startsWith('rotule')).forEach((c) => { c.material = tone; }));
  const add = (name, part, material) => {
    const geometry = toGeometry(part), falls = fallsOf(part);
    if (falls.length) { geometry.morphAttributes.position = falls.map((fall) => new BufferAttribute(fall, 3)); geometry.morphTargetsRelative = true; }
    const mesh = new SkinnedMesh(geometry, material);
    mesh.name = name; mesh.bind(mannequin.skeleton, mesh.matrixWorld.identity());
    root.add(mesh);
  };
  dressBody(silhouette.geo(geo), kind, design, tone, (name, part, material) => {
    if (!part.trace) { add(name, silhouette.worn(part), material); return; }
    const { uv, map } = stitched(studio.renderer, part, kind === 'trousers');
    add(name, { ...silhouette.worn(part), uv, trace: null }, Object.assign(material, { map }));
  }, { stiff: true });
  const moves = cycles(clips), { shots, scores } = await filmCloth(studio, moves, wornPieces(studio, design).map(({ garment }) => garment), (p) => onProgress(0.15 + 0.45 * p), { bare: coverOf(design).legs > SHOWN_LEG });
  dressGarments(studio, design, { geo, silhouette, add, shots, look: { studio, placements: resolvePlacements(look.design, look.placements) } });
  onProgress(0.65); await breathe();
  const supple = root.children.filter((c) => c.morphTargetInfluences?.length);
  const animations = Object.entries(moves).map(([name, cycle]) => { const clip = bakeClip(name, cycle, mannequin); clip.tracks.push(...supple.map((mesh) => fallTrack(mesh, scores[name], shots.length))); return clip; });
  onProgress(0.8); await breathe();
  // Les pièces déformées par le squelette sont à la racine de la scène glTF.
  const scene = new Scene().add(root, ...root.children.filter((c) => c.isSkinnedMesh));
  scene.traverse((o) => {
    if (!o.isMesh || !o.geometry.attributes.normal) return;
    o.geometry = tidyForGltf(o.geometry);
    if (o.material.normalMap && o.geometry.index && o.geometry.attributes.uv) withTangents(o.geometry);
  });
  const buffer = await new GLTFExporter().parseAsync(scene, { binary: true, animations });
  return { blob: new Blob([buffer], { type: 'model/gltf-binary' }), ext: 'glb' };
}
