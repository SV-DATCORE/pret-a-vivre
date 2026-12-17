// Structure de la page : étapes, outils, avis et place laissée à la scène.
import { button, h } from './dom.js';

export const STEPS = [{ id: 'logo', label: 'Logo' }, { id: 'tenue', label: 'Tenue' }, { id: 'defile', label: 'Défilé' }, { id: 'exemples', label: 'Exemples' }];
const NOTICE = 7000, CURTAIN = 900;
// Panneau à droite : la même règle que dans style.css.
const WIDE = '(min-width: 900px), (orientation: landscape) and (min-width: 600px) and (max-height: 500px)';
const $ = (id) => document.getElementById(id);
const box = (selector) => document.querySelector(selector).getBoundingClientRect();

export function createShell({ store, go, pickFile }) {
  let timer = 0;
  function notify(message) {
    const node = $('avis');
    node.textContent = message; node.hidden = false;
    clearTimeout(timer); timer = setTimeout(() => { node.hidden = true; }, NOTICE);
  }
  const tabs = STEPS.map((s) => ({ id: s.id, node: h('button', { type: 'button', class: 'etape', onClick: () => go(s.id) }, s.label) }));
  $('etapes').append(...tabs.map((t) => t.node));
  $('enseigne').addEventListener('click', () => go('accueil'));
  const sound = h('button', { type: 'button', class: 'outil', onClick: () => store.dispatch('set', { sound: !store.get().sound }) });
  const full = h('button', { type: 'button', class: 'outil large', onClick: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => notify('Le plein écran n’est pas disponible ici.')) }, 'Plein écran');
  full.hidden = !document.documentElement.requestFullscreen;
  $('outils').append(sound, full);
  $('appels').append(button('Importer mon logo', pickFile, 'principal'), button('Essayer avec un exemple', () => go('logo'), 'clair'));

  return {
    notify, canvas: $('scene'), panel: $('panneau'), dialog: $('tournage'),
    progress(p) { $('couture').style.setProperty('--fait', String(p)); if (p > 0.5) $('couture-texte').textContent = 'On repasse les tenues…'; },
    open() { const r = $('rideau'); r.classList.add('leve'); setTimeout(() => { r.hidden = true; }, CURTAIN); },
    fail(message) { $('rideau').classList.add('panne'); $('couture-texte').textContent = message; },
    update(state) {
      document.body.dataset.step = state.step;
      $('accueil').hidden = state.step !== 'accueil';
      tabs.forEach(({ id, node }) => { if (id === state.step) node.setAttribute('aria-current', 'step'); else node.removeAttribute('aria-current'); });
      sound.textContent = state.sound ? 'Couper le son' : 'Activer le son';
    },
    // Marges occupées par l'interface : la caméra cadre le sujet dans ce qui reste.
    insets(step) {
      const top = box('.entete').bottom, home = step === 'accueil', side = box(home ? '#accueil' : '#panneau');
      if (!matchMedia(WIDE).matches) return { left: 0, right: 0, top, bottom: Math.max(0, innerHeight - side.top) };
      const bottom = innerHeight - box('.pied').top;
      return home ? { left: side.right, right: 0, top: top * 0.6, bottom } : { left: 0, right: innerWidth - side.left, top, bottom };
    },
  };
}
