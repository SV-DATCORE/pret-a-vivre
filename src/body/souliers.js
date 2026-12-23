// Chaussures montées dans Blender (tools/couture/souliers.py et escarpin.py). Le fichier ne garde que la gauche, en places entières : la droite en est le reflet.
import { SOUPLES } from '../garment/souples.js';
import { MeshPhysicalMaterial, Vector2 } from 'three';
import { grain, normalsOf, placesOf } from './cuir.js';
import { BONE_INDEX, BONES } from './skeleton.js';

/** Mêmes valeurs dans tools/couture : pas des places en mètres, milieu de la chaussure. */
export const SHOE_SCALE = { fine: 5e-6, middle: [0.099, 0.06, 0.045] };
const MIDDLE = SHOE_SCALE.middle;
const GRAIN = 0.045; // rayon moyen du pied, pour dérouler le cuir autour

/** Modèles et matières. `trim` : lacets, œillets et piqûres, ou passepoil et nœud. L'escarpin est livré avec le pied qu'il laisse voir, de la matière du mannequin. */
export const SHOES = {
  derby: { label: 'Derbies', upper: { color: '#43261d', roughness: 0.34, clearcoat: 0.35 }, trim: { color: '#2a1812', roughness: 0.62 }, sole: { color: '#251b19', roughness: 0.58 } },
  tennis: { label: 'Tennis', upper: { color: '#f4f1ea', roughness: 0.62 }, trim: { color: '#fbfaf6', roughness: 0.8 }, sole: { color: '#ffffff', roughness: 0.72 } },
  escarpin: { label: 'Escarpins', upper: { color: '#1b1719', roughness: 0.3, clearcoat: 0.45 }, trim: { color: '#1b1719', roughness: 0.55 }, sole: { color: '#a57f62', roughness: 0.55 } },
};
/** Chaussures portées avec un bas, ou avec une robe (`null`). @param {'shorts'|'trousers'|null} bottoms @returns {'derby'|'tennis'|'escarpin'} */
export const shoesOf = (bottoms) => ({ trousers: 'derby', shorts: 'tennis' }[bottoms] ?? SOUPLES[bottoms]?.shoes ?? 'escarpin');

const OTHER = Uint8Array.from(BONES, ({ name }) => BONE_INDEX[name.replace(/L$/, 'R')]);

/** Matières du studio pour un modèle. @param {'derby'|'tennis'|'escarpin'} kind */
export const shoeMaterials = (kind) => Object.fromEntries(['upper', 'trim', 'sole'].map((part) => [part, new MeshPhysicalMaterial({
  ...SHOES[kind][part], ...(part === 'upper' && { normalMap: grain(), normalScale: new Vector2(0.3, 0.3), clearcoatRoughness: 0.3 }),
})]));

/**
 * Les deux pieds d'une pièce, prêts à être animés. `uv` : le cuir déroulé, en mètres.
 * @param {{ position: Int16Array, normal: Int8Array, index: Uint16Array, skinIndex: Uint8Array, skinWeight: Uint8Array }} left
 */
export function pairOf(left) {
  const place = placesOf(left, SHOE_SCALE), n = place.length / 3, flip = (v, i) => (i % 3 ? v : -v), twice = (Kind, a, b) => { const out = new Kind(a.length * 2); out.set(a); out.set(b, a.length); return out; };
  const normal = normalsOf(left);
  const uv = Float32Array.from({ length: n * 2 }, (_, i) => { const o = 3 * (i >> 1); return i % 2 ? Math.atan2(place[o] - MIDDLE[0], place[o + 1]) * GRAIN : place[o + 2]; });
  const index = Uint32Array.from({ length: left.index.length * 2 }, (_, i) => { const k = i - left.index.length; return k < 0 ? left.index[i] : left.index[k % 3 ? (k % 3 === 1 ? k + 1 : k - 1) : k] + n; });
  return {
    position: twice(Float32Array, place, place.map(flip)), normal: twice(Float32Array, normal, normal.map(flip)), uv: twice(Float32Array, uv, uv), index,
    skinIndex: twice(Uint8Array, left.skinIndex, left.skinIndex.map((b) => OTHER[b])), skinWeight: twice(Uint8Array, left.skinWeight, left.skinWeight),
  };
}
