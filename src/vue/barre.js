// Barre de la vue : repère, modes d'affichage, outils de la griffe, annuler et rétablir, aide-mémoire des touches.
import { button, choices, h } from '../ui/dom.js';
import { MODES } from './calculs.js';
import { ICONS } from './icones.js';

export const DISPLAY = [
  { id: 'fil', label: 'Fil de fer' }, { id: 'argile', label: 'Argile' }, { id: 'matiere', label: 'Matière' }, { id: 'rendu', label: 'Rendu réaliste' },
];
const KEYS = [['Clic glissé', 'Tourner autour'], ['Molette', 'Zoomer'], ['1 · 3 · 7', 'Face, profil, dessus'], ['Ctrl 1', 'Dos'], ['0', 'Recadrer'], ['Z', 'Mode d’affichage suivant'], ['G · R · S', 'Déplacer, tourner, agrandir la griffe'], ['Entrée · Échap', 'Valider, renoncer'], ['Ctrl Z · Ctrl Maj Z', 'Annuler, rétablir']];
const tool = (icon, label, key, onClick) => h('button', { type: 'button', class: 'vue-outil', title: `${label} (${key})`, 'aria-label': label, 'aria-keyshortcuts': key.replace('Ctrl ', 'Control+').replace('Maj ', 'Shift+'), onClick }, ICONS[icon]());

/** @param {{ gizmo: object, onMode: Function, onTransform: Function, history: object }} options */
export function createBar({ gizmo, onMode, onTransform, history }) {
  const modes = choices({ legend: 'Mode d’affichage', hideLegend: true, kind: 'modes', onChange: onMode, options: DISPLAY.map(({ id, label }) => ({ id, title: `${label} (Z)`, content: [ICONS[id](), h('span', { class: 'invisible' }, label)] })) });
  const name = h('span', { class: 'mode-nom', 'aria-hidden': 'true' });
  const undo = tool('annuler', 'Annuler', 'Ctrl Z', () => history.undo()), redo = tool('retablir', 'Rétablir', 'Ctrl Maj Z', () => history.redo());
  const tools = h('div', { class: 'vue-griffe', role: 'group', 'aria-label': 'Griffe choisie' }, Object.entries(MODES).map(([id, m]) => tool(id, m.label, m.key.toUpperCase(), () => onTransform(id))));
  const keys = h('div', { class: 'touches', id: 'touches', popover: 'auto' }, h('h2', {}, 'Au clavier'), h('dl', {}, KEYS.flatMap(([k, what]) => [h('dt', {}, k), h('dd', {}, what)])));
  const help = h('button', { type: 'button', class: 'vue-outil touches-aide', title: 'Touches', 'aria-label': 'Voir les touches', popovertarget: 'touches' }, '?');
  const state = h('p', { class: 'vue-etat', role: 'status', hidden: true });
  const corner = h('div', { class: 'vue-coin' }, gizmo.root, modes.root, name);
  const side = h('div', { class: 'vue-cote' }, h('div', { class: 'vue-pas', role: 'group', 'aria-label': 'Historique' }, undo, redo), tools, help);
  const root = h('section', { class: 'vue', 'aria-label': 'Vue 3D', hidden: true }, side, corner, state, keys);
  const refresh = () => { undo.disabled = !history.canUndo; redo.disabled = !history.canRedo; };
  history.subscribe(refresh); refresh();
  return {
    root,
    setMode(id) { modes.set(id); name.textContent = DISPLAY.find((d) => d.id === id).label; },
    /** Un mode absent de l'étape en cours se grise. */
    allow(id, on) { const item = modes.items.find((i) => i.id === id); item.input.disabled = !on; },
    showTools(on) { tools.hidden = !on; },
    /** Pendant une transformation : ce qu'on fait, la valeur, et comment finir. */
    showLive(live, { hint, touch, onConfirm, onCancel } = {}) {
      state.hidden = !live;
      tools.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(Object.keys(MODES)[i] === live?.mode)));
      if (!live) { state.replaceChildren(); return; }
      if (!state.childElementCount || state.dataset.mode !== live.mode) {
        state.dataset.mode = live.mode;
        state.replaceChildren(h('b', {}, MODES[live.mode].label), h('output', {}), h('span', { class: 'vue-conseil' }, hint), ...(touch ? [button('Valider', onConfirm, 'discret')] : []), button('Renoncer', onCancel, 'discret'));
      }
      state.querySelector('output').textContent = live.text ? `${live.value} (${live.text})` : live.value;
    },
  };
}
