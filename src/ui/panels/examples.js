// Étape Collection : le portant, avec chaque passage à essayer ou à télécharger tel quel, et le vestiaire du visiteur.
import { PARADE, PASSAGES } from '../../collection.js';
import { hexOf } from '../../config.js';
import { isWhole } from '../../garment/models.js';
import { button, choices, h } from '../dom.js';
import { downloadRows } from './show.js';
import { createVestiairePanel } from './vestiaire.js';

const find = (id) => PASSAGES.find((p) => p.id === id);
// Les teintes portées, sans répétition : une robe n'a pas de bas.
const shades = ({ type, corps, second, bas }) => [...new Set(isWhole(type) ? [corps, second] : [corps, second, bas])];
const row = ({ title, note, design }) => h('span', { class: 'exemple' }, h('b', {}, title), h('span', {}, note),
  h('i', { class: 'teintes', 'aria-hidden': 'true' }, shades(design).map((id) => h('i', { class: 'pastille', style: { background: hexOf(id) } }))));

const RAILS = [{ id: 'maison', label: 'La maison' }, { id: 'vestiaire', label: 'Votre vestiaire' }];

export function createExamplesPanel({ store, studio, download, go, vestiaire, share, notify }) {
  let chosen = null;
  const list = choices({ legend: 'Choisissez un passage', hideLegend: true, kind: 'liste', options: PASSAGES.map((p) => ({ id: p.id, content: row(p) })), onChange: (id) => select(id) });
  const story = h('p', { class: 'recit', role: 'status' }), title = h('h3', {});
  const files = downloadRows((format) => { const { title: name, design, logo } = find(chosen); download({ format, title: name, look: { design, logo, placements: {} } }); }, 'Télécharger ce passage');
  const own = createVestiairePanel({ vestiaire, share, notify, go }), rails = choices({ legend: 'Portant', hideLegend: true, kind: 'onglets', options: RAILS, onChange: (id) => open(id) });
  const house = h('div', { class: 'volet' }, h('p', { class: 'aide' }, 'La première collection de la maison : six passages, dans l’ordre du défilé.'), button('Voir le grand défilé', () => go(PARADE), 'plein'), list.root, story,
    button('Essayer cette tenue', () => { store.dispatch('applyExample', chosen); go('tenue'); }, 'principal'), title, files);
  const root = h('div', { class: 'panneau' }, h('h2', { tabindex: '-1' }, 'La collection'), rails.root, house, own.root);
  function open(id) { rails.set(id); house.hidden = id !== 'maison'; own.root.hidden = id !== 'vestiaire'; }
  open('maison');
  function select(id) { chosen = id; list.set(id); story.textContent = find(id).story; title.textContent = `Télécharger « ${find(id).title} »`; studio.focusExample(id); }
  return { root, spools: [], select: (id) => { open('maison'); select(id); }, open, update(state, before) { if (state.step === 'exemples' && before?.step !== 'exemples') select(chosen ?? PASSAGES[0].id); } };
}
