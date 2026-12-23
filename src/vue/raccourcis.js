// Touches de la vue, reprises de Blender. Elles se taisent dès qu'on écrit ou qu'on règle quelque chose dans le panneau.
import { MODES, VIEWS } from './calculs.js';

const DIGIT = /^(?:Digit|Numpad)(\d)$/, FIELDS = 'input:not([type="radio"], [type="checkbox"], [type="range"]), textarea, select, [contenteditable]';

/** Action demandée par une touche, ou `null`. */
export function actionOf({ code = '', key = '', ctrlKey = false, metaKey = false, shiftKey = false, altKey = false }) {
  const ctrl = ctrlKey || metaKey, letter = key.toLowerCase();
  if (altKey) return null;
  if (ctrl && letter === 'z') return { do: shiftKey ? 'retablir' : 'annuler' };
  if (ctrl && letter === 'y') return { do: 'retablir' };
  const digit = DIGIT.exec(code)?.[1];
  if (digit === '1') return { do: 'vue', view: ctrl ? VIEWS.dos : VIEWS.face };
  if (ctrl) return null;
  if (digit === '3') return { do: 'vue', view: VIEWS.profil };
  if (digit === '7') return { do: 'vue', view: VIEWS.dessus };
  if (digit === '0') return { do: 'recadrer' };
  if (letter === 'z') return { do: 'mode' };
  const mode = Object.keys(MODES).find((id) => MODES[id].key === letter);
  return mode ? { do: 'transformer', mode } : null;
}

/** @param {{ active: () => boolean, scene: HTMLElement, bar: HTMLElement, transform: object, actions: Record<string, Function> }} options */
export function bindKeys({ active, scene, bar, transform, actions }) {
  addEventListener('keydown', (e) => {
    if (!active() || e.defaultPrevented) return;
    // Entrée sur un bouton l'actionne : « Renoncer » doit renoncer.
    const pressed = e.key === 'Enter' && e.target.closest?.('button');
    if (transform.live) { if (!pressed && transform.key(e)) e.preventDefault(); if (transform.live) return; }
    const on = document.activeElement, typing = on?.matches?.(FIELDS), action = actionOf(e);
    if (!action) return;
    // Dans un champ, Ctrl Z annule la frappe. Les touches seules n'agissent que depuis la scène.
    if (typing || (action.do !== 'annuler' && action.do !== 'retablir' && on && on !== document.body && on !== scene && !bar.contains(on))) return;
    if (actions[action.do]?.(action) !== false) e.preventDefault();
  });
}
