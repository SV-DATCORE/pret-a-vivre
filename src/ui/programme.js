// Le programme du grand défilé : le nom de chaque passage, son rang, et de quoi quitter, revoir ou essayer.
import { PASSAGES } from '../collection.js';
import { button, h } from './dom.js';
import './programme.css';

const COUNT = PASSAGES.length, NAME = 'Le grand défilé', DARK = ['baisse', 'noir'];

/** @param {{ root: HTMLElement, onJump: (index: number) => void, onTry: (id: string) => void, onQuit: () => void }} options */
export function createProgramme({ root, onJump, onTry, onQuit }) {
  let index = -1;
  const rank = h('p', { class: 'rang' }), title = h('h2', { tabindex: '-1' }, NAME), note = h('p', { class: 'mot' });
  const card = h('div', { class: 'affiche', role: 'status' }, rank, title, note);
  const dots = PASSAGES.map((p, i) => h('button', { type: 'button', class: 'passe', 'aria-label': `Passage ${i + 1}, ${p.title}`, title: p.title, onClick: () => onJump(i) }));
  const again = button('Revoir le défilé', () => onJump(0), 'lumiere'), adopt = button('Essayer cette tenue', () => { if (index >= 0) onTry(PASSAGES[index].id); }, 'trait'), quit = button('Quitter le défilé', onQuit, 'trait');
  const section = h('section', { class: 'programme', id: 'programme', 'aria-label': NAME, hidden: true }, card, h('nav', { class: 'passes', 'aria-label': 'Passages' }, dots), h('div', { class: 'appels' }, again, adopt, quit));
  root.append(section);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !section.hidden && !e.defaultPrevented) onQuit(); });

  const write = (i) => {
    const { title: name, note: words } = PASSAGES[i] ?? { title: NAME, note: '' };
    index = i; rank.textContent = i < 0 ? '' : `Passage ${i + 1} sur ${COUNT}`; title.textContent = name; note.textContent = words;
    dots.forEach((node, k) => { if (k === i) node.setAttribute('aria-current', 'step'); else node.removeAttribute('aria-current'); });
  };
  return {
    // Le programme se referme vierge : le prochain défilé ne commence pas sur le nom d'un ancien passage.
    show(on) { section.hidden = !on; if (!on) { write(-1); delete document.body.dataset.salle; } },
    /** @param {{ index: number, phase: string }} passage */
    update(passage) {
      const dark = DARK.includes(passage.phase), over = passage.phase === 'fin';
      if (passage.index >= 0 && passage.index !== index) write(passage.index);
      // Le nom s'écrit dans le noir, avant que la tenue paraisse.
      card.classList.toggle('la', passage.phase !== 'baisse' && passage.index >= 0);
      // « Revoir » disparaît quand on l'a pressé : le clavier passe au nom du passage.
      if (!over && document.activeElement === again) title.focus({ preventScroll: true });
      again.hidden = !over; adopt.disabled = passage.index < 0;
      if (dark) document.body.dataset.salle = 'noire'; else delete document.body.dataset.salle;
    },
  };
}
