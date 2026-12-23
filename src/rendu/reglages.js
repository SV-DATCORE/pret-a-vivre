// Réglages du rendu réaliste, en bande sous la scène : avancement, lumière, focale, flou et enregistrement.
import { button, choices, h } from '../ui/dom.js';

export const FOCALS = [{ id: 35, label: '35' }, { id: 45, label: '45' }, { id: 70, label: '70' }];
const COUNT = new Intl.NumberFormat('fr-FR');

function slider(id, label, props, onInput) {
  return h('div', { class: 'rendu-reglage' }, h('label', { for: id }, label), h('input', { type: 'range', id, ...props, onInput: (e) => onInput(Number(e.target.value)) }));
}

/** @param {{ onLight: Function, onBlur: Function, onFocal: Function, onSave: Function, settings: object }} options */
export function createSettings({ onLight, onBlur, onFocal, onSave, settings }) {
  const bar = h('progress', { max: '100', value: '0', 'aria-label': 'Avancement du rendu' }), text = h('p', { class: 'rendu-etat', role: 'status' }), count = h('p', { class: 'rendu-compte' });
  const focal = choices({ legend: 'Focale (mm)', kind: 'focales', options: FOCALS, onChange: onFocal });
  focal.set(settings.focal);
  const save = button('Photo réaliste', onSave, 'principal');
  const root = h('section', { class: 'rendu', 'aria-label': 'Rendu réaliste', hidden: true }, bar,
    h('div', { class: 'rendu-titre' }, text, count),
    slider('rendu-lumiere', 'Lumière', { min: '-180', max: '180', step: '5', value: String(settings.light) }, onLight),
    slider('rendu-flou', 'Flou', { min: '0', max: '100', step: '5', value: String(settings.blur) }, onBlur),
    focal.root, save);
  let shown = '';
  return {
    root,
    /** Le lecteur d'écran n'entend que les changements d'état, pas chaque passe. */
    update(state, samples = 0, passes = 1) {
      if (state !== shown) { shown = state; text.textContent = state; }
      count.textContent = samples ? `${COUNT.format(samples)} / ${COUNT.format(passes)} passes` : '';
      bar.value = Math.min(100, (samples / passes) * 100);
    },
  };
}
