// Tout ce que l'atelier sait fabriquer. Chaque pièce est indépendante des autres.
import { MODELS } from '../garment/models.js';
import { SHOES } from '../body/souliers.js';
import { forgeBelt, forgeBody, forgeBottoms, forgeShoes } from './body.js';
import { forgeGarment as forgeTop } from './garment.js';
import { JUPES, SOUPLES } from '../garment/souples.js';
import { forgeDraped } from './souple.js';
import { forgeBustier, forgeDress } from './robe.js';
import { VESTES } from '../garment/vestes.js';
import { forgeVeste } from './veste.js';

export { forgeBelt, forgeBody, forgeBottoms, forgeShoes };

/** Un haut ou une robe. @param {string} kind modèle du registre @param {object} sewn contenu de tools/couture/couture.bin */
export const forgeGarment = (kind, sewn) => ({ robe: forgeDress, bustier: forgeBustier }[kind]?.(sewn) ?? forgeTop(kind, sewn));

/** Pièces de src/assets/geometrie.bin, rangées par adresse, dans l'ordre du fichier. Chacune attend ce que Blender a fait : le corps ou les vêtements. */
export const PIECES = {
  body: ({ body }) => forgeBody(body),
  belt: ({ sewn }) => forgeBelt(sewn), weaves: ({ sewn }) => sewn.tissus,
  'bottoms/shorts': ({ sewn }) => forgeBottoms('shorts', sewn), 'bottoms/trousers': ({ sewn }) => forgeBottoms('trousers', sewn),
  ...Object.fromEntries(Object.keys(SHOES).map((kind) => [`shoes/${kind}`, ({ sewn }) => forgeShoes(kind, sewn)])),
  ...Object.fromEntries(Object.keys(MODELS).filter((kind) => !MODELS[kind].late).map((kind) => [`garments/${kind}`, ({ sewn }) => forgeGarment(kind, sewn)])),
};

/** Pièces de src/assets/vestiaire, une par fichier : l'atelier ne les charge que si on les choisit. */
export const VESTIAIRE = Object.fromEntries([
  ...Object.keys(MODELS).filter((kind) => MODELS[kind].late).map((kind) => [`hauts/${kind}`, (sewn) => forgeGarment(kind, sewn)]),
  ...Object.keys(SOUPLES).filter((kind) => !SOUPLES[kind].file).map((kind) => [`${JUPES[kind] ? 'jupes' : 'pantalons'}/${kind}`, (sewn) => forgeDraped(kind, sewn)]),
  ...Object.keys(VESTES).map((kind) => [`vestes/${kind}`, (sewn) => forgeVeste(kind, sewn)]),
]);

/** Range des pièces `{ 'garments/tee': … }` dans l'arborescence lue par `parseGeometry`. */
export function arrange(pieces) {
  const tree = {};
  for (const [address, piece] of Object.entries(pieces)) {
    const [family, name] = address.split('/');
    if (name) tree[family] = { ...tree[family], [name]: piece }; else tree[family] = piece;
  }
  return tree;
}
