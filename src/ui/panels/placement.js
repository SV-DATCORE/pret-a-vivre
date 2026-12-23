// Placer la griffe (le logo) sur la tenue : endroit, taille, inclinaison, position au centimètre.
import { FINISHES } from '../../config.js';
import { isFull, MAX_LOGOS, offered, pieceAt, resolvePlacements, ZONES } from '../../garment/design.js';
import { layoutOf } from '../../garment/models.js';
import { button, choices, h } from '../dom.js';

const CM = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }), STEP = 0.01;
const PLACE = 'Poser ailleurs', CANCEL = 'Annuler';

function slider(id, label, props, onInput) {
  const input = h('input', { type: 'range', id, ...props, onInput: (e) => onInput(Number(e.target.value)) }), value = h('output', { for: id });
  return { input, value, root: h('div', { class: 'champ' }, h('div', { class: 'entre' }, h('label', { for: id }, label), value), input) };
}

// Réglages du logo choisi.
function createAdjust({ store, studio }) {
  const adjust = (patch) => { const { logoId } = store.get(); if (logoId) store.dispatch('adjustLogo', logoId, patch); };
  const size = slider('taille-logo', 'Taille', { min: '2.5', max: '36', step: '0.5' }, (cm) => adjust({ width: cm / 100 }));
  const tilt = slider('angle-logo', 'Inclinaison', { min: '-180', max: '180', step: '1' }, (angle) => adjust({ angle }));
  const arrow = (sign, label, dx, dy) => h('button', { type: 'button', class: 'fleche', 'aria-label': `Décaler d’un centimètre vers ${label}`, onClick: () => studio.pick.nudge(store.get().logoId, dx, dy) }, sign);
  const spot = () => { const { design, placements, logoId } = store.get(); return resolvePlacements(design, placements).find((p) => p.id === logoId); };
  const piece = (p) => pieceAt(p.at, layoutOf(store.get().design.type));
  const title = h('h3', {}), center = button('Centrer', () => { const p = spot(); if (p) adjust({ at: [piece(p).center, p.at[1]] }); }, 'discret');
  const root = h('div', { class: 'reglages' },
    h('div', { class: 'entre' }, title, button('Retirer', () => store.dispatch('removeLogo', store.get().logoId), 'discret')),
    size.root, tilt.root,
    h('div', { class: 'position', role: 'group', 'aria-label': 'Position' }, arrow('←', 'la gauche', -STEP, 0), arrow('→', 'la droite', STEP, 0), arrow('↑', 'le haut', 0, STEP), arrow('↓', 'le bas', 0, -STEP),
      center,
      button('Redresser', () => adjust({ angle: 0 }), 'discret')));
  return {
    root,
    update() {
      const p = spot();
      root.hidden = !p;
      if (!p) return;
      const { label, min, max, center: middle } = piece(p);
      center.hidden = middle === null;
      title.textContent = `Griffe choisie : ${label.toLowerCase()}`;
      Object.assign(size.input, { min: String(min * 100), max: String(max * 100), value: String(p.width * 100) });
      size.value.textContent = `${CM.format(p.width * 100)} cm`;
      tilt.input.value = String(p.angle); tilt.value.textContent = `${Math.round(p.angle)}°`;
    },
  };
}

export function createPlacement({ store, studio, go, pickFile, notify }) {
  // `place` : mode « touchez le tissu », partagé avec les gestes de la scène.
  const place = { armed: false, put(at) { arm(false); store.dispatch('addLogo', at); reveal(); } };
  const reveal = () => adjust.root.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  const free = button(PLACE, () => {
    if (!place.armed && isFull(store.get().design, store.get().placements)) { notify(`Une tenue porte ${MAX_LOGOS} griffes au maximum. Retirez-en une pour en poser une autre.`); return; }
    arm(!place.armed);
  }, 'discret');
  const hint = h('p', { class: 'aide', role: 'status' });
  function arm(on) {
    place.armed = on;
    free.textContent = on ? CANCEL : PLACE; free.classList.toggle('actif', on);
    hint.textContent = on ? 'Touchez le tissu à l’endroit voulu. Tournez la tenue pour atteindre le dos ou les manches.' : 'Sur la tenue, faites glisser la griffe. Tirez une épingle jaune pour l’agrandir ou l’incliner.';
  }
  arm(false);
  const zones = choices({
    legend: 'Où poser la griffe ?', kind: 'puces', multiple: true, options: Object.entries(ZONES).map(([id, z]) => ({ id, label: z.label })),
    onChange: (id, on) => { store.dispatch('toggleZone', id); arm(false); if (store.get().design.zones.includes(id) !== on) notify(`Une tenue porte ${MAX_LOGOS} griffes au maximum.`); studio.rig.to(on ? ZONES[id].shot : 'tenue', { speed: 2.4 }); zones.set(store.get().design.zones); if (on) reveal(); },
  });
  const finish = choices({ legend: 'Technique', kind: 'bascule', options: Object.entries(FINISHES).map(([id, label]) => ({ id, label })), onChange: (finition) => store.dispatch('setDesign', { finition }) });
  const adjust = createAdjust({ store, studio });
  const root = h('div', { class: 'volet' },
    h('div', { class: 'groupe' }, zones.root, free), adjust.root, hint, finish.root,
    h('div', { class: 'duo' }, button('Importer un logo', pickFile, 'discret'), button('Écrire un nom', () => go('logo'), 'discret')));
  return { root, place, arm, update(state) { zones.set(state.design.zones); zones.items.forEach((i) => { i.label.hidden = !offered(i.id, state.design.type); }); finish.set(state.design.finition); adjust.update(); } };
}
