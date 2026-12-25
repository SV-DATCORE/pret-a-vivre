// La couche lisible du monde : une légende par halte et le fil de navigation avec ses nœuds.
import { h, svg } from '../ui/dom.js';
import { LAST, STOPS } from './voyage.js';

const NAMES = { seuil: 'Le seuil', aiguille: 'L’aiguille', toile: 'La toile', couleur: 'La couleur', defile: 'Le défilé', atelier: 'L’atelier' };
const REACH = 0.3, THREAD = 'M10 0C10 40 3 58 10 100S17 160 10 200 3 260 10 300 17 358 10 400 3 460 10 500';
const DYE_TIME = 2200;

const INKED = 0.5; // part de couleur à partir de laquelle le texte n'est plus sur du papier

/** Couleur du décor à cet endroit du fil : elle décide de celle du texte. @param {number} t place sur le fil @param {number} [life] part de l'image que la couleur a gagnée, au réveil */
export const toneAt = (t, life = 1) => (t < 1.46 ? (life < INKED ? 'papier' : 'garance') : t < 3.5 ? 'perle' : 'nuit');

/** @param {{ root: HTMLElement, onGo: (stop: number) => void }} options */
export function createVisit({ root, onGo }) {
  const chapters = STOPS.map((id) => root.querySelector(`[data-halte="${id}"]`));
  const knots = STOPS.map((id, i) => h('button', { type: 'button', class: 'noeud', style: { '--place': String(i / LAST) }, onClick: () => onGo(i) }, h('span', {}, NAMES[id])));
  const line = () => svg('path', { d: THREAD, pathLength: '1' }), drawn = line();
  drawn.setAttribute('class', 'tire');
  root.querySelector('.fil').append(svg('svg', { viewBox: '0 0 20 500', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, line(), drawn), ...knots);
  root.querySelectorAll('[data-vers]').forEach((node) => node.addEventListener('click', (e) => {
    const stop = STOPS.indexOf(node.dataset.vers);
    // Au clavier (`detail` nul), le bouton va disparaître : le focus passe au nœud de la halte demandée.
    if (!e.detail) knots[stop].focus({ preventScroll: true });
    onGo(stop);
  }));
  const said = root.querySelector('.bain');
  // Un élément masqué ne garde pas le clavier : le nœud de la halte en cours le reprend.
  const catchFocus = (near) => { const held = document.activeElement; if (held && held !== document.body && (held.closest('[inert]') || !held.checkVisibility({ visibilityProperty: true }))) knots[near].focus({ preventScroll: true }); };
  let shown = null, stop = -1, tone = '', timer = 0, spreading = false;
  return {
    /** @param {number} t place sur le fil @param {number} life part de l'image que la couleur a gagnée */
    update(t, life) {
      const near = Math.round(t), here = Math.abs(t - near) < REACH ? near : -1, next = toneAt(t, life);
      root.style.setProperty('--tire', (t / LAST).toFixed(4));
      if (next !== tone) { tone = next; document.body.dataset.ton = tone; }
      if (spreading !== (life > 0 && life < 1)) { spreading = !spreading; document.body.toggleAttribute('data-reveil', spreading); }
      if (near !== stop) {
        stop = near; document.body.dataset.halte = STOPS[near];
        knots.forEach((node, i) => { if (i === near) node.setAttribute('aria-current', 'step'); else node.removeAttribute('aria-current'); });
        catchFocus(near);
      }
      if (here === shown) return;
      shown = here;
      chapters.forEach((node, i) => { node.classList.toggle('la', i === here); node.inert = i !== here; });
      catchFocus(near);
    },
    /** Annonce le bain où l'on vient de tremper une robe. */
    dye(name) { said.textContent = name; said.classList.add('la'); clearTimeout(timer); timer = setTimeout(() => said.classList.remove('la'), DYE_TIME); },
  };
}
