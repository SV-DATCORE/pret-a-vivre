// Matières du rendu réaliste : chaque réglage three.js devient huit points d'une image, et chaque texture une page d'album.
import { ClampToEdgeWrapping, Color } from 'three';

export const TEXELS = 8, COMMON = 100, NONE = -1;
// Textures lues en couleur, et textures lues comme des nombres.
const SLOTS = [['map', true], ['normalMap', false], ['roughnessMap', false], ['emissiveMap', true]];
const black = new Color(0, 0, 0);

/** Matière lisible par les rayons : standard, ou simple couleur opaque prise comme lumière (ampoule). */
export const readable = (m) => m.visible && Boolean(m.isMeshStandardMaterial || (m.isMeshBasicMaterial && !m.transparent));

/**
 * Numérote matières et textures.
 * @param {{ fine?: (texture: object) => boolean }} options `fine` : texture à garder en grand (tissu, logo)
 */
export function createLedger({ fine = () => false } = {}) {
  const materials = new Map(), pages = { fine: [], common: [] };
  const page = (texture, colour) => {
    if (!texture?.image) return NONE;
    const book = fine(texture) ? 'fine' : 'common', list = pages[book];
    let i = list.findIndex((p) => p.texture.source === texture.source && p.colour === colour);
    if (i < 0) i = list.push({ texture, colour }) - 1;
    return book === 'fine' ? i : i + COMMON;
  };
  return {
    pages,
    /** Numéro de la matière, négatif si elle laisse voir au travers. */
    of(material) {
      if (!materials.has(material)) materials.set(material, { id: materials.size + 1, pages: SLOTS.map(([slot, colour]) => page(material[slot], colour)) });
      const { id } = materials.get(material);
      return material.transparent || material.alphaTest > 0 ? -id : id;
    },
    get count() { return materials.size; },
    table() {
      const out = new Float32Array(4 * TEXELS * (materials.size + 1));
      for (const [m, { id, pages: used }] of materials) out.set(describe(m, used), 4 * TEXELS * id);
      return out;
    },
  };
}

function describe(m, used) {
  const lamp = m.isMeshBasicMaterial, base = lamp ? black : m.color, glow = lamp ? m.color : m.emissive ?? black, k = lamp ? 1 : m.emissiveIntensity ?? 0, sheen = m.sheen ?? 0, shade = m.sheenColor ?? black;
  const place = (t) => (t ? [t.repeat.x, t.repeat.y, t.offset.x, t.offset.y] : [1, 1, 0, 0]);
  // Une griffe s'arrête à son bord ; un tissage se répète.
  const edged = (t) => (t && t.wrapS === ClampToEdgeWrapping && t.wrapT === ClampToEdgeWrapping ? 1 : 0);
  return [
    base.r, base.g, base.b, m.roughness ?? 1,
    glow.r * k, glow.g * k, glow.b * k, m.metalness ?? 0,
    shade.r * sheen, shade.g * sheen, shade.b * sheen, m.sheenRoughness ?? 1,
    m.clearcoat ?? 0, m.clearcoatRoughness ?? 0, m.normalScale?.x ?? 1, m.opacity ?? 1,
    ...used,
    ...place(m.map), ...place(m.normalMap ?? m.roughnessMap),
    m.normalScale?.y ?? 1, m.specularIntensity ?? 1, edged(m.map), edged(m.normalMap ?? m.roughnessMap),
  ];
}
