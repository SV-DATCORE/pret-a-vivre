// Étape Exemples : le portant, avec chaque tenue à essayer ou à télécharger telle quelle.
import { EXAMPLES } from '../../config.js';
import { button, choices, h } from '../dom.js';
import { downloadRows } from './show.js';

const find = (id) => EXAMPLES.find((e) => e.id === id);

export function createExamplesPanel({ store, studio, download, go }) {
  let chosen = null;
  const list = choices({ legend: 'Choisissez une tenue', hideLegend: true, kind: 'liste', options: EXAMPLES.map((e) => ({ id: e.id, content: h('span', { class: 'exemple' }, h('b', {}, e.title), h('span', {}, e.note)) })), onChange: (id) => select(id) });
  const title = h('h3', {});
  const files = downloadRows((format) => { const { title: name, design, logo } = find(chosen); download({ format, title: name, look: { design, logo, placements: {} } }); }, 'Télécharger cet exemple');
  const root = h('div', { class: 'panneau' }, h('h2', { tabindex: '-1' }, 'Le portant'), h('p', { class: 'aide' }, 'Cinq tenues déjà prêtes. Essayez-les, ou emportez leurs fichiers.'), list.root,
    button('Essayer cette tenue', () => { store.dispatch('applyExample', chosen); go('tenue'); }, 'principal'), title, files);
  function select(id) { chosen = id; list.set(id); title.textContent = `Télécharger « ${find(id).title} »`; studio.focusExample(id); }
  return { root, spools: [], select, update(state, before) { if (state.step === 'exemples' && before?.step !== 'exemples') select(chosen ?? EXAMPLES[0].id); } };
}
