// Structure de la page : étapes, outils, avis et place laissée à la scène.
import { button, h, svg } from './dom.js';

export const STEPS = [{ id: 'logo', label: 'Logo' }, { id: 'tenue', label: 'Tenue' }, { id: 'defile', label: 'Défilé' }, { id: 'exemples', label: 'Exemples' }];
const NOTICE = 7000, CURTAIN = 900;
// Panneau à droite : la même règle que dans style.css.
const WIDE = '(min-width: 900px), (orientation: landscape) and (min-width: 600px) and (max-height: 500px)';
export const MOBILE = '(max-width: 899px), (orientation: landscape) and (max-height: 500px)';
export const isMobile = () => matchMedia(MOBILE).matches;
const $ = (id) => document.getElementById(id);
const box = (selector) => document.querySelector(selector).getBoundingClientRect();

const icon = (...shapes) => svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, shapes.map(([tag, attrs]) => svg(tag, attrs)));
const ICONS = {
  sound: () => icon(['polygon', { points: '11 5 6 9 2 9 2 15 6 15 11 19 11 5' }], ['path', { d: 'M15.5 8.5a5 5 0 0 1 0 7' }], ['path', { d: 'M18.8 5.2a9.5 9.5 0 0 1 0 13.6' }]),
  tilt: () => icon(['rect', { x: '6.5', y: '3.5', width: '11', height: '17', rx: '2', transform: 'rotate(-14 12 12)' }], ['path', { d: 'M3 12a9 9 0 0 1 3-6.7' }], ['path', { d: 'M21 12a9 9 0 0 1-3 6.7' }]),
  camera: () => icon(['path', { d: 'M4 8.5h3l1.5-2.5h7L17 8.5h3a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 20 20H4a1.5 1.5 0 0 1-1.5-1.5V10A1.5 1.5 0 0 1 4 8.5Z' }], ['circle', { cx: '12', cy: '14', r: '3.2' }]),
};

