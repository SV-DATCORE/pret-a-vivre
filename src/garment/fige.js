// Tenue figée : la pose et le tombé du moment, en maillages ordinaires et matières standard. Le rendu réaliste ne connaît
// ni squelette, ni tissu simulé, ni nuanceur du studio : tout ce qu'ils font à l'écran est posé ici dans la géométrie et les images.
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, Group, Matrix4, Mesh, MeshPhysicalMaterial, NoColorSpace, SRGBColorSpace, Vector2 } from 'three';
import { decalPatch, keepTriangles } from '../export/surface.js';
import { twillNormals } from '../body/bas.js';
import { BELT } from '../body/belt.js';
import { SHEET, stitched } from '../body/piqures.js';
import { shoesOf } from '../body/souliers.js';
import { dressBody, SHOE_PARTS } from '../export/pieces.js';
import { REGION } from './atlas.js';
import { couponOf } from './coupon.js';
import { regionAt, resolveDesign, resolvePlacements } from './design.js';
import { weaveTexture } from './fabric.js';
import { wornCollar } from './garment.js';
import { bottomsOf } from './models.js';
import { shownIn, wornPieces } from './portees.js';
import { lifted } from './col-veste.js';
import { clearedCloth, inPose, legsIn, outOfLegs, OVER_GAP, SKIN_GAP } from './jambes.js';
import { fitPattern, weaveOf } from './tailoring.js';
import { dyed, reliefTile, tileSize } from './teinture.js';

export { inPose };
const RELIEF = 4096; // côté de l'image qui réunit coutures et armure du tissu : un tiers de millimètre par pixel

/** Géométrie three.js d'une pièce `{ position, normal, uv?, index }`. */
function geometryOf({ position, normal, uv, color, index }) {
  const g = new BufferGeometry().setAttribute('position', new BufferAttribute(position, 3));
  g.setIndex(new BufferAttribute(index, 1));
  if (uv) g.setAttribute('uv', new BufferAttribute(uv, 2));
  if (color) g.setAttribute('color', new BufferAttribute(color, 3));
  if (normal) g.setAttribute('normal', new BufferAttribute(normal, 3)); else g.computeVertexNormals();
  return g;
}

/** Réduit une tuile d'armure à la taille qu'elle aura dans l'image finale, en moyennant : sinon les fils se brouillent. */
export function shrunk({ data, width }, size) {
  const out = new Float32Array(size * size * 2), step = width / size;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const x0 = Math.floor(x * step), y0 = Math.floor(y * step), x1 = Math.max(x0 + 1, Math.floor((x + 1) * step)), y1 = Math.max(y0 + 1, Math.floor((y + 1) * step));
    let dx = 0, dy = 0;
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { dx += data[(j * width + i) * 4] / 127.5 - 1; dy += data[(j * width + i) * 4 + 1] / 127.5 - 1; }
    out.set([dx, dy].map((d) => d / ((x1 - x0) * (y1 - y0))), (y * size + x) * 2);
  }
  return out;
}

/** Une seule carte de normales pour les coutures et l'armure : la matière standard n'en accepte qu'une. */
function relief(seams, { weave, tile: side, bump }, sheet, across) {
  const canvas = Object.assign(document.createElement('canvas'), { width: across, height: across }), ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(seams, 0, 0, across, across);
  const image = ctx.getImageData(0, 0, across, across), px = image.data, size = tileSize(side, sheet, across), tile = shrunk(weaveTexture(weave).image, size);
  for (let y = 0; y < across; y++) {
    const row = ((across - 1 - y) % size) * size;
    for (let x = 0; x < across; x++) {
      const o = (y * across + x) * 4, t = (row + (x % size)) * 2;
      px[o] += tile[t] * bump * 127.5; px[o + 1] += tile[t + 1] * bump * 127.5;
    }
  }
  ctx.putImageData(image, 0, 0);
  return Object.assign(new CanvasTexture(canvas), { colorSpace: NoColorSpace, anisotropy: 8 });
}

