// Étape Tenue, en trois volets : le logo à placer, les couleurs et le motif, le nom et le numéro.
import { hexOf } from '../../config.js';
import { pieceAt, resolvePlacements } from '../../garment/design.js';
import { button, choices, h, svg } from '../dom.js';
import { createPlacement } from './placement.js';

const TYPES = [{ id: 'maillot', label: 'Maillot' }, { id: 'chemise', label: 'Chemise' }];
const TABS = [{ id: 'logo', label: 'Logo' }, { id: 'couleurs', label: 'Couleurs' }, { id: 'flocage', label: 'Nom, numéro' }];
const PARTS = { corps: 'Corps', second: 'Second', manches: 'Manches', bas: 'Bas' };
const MOTIFS = { uni: 'Uni', rayures: 'Rayures', bandes: 'Marinière', torse: 'Bande', echarpe: 'Écharpe', moitie: 'Moitié' };
const OUTLINE = 'M14 6 4 13l4 9 5-2v23h22V20l5 2 4-9-10-7c-3 4-17 4-20 0Z';
const rects = (list) => list.map(([x, y, width, height]) => svg('rect', { x, y, width, height }));
const FIGURES = {
  uni: () => [], rayures: () => rects([13, 20, 27, 34].map((x) => [x, 0, 3.4, 48])), bandes: () => rects([13, 20, 27, 34, 41].map((y) => [0, y, 48, 3])),
  torse: () => rects([[0, 18, 48, 9]]), echarpe: () => [svg('path', { d: 'M34 6h8L16 46H8Z' })], moitie: () => rects([[24, 0, 24, 48]]),
};

// Vignette du motif, aux couleurs de la tenue en cours.
function motifIcon(id) {
  const clip = `decoupe-${id}`;
  return svg('svg', { viewBox: '0 0 48 48', 'aria-hidden': 'true', class: 'vignette' },
    svg('clipPath', { id: clip }, svg('path', { d: OUTLINE })), svg('path', { d: OUTLINE, fill: 'var(--corps)' }),
    svg('g', { 'clip-path': `url(#${clip})`, fill: 'var(--second)' }, FIGURES[id]()), svg('path', { d: OUTLINE, class: 'trait' }));
}

function createColors({ store, spoolPicker }) {
  const part = choices({
    legend: 'Partie à colorer', kind: 'puces', options: Object.entries(PARTS).map(([id, label]) => ({ id, content: h('span', { class: 'partie' }, h('i', { class: 'pastille', style: { background: `var(--${id})` } }), label) })),
    onChange: (id) => store.dispatch('set', { part: id }),
  });
  const spools = spoolPicker({ legend: 'Fil', onPick: (id) => store.dispatch('setColor', store.get().part, id) });
  const motif = choices({ legend: 'Motif', kind: 'motifs', options: Object.entries(MOTIFS).map(([id, label]) => ({ id, content: h('span', { class: 'motif' }, motifIcon(id), label) })), onChange: (id) => store.dispatch('setDesign', { motif: id }) });
  return {
    spools, root: h('div', { class: 'volet' }, part.root, spools.root, motif.root),
    update({ part: current, design }) { part.set(current); spools.set(design[current]); motif.set(design.motif); },
  };
}

// Réécrit le champ sans renvoyer le curseur à la fin.
function writeKeepingCaret(input, value) {
  if (input.value === value) return;
  const caret = input.selectionStart - Math.max(0, input.value.length - value.length), active = document.activeElement === input;
  input.value = value;
  if (active) input.setSelectionRange(Math.max(0, caret), Math.max(0, caret));
}

function createLettering({ store }) {
  const make = (key, label, props) => {
    const field = { key, composing: false };
    const save = (e) => store.dispatch('setLettering', { [key]: e.target.value });
    // Pendant une saisie composée (accents, idéogrammes), on attend la lettre finale et on ne réécrit pas le champ.
    const input = h('input', {
      id: `flocage-${key}`, type: 'text', autocomplete: 'off', ...props,
      onInput: (e) => { if (!e.isComposing) save(e); },
      onCompositionstart: () => { field.composing = true; },
      onCompositionend: (e) => { field.composing = false; save(e); },
    });
    return { field, key, input, root: h('div', { class: 'champ' }, h('label', { for: `flocage-${key}` }, label), input) };
  };
  const fields = [make('nom', 'Nom au dos', { maxlength: '14' }), make('numero', 'Numéro', { inputmode: 'numeric', maxlength: '2' })];
  return {
    root: h('div', { class: 'volet' }, h('div', { class: 'flocage' }, fields.map((f) => f.root)), h('p', { class: 'aide' }, 'La couleur s’accorde toute seule à celle du maillot.')),
    update({ design }) { fields.forEach(({ field, key, input }) => { if (!field.composing) writeKeepingCaret(input, design[key]); }); },
  };
}

export function createOutfitPanel(context) {
  const { store, studio, go } = context;
  const type = choices({ legend: 'Modèle', hideLegend: true, kind: 'bascule', options: TYPES, onChange: (id) => { store.dispatch('setDesign', { type: id }); if (id === 'chemise' && store.get().tab === 'flocage') open('logo'); } });
  const tabs = choices({ legend: 'Réglages de la tenue', hideLegend: true, kind: 'onglets', options: TABS, onChange: (id) => open(id) });
  const placement = createPlacement(context), colors = createColors(context), lettering = createLettering(context);
  const views = { logo: placement, couleurs: colors, flocage: lettering };
  const shotOf = (tab) => {
    const { design, placements, logoId } = store.get(), spot = resolvePlacements(design, placements).find((p) => p.id === logoId);
    return { couleurs: 'tenue', flocage: 'dos', logo: spot ? pieceAt(spot.at).shot : 'tenue' }[tab];
  };
  function open(tab) { placement.arm(false); store.dispatch('set', { tab }); studio.rig.to(shotOf(tab), { speed: 2.4 }); }
  const root = h('div', { class: 'panneau' }, h('div', { class: 'titre-modele' }, h('h2', { tabindex: '-1' }, 'La tenue'), type.root), tabs.root, Object.values(views).map((v) => v.root),
    h('div', { class: 'bas-panneau' }, button('Lancer le défilé', () => { store.dispatch('set', { animation: 'defiler' }); go('defile'); }, 'principal')));
  return {
    root, place: placement.place, get spools() { return store.get().tab === 'couleurs' ? [colors.spools] : []; },
    update(state, before) {
      const { design, tab } = state;
      type.set(design.type); tabs.set(tab);
      tabs.items.find((i) => i.id === 'flocage').label.hidden = design.type !== 'maillot';
      Object.keys(PARTS).forEach((k) => root.style.setProperty(`--${k}`, hexOf(design[k])));
      Object.entries(views).forEach(([id, view]) => { view.root.hidden = id !== tab; view.update(state); });
      if (before && state.step !== before.step) placement.arm(false);
    },
  };
}