export function createShell({ store, go, pickFile }) {
  let timer = 0, handlers = {};
  function notify(message) {
    const node = $('avis');
    node.textContent = message; node.hidden = false;
    clearTimeout(timer); timer = setTimeout(() => { node.hidden = true; }, NOTICE);
  }
  const tabs = STEPS.map((s) => ({ id: s.id, node: h('button', { type: 'button', class: 'etape', onClick: () => go(s.id) }, s.label) }));
  $('etapes').append(...tabs.map((t) => t.node));
  $('enseigne').addEventListener('click', () => go('accueil'));

  const soundLong = h('span', { class: 'libelle-long' }, 'Couper le son');
  const sound = h('button', { type: 'button', class: 'outil', id: 'outil-son', onClick: () => store.dispatch('set', { sound: !store.get().sound }) },
    ICONS.sound(), h('span', { class: 'libelle-court' }, 'Son'), soundLong);
  const tilt = h('button', { type: 'button', class: 'outil mobile', id: 'outil-inclinaison', onClick: () => store.dispatch('set', { window: !store.get().window }) },
    ICONS.tilt(), h('span', { class: 'libelle-court' }, 'Inclin.'));
  const camera = h('button', { type: 'button', class: 'outil mobile', id: 'outil-camera', onClick: () => handlers.onCamera?.(camera) },
    ICONS.camera(), h('span', { class: 'libelle-court' }, 'Cam'));
  const full = h('button', { type: 'button', class: 'outil large', onClick: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => notify('Le plein écran n’est pas disponible ici.')) }, 'Plein écran');
  full.hidden = !document.documentElement.requestFullscreen;
  $('outils').append(sound, tilt, camera, full);
  $('appels').append(button('Importer mon logo', pickFile, 'principal'), button('Essayer avec un exemple', () => go('logo'), 'clair'));

  // Poignée mobile du panneau : permet de réduire le menu pour voir presque tout le mannequin, ou de l'agrandir.
  const aside = $('panneau'), body = h('div', { class: 'etiquette-corps' });
  const foldLabel = h('span', { class: 'poignee-texte' }, 'Réduire ▾');
  const foldBtn = h('button', { type: 'button', class: 'poignee-plier', onClick: () => setSize(aside.dataset.size === 'plie' ? 'compact' : 'plie') },
    h('i', { class: 'barre', 'aria-hidden': 'true' }), foldLabel);
  const sizeBtn = h('button', { type: 'button', class: 'poignee-taille', onClick: () => setSize(aside.dataset.size === 'grand' ? 'compact' : 'grand') }, '⤢');
  const handle = h('div', { class: 'poignee' }, foldBtn, sizeBtn);
  aside.append(handle, body);

  let layoutTimer = 0, dragY = null;
  function syncLayout() {
    handlers.onLayout?.();
    clearTimeout(layoutTimer);
    layoutTimer = setTimeout(() => handlers.onLayout?.(), 220);
  }
  function setSize(size) {
    aside.dataset.size = size;
    const folded = size === 'plie', tall = size === 'grand';
    foldLabel.textContent = folded ? 'Réglages ▴' : 'Réduire ▾';
    foldBtn.setAttribute('aria-expanded', String(!folded));
    sizeBtn.hidden = folded;
    sizeBtn.textContent = tall ? '⤡' : '⤢';
    sizeBtn.setAttribute('aria-label', tall ? 'Taille compacte' : 'Agrandir le menu');
    syncLayout();
  }
  aside.addEventListener('transitionend', (e) => { if (e.target === aside && e.propertyName === 'height') handlers.onLayout?.(); });
  handle.addEventListener('pointerdown', (e) => { dragY = e.clientY; });
  handle.addEventListener('pointerup', (e) => {
    if (dragY === null) return;
    const dy = e.clientY - dragY; dragY = null;
    if (dy > 24) setSize(aside.dataset.size === 'grand' ? 'compact' : 'plie');
    else if (dy < -24) setSize(aside.dataset.size === 'plie' ? 'compact' : 'grand');
  });
  setSize('compact');

  return {
    notify, canvas: $('scene'), panel: aside, dialog: $('tournage'),
    bind(next) { handlers = { ...handlers, ...next }; },
    showPanel(panel, moved = false) {
      if (panel && panel.root.parentNode !== body) { body.replaceChildren(panel.root); body.scrollTop = 0; }
      aside.hidden = !panel;
      if (moved && panel && aside.dataset.size === 'plie') setSize('compact');
    },
    progress(p) { $('couture').style.setProperty('--fait', String(p)); if (p > 0.5) $('couture-texte').textContent = 'On repasse les tenues…'; },
    open() { const r = $('rideau'); r.classList.add('leve'); setTimeout(() => { r.hidden = true; }, CURTAIN); },
    fail(message) { $('rideau').classList.add('panne'); $('couture-texte').textContent = message; },
    update(state, cameraOn = false) {
      document.body.dataset.step = state.step;
      $('accueil').hidden = state.step !== 'accueil';
      tabs.forEach(({ id, node }) => { if (id === state.step) node.setAttribute('aria-current', 'step'); else node.removeAttribute('aria-current'); });
      const soundLabel = state.sound ? 'Couper le son' : 'Activer le son';
      soundLong.textContent = soundLabel;
      sound.setAttribute('aria-label', soundLabel);
      sound.setAttribute('aria-pressed', String(state.sound));
      tilt.setAttribute('aria-label', state.window ? 'Désactiver l’inclinaison' : 'Activer l’inclinaison');
      tilt.setAttribute('aria-pressed', String(state.window));
      camera.setAttribute('aria-label', cameraOn ? 'Arrêter la caméra' : 'Suivre ma tête avec la caméra');
      camera.setAttribute('aria-pressed', String(cameraOn));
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