const cloned = (material, extra) => Object.assign(new MeshPhysicalMaterial().copy(material), extra);

/** Une pièce de tissu, son col et ses boutons. Rend ce qu'il faut pour y poser des logos. */
function stillPiece({ label, garment, design, role }, { silhouette, moves, legs, own, add }, gap) {
  const { normal, uv, rest, under } = garment.mesh.geometry.attributes, { layout, tailored: sewn, material } = garment, main = role === 'haut', named = main ? '' : ` ${label.toLowerCase()}`;
  const world = { position: clearedCloth(garment, legs, gap).surface, normal: normal.array.slice(), uv: uv.array.slice(), index: garment.mesh.geometry.index.array };
  const seen = shownIn({ depth: (i) => under.getX(i), height: (i) => rest.getY(i), wide: (i) => Math.abs(rest.getX(i)), trunk: design.port === 'rentre' ? layout.trunk : null });
  const fabric = own(cloned(material, { name: main ? 'Tissu' : label, color: new Color('#ffffff'), normalScale: new Vector2(1, 1) }));
  const cloth = dyed(material.map.image, design);
  fabric.map = own(cloth === material.map.image ? material.map.clone() : Object.assign(new CanvasTexture(cloth), { colorSpace: SRGBColorSpace, anisotropy: 8 }));
  fabric.normalMap = own(relief(material.normalMap.image, weaveOf(design), layout.size, main ? RELIEF : RELIEF / 2));
  add(garment.mesh.name, geometryOf(keepTriangles(world, seen)), fabric);
  const stiff = sewn.collar && inPose(wornCollar(sewn.collar, design, silhouette, sewn), moves), fall = garment.lapel?.world;
  const collar = fall ? { ...stiff, position: lifted(stiff.position, stiff.normal).map((v, i) => v + fall[i]) } : stiff;
  // Un col coupé dans le tissu du visiteur garde son image ; les autres sont d'une seule teinte.
  const cloak = couponOf(design) && garment.collarMaterial.map?.image?.width > 1 ? own(garment.collarMaterial.map.clone()) : null;
  if (collar) add(`Col${named}`, geometryOf(collar), own(cloned(garment.collarMaterial, { name: `Col${named}`, map: cloak, normalMap: null })));
  if (garment.buttons.count) {
    const metal = own(cloned(garment.buttons.material, { name: `Boutons${named}` })), place = new Matrix4();
    for (let i = 0; i < garment.buttons.count; i++) { garment.buttons.getMatrixAt(i, place); outOfLegs(Float32Array.from(place.elements.slice(12, 15)), legs, gap + OVER_GAP, garment.swings).forEach((v, k) => { place.elements[12 + k] = v; }); add(`Bouton_${i + 1}${named}`, garment.buttons.geometry.clone().applyMatrix4(place), metal); }
  }
  for (const { name, role: matter, part } of garment.finery.still()) add(`${name}${named}`, geometryOf({ ...part, position: outOfLegs(part.position, legs, gap + OVER_GAP, garment.swings) }), own(stillTrim(`${name}${named}`, matter, garment.finery, design, own)));
  return { world, collar };
}

/** Matière d'une garniture pour un rendu qui n'a pas le nuanceur du studio : l'armure de la pièce, en relief ordinaire. */
function stillTrim(name, role, finery, design, own) {
  const used = finery.matter(role);
  if (role !== 'tissu' && role !== 'ruban') return cloned(used, { name });
  return cloned(used, { name, map: role === 'tissu' && used.map.repeat.x !== 1 ? own(used.map.clone()) : null, normalMap: own(reliefTile(weaveOf(design))), normalScale: new Vector2(1, 1) });
}

