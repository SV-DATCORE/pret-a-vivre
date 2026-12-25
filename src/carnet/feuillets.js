// L'ordre du carnet : le sommaire d'abord, puis une double page par création. Des fonctions pures.
import { differences } from '../versions/ecart.js';
import { isDrawn } from '../vestiaire/patron.js';

export const AT_ONCE = 12; // images d'un sommaire prêtes dès l'ouverture : ce qu'un téléphone en montre sans dérouler
export const GRID = 9; // portraits par page de sommaire

const chunks = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

/**
 * Les doubles pages, dans l'ordre. La première garde sa page de gauche pour le titre ; un long sommaire continue sur les suivantes.
 * @param {object[]} items pages du carnet, la plus récente d'abord @param {boolean} [single] une seule page à l'écran : le sommaire y tient d'un bloc, on le fait défiler
 * @returns {{ key: string, left?: object[], right?: object[], page?: object, folio?: number }[]}
 */
export function spreadsOf(items, single = false) {
  const parts = single ? [items] : chunks(items, GRID), [first = [], ...rest] = parts;
  const contents = [{ key: 'sommaire', left: [], right: first }, ...chunks(rest, 2).map(([left, right = []], i) => ({ key: `sommaire-${i + 2}`, left, right }))];
  return [...contents, ...items.map((page, i) => ({ key: page.id, page, folio: i + 1 }))];
}
/** Où est cette double page ? Celle qu'on vient de supprimer laisse la place à sa voisine. @param {object[]} spreads @param {string} key @param {number} [near] son ancien rang */
export function placeOf(spreads, key, near = 0) {
  const at = spreads.findIndex((s) => s.key === key);
  return at >= 0 ? at : Math.min(Math.max(near, 0), spreads.length - 1);
}

/** Ce qui sépare deux versions gardées, en mots. @param {object} a @param {object} b @returns {string[]} */
export function changesBetween(a, b) {
  const { creation: from } = a, { creation: to } = b, recut = from.design.type !== to.design.type && isDrawn(from.design.type) && isDrawn(to.design.type);
  // Un dessin retouché change de nom, pas de pièce : c'est sa coupe qui a bougé.
  const named = new Set(differences(from, recut ? { ...to, design: { ...to.design, type: from.design.type } } : to));
  if (recut) named.add('coupe');
  if ((a.mark ?? '') !== (b.mark ?? '')) named.add('griffe');
  if (from.mannequin !== to.mannequin || from.silhouette !== to.silhouette) named.add('mannequin');
  if (from.set !== to.set) named.add('salle');
  return [...named];
}
