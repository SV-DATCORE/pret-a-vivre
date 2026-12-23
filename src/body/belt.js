// Ceinture montée dans Blender (tools/couture/ceinture.py) sur la taille du pantalon cousu. Elle tient au bassin.
import { DoubleSide, MeshPhysicalMaterial, Vector2 } from 'three';
import { WAIST } from '../garment/models.js';
import { grain, normalsOf, placesOf } from './cuir.js';
import { BONE_INDEX } from './skeleton.js';

const SCALE = { fine: 1e-5, middle: [0, WAIST, 0] }; // mêmes valeurs dans tools/couture : pas des places en mètres, milieu de la ceinture
const FRONT = 0.085; // sous une veste, on ne garde que la boucle et le cuir qui l'entoure : ailleurs, la ceinture ferait une bosse dans le drap
const AROUND = 0.15; // rayon moyen de la taille, pour dérouler le cuir

/** Pièces de la ceinture : nom dans le fichier 3D et matière. Les passants prennent la couleur du bas. */
export const BELT = {
  cuir: { label: 'Ceinture', color: '#4a2c1e', roughness: 0.4, clearcoat: 0.3 },
  fil: { label: 'Ceinture_piqures', color: '#7a5640', roughness: 0.75 },
  boucle: { label: 'Ceinture_boucle', color: '#d8b474', roughness: 0.24, metalness: 1 },
  passants: { label: 'Ceinture_passants', color: '#1b2a4a', roughness: 0.87 },
};

/** Triangles qui se voient par l'ouverture d'une veste. @param {ArrayLike<number>} position @param {Uint32Array} index */
export const beltFront = (position, index) => index.filter((_, k) => { const t = k - (k % 3); return [0, 1, 2].every((c) => Math.abs(position[3 * index[t + c]]) < FRONT && position[3 * index[t + c] + 2] > 0); });

/** Une pièce prête à être animée : chaque point suit le bassin. `uv` : le cuir déroulé, en mètres. @param {{ position: Int16Array, normal: Int8Array, index: Uint16Array }} part @param {boolean} [under] portée sous une veste */
export function beltPart(part, under = false) {
  const position = placesOf(part, SCALE), n = position.length / 3;
  return {
    position, normal: normalsOf(part), index: under ? beltFront(position, Uint32Array.from(part.index)) : Uint32Array.from(part.index),
    uv: Float32Array.from({ length: n * 2 }, (_, i) => { const o = 3 * (i >> 1); return i % 2 ? position[o + 1] : Math.atan2(position[o], position[o + 2]) * AROUND; }),
    skinIndex: Uint8Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : BONE_INDEX.hips)), skinWeight: Uint8Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : 255)),
  };
}

/** Cuir pour un pantalon ou une jupe ; pour une combinaison, une ceinture recouverte du même tissu. @param {ReturnType<typeof beltMaterials>} belt @param {string|null} cloth couleur du tissu */
export function dressBelt(belt, cloth) {
  belt.cuir.color.set(cloth ?? BELT.cuir.color); belt.fil.color.set(cloth ?? BELT.fil.color);
  Object.assign(belt.cuir, cloth ? { roughness: 0.8, clearcoat: 0 } : { roughness: BELT.cuir.roughness, clearcoat: BELT.cuir.clearcoat });
}

/** Matières du studio. @returns {Record<keyof typeof BELT, MeshPhysicalMaterial>} */
export const beltMaterials = () => Object.fromEntries(Object.entries(BELT).map(([name, { label, ...look }]) => [name, new MeshPhysicalMaterial({
  ...look, ...(name === 'cuir' && { normalMap: grain(), normalScale: new Vector2(0.35, 0.35), clearcoatRoughness: 0.35 }), ...(name === 'passants' && { side: DoubleSide }),
})]));
