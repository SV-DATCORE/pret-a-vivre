// Une image vient d'être déposée : est-ce une tenue à coudre, un tissu à couper, ou une griffe à broder ?
import { button, h } from '../ui/dom.js';
import './table.css';

/** @param {HTMLElement} host @returns {(file: File) => Promise<'tenue'|'tissu'|'griffe'|null>} `null` si le visiteur referme */
export function createChoice(host) {
  let answer = null, settle = null;
  const end = (what) => { const done = settle; settle = null; done?.(what); };
  const image = h('img', { alt: 'Image déposée' }), pick = (what) => () => { answer = what; dialog.close(); };
  const dialog = h('dialog', { class: 'tc-choix', 'aria-labelledby': 'choix-titre', onClose: () => end(answer) }, image, h('h2', { id: 'choix-titre' }, 'Qu’en fait-on ?'),
    button('Une tenue, d’après ce dessin', pick('tenue'), 'principal'), button('Un tissu, à couper dans la tenue', pick('tissu'), 'clair'), button('Une griffe, à poser sur la tenue', pick('griffe'), 'clair'), button('Annuler', pick(null), 'discret'));
  host.append(dialog);
  return (file) => new Promise((resolve) => {
    // Une autre image déposée pendant la question remplace la première.
    end(null);
    const src = URL.createObjectURL(file);
    settle = (what) => { URL.revokeObjectURL(src); resolve(what); };
    answer = null; image.hidden = false; image.onerror = () => { image.hidden = true; }; image.src = src;
    if (!dialog.open) dialog.showModal();
  });
}