function stillLogos(garment, { world, collar }, placed, { baker, own, add }) {
  const { layout, geo: sewn } = garment, spots = placed.map(garment.stretched);
  if (!spots.length || !baker) return;
  const picture = (kind, colorSpace) => own(Object.assign(new CanvasTexture(baker.toCanvas(kind)), { colorSpace, anisotropy: 8 }));
  const logo = own(new MeshPhysicalMaterial({
    name: 'Logo', transparent: true, alphaTest: 0.02, roughness: garment.uniforms.uLogoRough.value, map: picture('color', SRGBColorSpace), normalMap: picture('normal', NoColorSpace),
  }));
  for (const spot of spots) {
    const onCollar = regionAt(spot.at, layout) === REGION.collar, from = onCollar ? collar : world;
    if (from) add(`Logo_${spot.id}`, geometryOf(decalPatch(from, onCollar ? collar.index.length : sewn.simTris.length, spot, { layout })), logo);
  }
}

/**
 * Tenue du moment, prête pour un rendu qui ne sait lire que des maillages immobiles et des matières standard.
 * Les places sont celles du monde : ajouter le groupe à une scène sans le déplacer.
 * @param {object} studio objet rendu par `createStudio`
 * @param {object} look état de l'application, ou tenue d'un export : `{ design, placements }`
 * @returns {Group & { dispose: () => void }} groupe de `Mesh` nommés comme dans le fichier 3D
 */
export function stillOutfit(studio, look) {
  const { mannequin, baker } = studio, { silhouette } = mannequin, design = resolveDesign(look.design);
  const root = Object.assign(new Group(), { name: 'Tenue' }), owned = [];
  const own = (thing) => { owned.push(thing); return thing; };
  const add = (name, geometry, material) => {
    const mesh = Object.assign(new Mesh(own(geometry), material), { name, castShadow: true, receiveShadow: true });
    root.add(mesh);
    return mesh;
  };
  mannequin.root.updateMatrixWorld(true);
  const moves = mannequin.bones.map((bone, i) => new Matrix4().multiplyMatrices(bone.matrixWorld, mannequin.skeleton.boneInverses[i]));

  // Le corps et le bas : mêmes pièces que dans le fichier 3D, amenées à la pose. Chaque couleur garde la matière du studio.
  const { materials } = mannequin, skin = own(cloned(materials.body, { name: 'Mannequin' }));
  const dressed = { Short: materials.cloth, Pantalon: materials.cloth, ...Object.fromEntries(Object.entries(SHOE_PARTS).map(([part, name]) => [name, materials.shoes[shoesOf(bottomsOf(design))][part]])), ...Object.fromEntries(Object.entries(BELT).map(([part, { label }]) => [label, materials.belt[part]])) };
  dressBody(silhouette.geo(studio.geo), bottomsOf(design), design, skin, (name, part, material) => {
    const seams = part.trace && stitched(studio.renderer, part, name === 'Pantalon'), laid = seams && { map: own(seams.map), normalMap: own(twillNormals(SHEET)) };
    const used = dressed[name] ? own(cloned(dressed[name], { name, ...laid })) : material === skin ? skin : own(material);
    add(name, geometryOf({ ...inPose(silhouette.worn(part), moves), ...(seams && { uv: seams.uv }) }), used);
  });
  // Pièces rigides : poignets et socle.
  mannequin.root.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh) return;
    let shown = true;
    for (let n = o; n && n !== mannequin.root; n = n.parent) shown &&= n.visible;
    if (shown) add(o.name, o.geometry.clone().applyMatrix4(o.matrixWorld), o.name.startsWith('rotule') ? skin : own(o.material.clone()));
  });

  // Les pièces de tissu, telles que la simulation les tient à cet instant.
  const tools = { silhouette, moves, legs: legsIn(mannequin, moves), own, add };
  for (const [k, piece] of wornPieces(studio, design).entries()) {
    const still = stillPiece(piece, tools, SKIN_GAP + k * OVER_GAP);
    if (piece.role === 'haut') stillLogos(piece.garment, still, resolvePlacements(design, look.placements).filter((p) => p.on !== 0), { baker, own, add });
  }
  root.dispose = () => { root.removeFromParent(); owned.forEach((thing) => thing.dispose()); owned.length = 0; };
  return root;
}
