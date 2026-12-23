// Fenêtre de tournage : montre le fichier en train d'être fabriqué, avec sa progression.
import { FORMATS } from '../export/index.js';
import { button, h } from './dom.js';

const PREVIEW = 440;

export function createFilm(dialog) {
  let abort = null;
  const cancel = () => abort?.abort(new DOMException('Annulé', 'AbortError'));
  const title = h('h2', { id: 'tournage-titre' }), view = h('canvas', { 'aria-hidden': 'true' }), bar = h('progress', { max: '100', 'aria-labelledby': 'tournage-titre' }), stop = button('Annuler', cancel, 'discret');
  dialog.append(view, title, bar, h('p', { class: 'aide' }, 'Gardez cet onglet ouvert : tout se fabrique sur votre appareil.'), stop);
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); if (!stop.hidden) cancel(); });
  return {
    open(format) {
      abort = new AbortController();
      title.textContent = FORMATS[format].busy; bar.value = 0; stop.hidden = !FORMATS[format].cancelable; view.hidden = true;
      dialog.showModal();
      return abort.signal;
    },
    progress(p, source) {
      bar.value = p * 100;
      if (!source) return;
      const width = Math.round((PREVIEW * source.width) / source.height);
      if (view.width !== width) Object.assign(view, { width, height: PREVIEW });
      view.hidden = false; view.getContext('2d').drawImage(source, 0, 0, width, PREVIEW);
    },
    close() { dialog.close(); abort = null; },
  };
}
