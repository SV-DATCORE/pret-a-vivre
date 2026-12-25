// L'onglet Finitions : les garnitures cousues, la griffe et le flocage, côte à côte. La griffe est une finition parmi d'autres.
import { bottomsOf, isImported, MODELS, vesteOf, VESTES } from '../../garment/models.js';
import { nameOf } from '../../garment/souples.js';
import { TRIMS } from '../../garment/tailoring.js';
import { choices, h } from '../dom.js';
import { createFinishes } from './finitions.js';

/** Nom de chaque pièce portée. */
export const NAMES = { haut: (d) => MODELS[d.type].label, bas: (d) => nameOf(bottomsOf(d)), veste: (d) => VESTES[vesteOf(d)].label };
/** Les genres de finition, par réglage ouvert (`tab` de l'état). */
export const FINISHING = { garnitures: 'Garnitures', logo: 'Griffe', flocage: 'Flocage' };
/** Onglet sous lequel se range un réglage. @param {string} tab @returns {string} */
export const tabOf = (tab) => (tab in FINISHING ? 'finitions' : tab);

/** Finition à rouvrir : la dernière regardée, sauf le flocage, que seul un maillot porte. @param {string} last @param {{ type: string }} design */
export const reopened = (last, { type }) => (last === 'flocage' && type !== 'maillot' ? 'garnitures' : last);

/** Le choix du genre. @param {(tab: string) => void} onPick */
export function createKinds(onPick) {
  const { root, items, set } = choices({ legend: 'Genre de finition', hideLegend: true, kind: 'bascule', options: Object.entries(FINISHING).map(([id, label]) => ({ id, label })), onChange: onPick });
  return {
    root,
    update({ design, tab }) {
      root.hidden = tabOf(tab) !== 'finitions'; set(tab);
      items.find((i) => i.id === 'flocage').label.hidden = design.type !== 'maillot';
    },
  };
}

/** Ce qui se coud sur la tenue : ses bords, sa poche, puis les garnitures de chaque pièce. @param {{ store: object, studio: object }} context */
export function createTrimmings({ store, studio }) {
  const edge = choices({ legend: 'Bords', kind: 'coupes', options: Object.entries(TRIMS).map(([id, label]) => ({ id, label })), onChange: (galon) => store.dispatch('setDesign', { galon }) });
  const pocket = choices({ legend: 'Poche', kind: 'puces', hideLegend: true, multiple: true, options: [{ id: 'poche', label: 'Poche poitrine' }], onChange: (_, poche) => store.dispatch('setDesign', { poche }) });
  const finishes = createFinishes({ store, studio, names: NAMES });
  return {
    root: h('div', { class: 'volet' }, edge.root, pocket.root, finishes.root),
    update(state) {
      const { design } = state;
      edge.root.hidden = isImported(design.type); edge.set(design.galon);
      pocket.root.hidden = design.type !== 'chemise'; pocket.set(design.poche ? ['poche'] : []);
      finishes.update(state);
    },
  };
}
