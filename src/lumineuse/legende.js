// Ce que l'on lit pendant la scène de la table lumineuse : une phrase par geste, et de quoi passer.
import { button, h } from '../ui/dom.js';
import './legende.css';

/** @param {{ root: HTMLElement, onSkip: () => void }} options */
export function createLegende({ root, onSkip }) {
  const words = h('p', { class: 'mot', role: 'status' }), skip = button('Passer', () => onSkip(), 'trait');
  const section = h('section', { class: 'legende', 'aria-label': 'La table lumineuse', hidden: true }, words, skip);
  root.append(section);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !section.hidden && !e.defaultPrevented) { e.preventDefault(); onSkip(); } });
  return {
    /** @param {string|null} mot la phrase du moment ; rien : la scène est finie */
    say(mot) {
      const began = Boolean(mot) && section.hidden;
      section.hidden = !mot;
      if (mot) document.body.dataset.coupe = 'oui'; else delete document.body.dataset.coupe;
      words.textContent = mot ?? '';
      // Chaque phrase s'écrit à son tour, même quand la suivante est déjà là.
      words.getAnimations().forEach((a) => { a.cancel(); a.play(); });
      if (began) skip.focus({ preventScroll: true });
    },
    /** Marges que la phrase et l'en-tête prennent sur la scène, en pixels. */
    insets() { const top = document.querySelector('.entete').getBoundingClientRect().bottom, low = section.getBoundingClientRect().top; return { left: 0, right: 0, top: top * 0.6, bottom: Math.max(0, innerHeight - low) }; },
  };
}
