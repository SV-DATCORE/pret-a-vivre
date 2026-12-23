// Les finitions de l'établi : ce qu'on coud sur chaque pièce, choisi sur des vignettes photographiées dans Blender (scripts/passementerie.mjs).
import vignettesUrl from '../../assets/passementerie/vignettes.webp';
import { FIELDS, tints } from '../../garment/garnitures.js';
import { trimmable, trimsOf } from '../../garment/models.js';
import { PIECES } from '../../garment/retouches.js';
import { button, choices, h, handOver } from '../dom.js';
import './finitions.css';

/** Cases de l'image, dans l'ordre où elles y sont rangées : six par rangée. */
export const VIGNETTES = ['volant', 'perles', 'paillettes', 'zip', 'noeud', 'noeud-long', 'bouton-dore', 'bouton-nacre', 'bouton-corne', 'bouton-strass', 'bouton-perle', 'bouton-tissu'];
const PER_ROW = 6, NONE = 'aucune';
/** Case qui montre un choix ; rien pour une couleur ou un fil. @param {string} field @param {string} id @returns {string|null} */
export const pictureOf = (field, id) => ({ fermeture: 'zip', noeud: id === 'dos' ? 'noeud-long' : 'noeud', boutons: `bouton-${id}`, ourlet: id, encolure: id, poignets: id })[field] ?? null;

function picture(name) {
  const i = VIGNETTES.indexOf(name);
  return h('span', { class: name ? 'vignette' : 'vignette nue', 'aria-hidden': 'true', style: name ? { 'background-image': `url("${vignettesUrl}")`, 'background-position': `${((i % PER_ROW) / (PER_ROW - 1)) * 100}% ${Math.floor(i / PER_ROW) * 100}%` } : {} });
}

function createField(field, onChange) {
  const { label, none, options } = FIELDS[field], ids = Object.keys(options), drawn = Boolean(pictureOf(field, ids[0]));
  const tile = (id, text) => ({ id, ...(drawn ? { content: h('span', { class: 'garniture' }, picture(id === NONE ? null : pictureOf(field, id)), text) } : { label: text }) });
  return { field, group: choices({ legend: label, kind: drawn ? 'garnitures' : 'puces', options: [tile(NONE, none), ...ids.map((id) => tile(id, options[id]))], onChange: (id) => onChange(field, id === NONE ? null : id) }) };
}

/** @param {{ store: object, studio: object, names: Record<string, (design: object) => string> }} context `names` : nom de chaque pièce portée */
export function createFinishes({ store, studio, names }) {
  let piece = 'haut';
  const selector = choices({ legend: 'Pièce à finir', kind: 'bascule', options: PIECES.map((id) => ({ id, label: '' })), onChange: (id) => { piece = id; update(store.get()); } });
  // Une garniture du dos se choisit en la voyant.
  const choose = (field, id) => { store.dispatch('trim', piece, { [field]: id }); if (id && ['noeud', 'fermeture'].includes(field)) studio.rig.to(id === 'dos' ? 'dos' : 'tenue', { speed: 2.4 }); };
  const fields = Object.keys(FIELDS).map((field) => createField(field, choose)), bare = button('Tout enlever', () => { store.dispatch('trim', piece, null); handOver(...fields.map(({ group }) => group.items.find(({ input }) => input.checked)?.input)); }, 'discret'), note = h('p', { class: 'aide' }, 'Le haut est rentré : sortez-le pour finir son ourlet.');
  function update({ design }) {
    const worn = PIECES.filter((id) => Object.keys(trimmable(design, id)).length); if (!worn.includes(piece)) piece = worn[0];
    selector.root.hidden = worn.length < 2;
    selector.items.forEach((item) => { item.label.hidden = !worn.includes(item.id); if (worn.includes(item.id)) item.label.lastChild.textContent = names[item.id](design); });
    selector.set(piece);
    const allowed = trimmable(design, piece), trims = trimsOf(design, piece);
    for (const { field, group } of fields) {
      group.root.hidden = !allowed[field] || (field === 'ton' && !tints(trims));
      group.items.forEach(({ id, label }) => { label.hidden = id !== NONE && !allowed[field]?.includes(id); });
      group.set(trims[field] ?? NONE);
    }
    bare.hidden = !Object.keys(trims).length; note.hidden = piece !== 'haut' || design.port !== 'rentre';
  }
  return { root: h('div', { class: 'groupe' }, selector.root, fields.map(({ group }) => group.root), note, bare), update };
}
