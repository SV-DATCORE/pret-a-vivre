// Étape Défilé : mouvement, modèle, décor, effet fenêtre et téléchargements.
import { TENDANCES } from '../../body/tendances.js';
import { PARADE } from '../../collection.js';
import { ANIMATIONS, MANNEQUINS, SETS } from '../../config.js';
import { FORMATS } from '../../export/index.js';
import { button, choices, h } from '../dom.js';
import { createSilhouettePicker } from './silhouettes.js';
import { createKeepBlock } from './garder.js';

const FOLLOW = 'Suivre ma tête avec la caméra', UNFOLLOW = 'Arrêter la caméra';

// Le patron ne sort pas d'un tournage : il a sa propre fenêtre.
const ROWS = { ...FORMATS, patron: { label: 'Patron à coudre', detail: 'PDF à l’échelle 1, avec le métrage' } };
export const downloadRows = (onPick, label) => h('div', { class: 'telechargements', role: 'group', 'aria-label': label },
  Object.entries(ROWS).map(([id, f]) => h('button', { type: 'button', class: 'fichier', onClick: () => onPick(id) }, h('b', {}, f.label), h('span', {}, f.detail))));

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

// Les gestes du moment, au bout de la piste ou sur le socle. Une seule réponse à la fois, avec les mouvements de la maison.
function createTrends({ onChange }) {
  const group = (kind, legend) => choices({ legend, kind: 'tendances', onChange, options: Object.entries(TENDANCES).filter(([, t]) => t.kind === kind).map(([id, { label, note }]) => ({ id, label, title: note })) });
  const groups = [group('defile', 'Tendances au défilé'), group('pose', 'Tendances en pose'), group('danse', 'Danses')], note = h('p', { class: 'aide', 'aria-live': 'polite' });
  return {
    root: h('div', { class: 'groupe' }, groups.map((g) => g.root), note),
    // La note n'est réécrite que si elle change : un lecteur d'écran la relirait à chaque réglage.
    set(id) { const text = TENDANCES[id]?.note ?? 'Des gestes relevés dans les vidéos de mode de 2026.'; groups.forEach((g) => g.set(id)); if (note.textContent !== text) note.textContent = text; },
  };
}

export function createShowPanel({ store, download, windowMode, notify, go, vestiaire, share, carnet }) {
  const set = (key) => (value) => store.dispatch('set', { [key]: value });
  const move = choices({ legend: 'Mouvement', hideLegend: true, kind: 'bascule mouvements', options: Object.entries(ANIMATIONS).map(([id, label]) => ({ id, label })), onChange: set('animation') });
  const trends = createTrends({ onChange: set('animation') });
  const body = createSilhouettePicker({ onChange: set('silhouette') });
  const finish = choices({ legend: 'Mannequin', kind: 'ronds', options: MANNEQUINS.map((m) => ({ id: m.id, title: m.label, content: [h('i', { class: `rond ${m.id}`, style: { '--teinte': m.hex } }), h('span', { class: 'invisible' }, m.label)] })), onChange: set('mannequin') });
  const decor = choices({
    legend: 'Décor', kind: 'decors', onChange: set('set'),
    options: Object.entries(SETS).map(([id, s]) => ({
      id, content: [h('i', { class: `baie ${id}`, 'aria-hidden': 'true' }), s.label],
    })),
  });
  const vitrine = createWindowControls({ store, windowMode, notify });
  const keeping = createKeepBlock({ vestiaire, share, notify, carnet });
  const root = h('div', { class: 'panneau' }, h('h2', { tabindex: '-1' }, 'Le défilé'), move.root, trends.root, button('Faire défiler la collection', () => go(PARADE), 'clair'), decor.root, keeping.root, body.root, finish.root, vitrine.root,
    h('h3', {}, 'Télécharger'), downloadRows((format) => download({ format }), 'Télécharger votre création'));
  return {
    root, spools: [],
    update(state, before) { keeping.update(state, before); move.set(state.animation); trends.set(state.animation); finish.set(state.mannequin); body.set(state.silhouette); decor.set(state.set); vitrine.update(state.window); },
  };
}
