// Étape Défilé : mouvement, modèle, décor, effet fenêtre et téléchargements.
import { ANIMATIONS, HAIRS, SETS, SKINS } from '../../config.js';
import { FORMATS } from '../../export/index.js';
import { button, choices, h } from '../dom.js';

const FOLLOW = 'Suivre ma tête avec la caméra', UNFOLLOW = 'Arrêter la caméra';
const round = (color) => h('i', { class: 'rond', style: { '--teinte': color } });

export const downloadRows = (onPick, label) => h('div', { class: 'telechargements', role: 'group', 'aria-label': label },
  Object.entries(FORMATS).map(([id, f]) => h('button', { type: 'button', class: 'fichier', onClick: () => onPick(id) }, h('b', {}, f.label), h('span', {}, f.detail))));

// Effet fenêtre, avec ou sans caméra.
function createWindowControls({ store, windowMode, notify }) {
  const camera = button(FOLLOW, async () => {
    camera.disabled = true;
    try { if (windowMode.camera) windowMode.stopCamera(); else await windowMode.startCamera(); } catch (e) { notify(e.message); }
    camera.disabled = false; camera.textContent = windowMode.camera ? UNFOLLOW : FOLLOW;
  }, 'discret');
  const toggle = h('input', { type: 'checkbox', role: 'switch', id: 'effet-fenetre', onChange: (e) => store.dispatch('set', { window: e.target.checked }) });
  const more = h('div', { class: 'suite', hidden: true }, camera, h('p', { class: 'aide' }, 'L’image de la caméra est analysée sur votre appareil. Elle n’est ni envoyée ni gardée.'));
  const label = h('label', { for: 'effet-fenetre' }, h('b', {}, 'Effet fenêtre'), h('span', { class: 'aide' }, 'Bougez la souris ou inclinez le téléphone : l’écran devient une vitrine.'));
  return {
    root: h('div', { class: 'groupe' }, h('div', { class: 'interrupteur' }, label, toggle), more),
    update(on) { toggle.checked = on; more.hidden = !on; camera.textContent = windowMode.camera ? UNFOLLOW : FOLLOW; camera.disabled = false; },
  };
}

export function createShowPanel({ store, download, windowMode, notify }) {
  const set = (key) => (value) => store.dispatch('set', { [key]: value });
  const move = choices({ legend: 'Mouvement', hideLegend: true, kind: 'bascule mouvements', options: Object.entries(ANIMATIONS).map(([id, label]) => ({ id, label })), onChange: set('animation') });
  const skin = choices({ legend: 'Teint', kind: 'ronds', options: SKINS.map((s, i) => ({ id: i, title: s.label, content: [round(s.hex), h('span', { class: 'invisible' }, s.label)] })), onChange: set('skin') });
  const hair = choices({ legend: 'Coiffure', kind: 'puces', options: HAIRS, onChange: set('hair') });
  const jewelry = choices({ legend: 'Boucles d’oreilles', kind: 'puces', options: [{ id: 'sans', label: 'Sans' }, { id: 'creoles', label: 'Créoles' }, { id: 'perles', label: 'Perles' }], onChange: set('bijoux') });
  const decor = choices({
    legend: 'Décor', kind: 'decors', onChange: set('set'),
    options: Object.entries(SETS).map(([id, s]) => ({
      id, content: [h('i', { class: `baie ${id}`, 'aria-hidden': 'true' }), s.label],
    })),
  });
  const vitrine = createWindowControls({ store, windowMode, notify });
  const root = h('div', { class: 'panneau' }, h('h2', { tabindex: '-1' }, 'Le défilé'), move.root, decor.root, skin.root, hair.root, jewelry.root, vitrine.root,
    h('h3', {}, 'Télécharger'), downloadRows((format) => download({ format }), 'Télécharger votre création'));
  return {
    root, spools: [],
    update(state) { move.set(state.animation); skin.set(state.skin); hair.set(state.hair); jewelry.set(state.bijoux); decor.set(state.set); vitrine.update(state.window); },
  };
}
