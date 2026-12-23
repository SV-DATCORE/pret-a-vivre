// Les pièces de tissu d'une tenue, pour ceux qui la recopient : fichier 3D et rendu réaliste.
import { smoothstep } from '../core/sdf.js';
import { layered, normalsOf } from './couches.js';
import { bottomsOf, drapedDesign, MODELS, vesteDesign, vesteOf, VESTES, WAIST } from './models.js';
import { SOUPLES } from './souples.js';

const DEEP = 0.035; // au-delà de cette profondeur sous un bord, le tissu de dessous ne se verra jamais : on le retire
const PUSH = 0.006, SOON = 0.03; // recul du tissu de dessous sous celui de dessus, et profondeur où il est entier, en mètres

/**
 * @param {{ garments: object, drapes: object, vestes: object }} studio @param {object} design tenue résolue
 * @returns {{ label: string, garment: object, design: object, role: 'haut'|'bas'|'veste' }[]} de la plus couverte à la plus visible ;
 *   `design` : la pièce vue seule ; le haut porte les logos
 */
export function wornPieces({ garments, drapes, vestes }, design) {
  const bottom = bottomsOf(design), kind = vesteOf(design), lower = drapes.get(bottom), over = vestes.get(kind);
  const shirt = { label: MODELS[design.type].label, garment: garments[design.type], design, role: 'haut' };
  const skirt = lower && { label: SOUPLES[bottom].label, garment: lower, design: drapedDesign(design), role: 'bas' };
  const jacket = over && { label: VESTES[kind].label, garment: over, design: vesteDesign(design), role: 'veste' };
  return [...(design.port === 'rentre' ? [shirt, skirt] : [skirt, shirt]), jacket].filter(Boolean);
}

/**
 * Range un tissu sous ceux qui le couvrent, au repos : il recule un peu, pour ne jamais les percer. Rentré, un haut est coupé à la ceinture ;
 * il ne passe donc pas sous le bas.
 * @param {{ position: Float32Array, simTris: Uint32Array, role?: string }} part @param {{ position: Float32Array, simTris: Uint32Array, role?: string }[]} above une veste plaque un haut plus ample qu'elle
 * @returns {{ position: Float32Array, hidden: Float32Array }} `hidden` : profondeur de chaque point sous le bord d'un autre, en mètres
 */
export function tuckedUnder({ position, simTris, role }, above) {
  const hidden = new Float32Array(position.length / 3), press = new Float32Array(hidden.length);
  for (const over of above) { const under = layered({ position, tris: simTris }, { position: over.position, tris: over.simTris }, { tight: role === 'haut' && over.role === 'veste' }); under.hidden.forEach((v, i) => { hidden[i] = Math.max(hidden[i], v); }); under.press?.forEach((v, i) => { press[i] = Math.max(press[i], v); }); }
  if (!hidden.some(Boolean)) return { position, hidden };
  const normal = normalsOf(position, simTris);
  return { hidden, position: position.map((v, k) => { const i = Math.floor(k / 3); return v - normal[k] * Math.max(PUSH * smoothstep(0, SOON, hidden[i]), press[i]); }) };
}

/** Dit si un triangle se voit. `depth(i)` : profondeur sous un autre tissu ; `height(i)`, `wide(i)` : place au repos ; `trunk` : demi-largeur du buste, pour un haut rentré. */
export const shownIn = ({ depth, height, wide, trunk = null }) => (tri) => tri.some((i) => depth(i) < DEEP) && (trunk === null || tri.some((i) => height(i) >= WAIST || wide(i) > trunk));
