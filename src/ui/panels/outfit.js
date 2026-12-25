// Étape Tenue, placement, couleurs, coupe et flocage.
import { couponAt, pieceAt, resolveDesign, resolvePlacements } from '../../garment/design.js';
import { isDraped, JUPES, PANTALONS, SOUPLES } from '../../garment/souples.js';
import { bottomsOf, isImported, isWhole, jackets, layoutOf, MODELS, partsOf, PORTS, recuts, tucks, vesteOf, VESTES } from '../../garment/models.js';
import { FITS } from '../../garment/tailoring.js';
import { button, choices, h, svg } from '../dom.js';
import { createCompare } from '../../dessin/comparer.js';
import { createBench } from './etabli.js';
import { createKinds, createTrimmings, reopened, tabOf } from './parure.js';
import { createPlacement } from './placement.js';
import { createCloths } from './tissus.js';

const TYPES = Object.entries(MODELS).map(([id, { label }]) => ({ id, label }));
const TABS = [{ id: 'couleurs', label: 'Couleurs' }, { id: 'style', label: 'Style' }, { id: 'tissus', label: 'Tissus' }, { id: 'etabli', label: 'Établi' }, { id: 'finitions', label: 'Finitions' }];
const PARTS = { corps: 'Corps', second: 'Second', manches: 'Manches', bas: 'Bas', surtout: 'Veste' };
const MOTIFS = { uni: 'Uni', rayures: 'Rayures', bandes: 'Marinière', torse: 'Bande', echarpe: 'Écharpe', moitie: 'Moitié', carreaux: 'Carreaux', losanges: 'Losanges' };
const TOP = 'M14 6 4 13l4 9 5-2v23h22V20l5 2 4-9-10-7c-3 4-17 4-20 0Z', DRESS = 'M16 5c3 0 5 1 8 3 3-2 5-3 8-3l-2 14 11 23c-9 4-25 4-34 0l11-23Z';
const rects = (list) => list.map(([x, y, width, height]) => svg('rect', { x, y, width, height }));
const FIGURES = {
  carreaux: () => rects([11,20,29,38].flatMap((n) => [[n,0,1.4,48],[0,n,48,1.4]])),
  losanges: () => [svg('path', { d: 'M3 0 36 48M15 0 48 48M27 0 60 48M-9 0 24 48M-21 0 12 48M45 0 12 48M33 0 0 48M21 0 -12 48M57 0 24 48M69 0 36 48', stroke: 'var(--second)', 'stroke-width': '1.5' })],
  uni: () => [], rayures: () => rects([13, 20, 27, 34].map((x) => [x, 0, 3.4, 48])), bandes: () => rects([13, 20, 27, 34, 41].map((y) => [0, y, 48, 3])),
  torse: () => rects([[0, 18, 48, 9]]), echarpe: () => [svg('path', { d: 'M34 6h8L16 46H8Z' })], moitie: () => rects([[24, 0, 24, 48]]),
};

// Vignette du motif, aux couleurs de la tenue en cours.
function motifIcon(id) {
  const clip = `decoupe-${id}`;
  return svg('svg', { viewBox: '0 0 48 48', 'aria-hidden': 'true', class: 'vignette' },
    svg('clipPath', { id: clip }, svg('path', { d: TOP, class: 'coupe' })), svg('path', { d: TOP, class: 'coupe', fill: 'var(--corps)' }),
    svg('g', { 'clip-path': `url(#${clip})`, fill: 'var(--second)' }, FIGURES[id]()), svg('path', { d: TOP, class: 'coupe trait' }));
}

function createColors({ store, spoolPicker }) {
  let drawn = TOP;
  const part = choices({
    legend: 'Partie à colorer', kind: 'puces', options: Object.entries(PARTS).map(([id, label]) => ({ id, content: h('span', { class: 'partie' }, h('i', { class: 'pastille', style: { background: `var(--${id})` } }), label) })),
    onChange: (id) => store.dispatch('set', { part: id }),
  });
  const asked = () => { const { part: current, design } = store.get(), parts = partsOf(design.type, design); return parts.includes(current) ? current : parts[0]; };
  const spools = spoolPicker({ legend: 'Fil', onPick: (id) => store.dispatch('setColor', asked(), id) });
  const own = h('p', { class: 'aide', hidden: true }, 'Coupé dans votre tissu. Choisissez un fil pour revenir à une couleur unie.');
  const motif = choices({ legend: 'Motif', kind: 'motifs', options: Object.entries(MOTIFS).map(([id, label]) => ({ id, content: h('span', { class: 'motif' }, motifIcon(id), label) })), onChange: (id) => store.dispatch('setDesign', { motif: id }) });
  return {
    spools, root: h('div', { class: 'volet' }, part.root, own, spools.root, motif.root),
    update({ design }) {
      const current = asked(), parts = partsOf(design.type, design);
      // Une robe n'a ni manches ni bas à colorer ; une tenue importée porte le motif de son dessin.
      part.items.forEach((item) => { item.label.hidden = !parts.includes(item.id); });
      motif.root.hidden = isImported(design.type);
      const outline = isWhole(design.type) ? DRESS : TOP;
      if (outline !== drawn) { drawn = outline; motif.root.querySelectorAll('.coupe').forEach((path) => path.setAttribute('d', outline)); }
      const covered = Boolean(couponAt(design, current)); own.hidden = !covered;
      part.set(current); spools.set(covered ? null : design[current]); motif.set(design.motif);
    },
  };
}

function createStyle({ store, studio, download }) {
  const group = (legend, key, labels) => choices({
    legend, kind: 'coupes', options: Object.entries(labels).map(([id, label]) => ({ id, label })),
    onChange: (id) => store.dispatch('setDesign', { [key]: id }),
  });
  const labels = (list) => Object.fromEntries(Object.entries(list).map(([id, { label }]) => [id, label]));
  const bottom = group('Pantalon', 'bottom', { trousers: 'Droit', ...labels(PANTALONS), shorts: 'Short' });
  const skirt = group('Jupe', 'bottom', labels(JUPES)), cut = h('p', { class: 'aide' });
  const veste = choices({ legend: 'Par-dessus', kind: 'coupes', options: [{ id: 'sans', label: 'Rien' }, ...Object.entries(VESTES).map(([id, { label }]) => ({ id, label }))],
    onChange: (id) => store.dispatch('setDesign', { veste: id === 'sans' ? undefined : id }) }), line = h('p', { class: 'aide' });
  const fit = group('Coupe', 'coupe', FITS);
  const views = h('div', { class: 'angles', role: 'group', 'aria-label': 'Cadrage' },
    Object.entries({ coupe: 'Face', dos: 'Dos', col: 'Détail', tenue: 'En pied' })
      .map(([id, name]) => button(name, () => studio.rig.to(id), 'discret')));
  return {
    root: h('div', { class: 'volet' }, views, bottom.root, skirt.root, cut, veste.root, line, fit.root,
      button('Télécharger la fiche designer', () => download({ format: 'fiche' }), 'clair'), button('Patron à coudre', () => download({ format: 'patron' }), 'clair')),
    update({ design }) {
      fit.root.hidden = !recuts(design.type);
      const worn = bottomsOf(design), draped = isDraped(worn);
      bottom.root.hidden = skirt.root.hidden = isWhole(design.type);
      cut.hidden = !draped;
      // Un haut ne se rentre pas dans un short ; une combinaison demande un haut qui se rentre.
      const show = (id, on) => { bottom.items.find((i) => i.id === id).label.hidden = !on; };
      show('shorts', design.port !== 'rentre'); show('combinaison', tucks(design.type));
      bottom.set(worn); skirt.set(worn);
      if (draped) cut.textContent = SOUPLES[worn].detail;
      const over = vesteOf(design);
      veste.root.hidden = !jackets(design.type); line.hidden = !over;
      // Un manteau ne tombe pas par-dessus une jupe ample.
      veste.items.find((i) => i.id === 'manteau').label.hidden = Boolean(SOUPLES[worn]?.wide);
      veste.set(over ?? 'sans');
      if (over) line.textContent = VESTES[over].detail;
      fit.set(design.coupe);
    },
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

// D'où vient la tenue : le dessin du visiteur et sa retouche, ou l'invitation à en poser un.
function createDrawing({ draw, studio, store }) {
  const canvas = studio.renderer.domElement, compare = createCompare({ studio, canvas, onClose: () => label() }), beside = button('', () => (compare.on ? compare.close() : compare.open(MODELS[store.get().design.type].planche)) || label(), 'discret');
  const label = () => { beside.textContent = compare.on ? 'Fermer la comparaison' : 'Comparer au dessin'; };
  const retouch = button('Retoucher la coupe', () => { compare.close(); draw(null, store.get().design.type); }, 'discret'), again = button('Revoir la coupe', () => { compare.close(); studio.recut(); }, 'discret'), image = h('img', { alt: 'Votre dessin' }), worn = h('div', { class: 'dessin-porte', hidden: true }, image, h('div', {}, beside, retouch, again));
  label();
  const ask = button('Coudre mon dessin', () => draw(), 'plein');
  return {
    root: h('div', { class: 'groupe' }, worn, ask),
    update({ type }, step, before) {
      const drawn = isImported(type), { vignette } = MODELS[type];
      if (compare.on && (step !== 'tenue' || (before && before.design.type !== type))) compare.close({ frame: false });
      worn.hidden = !drawn; ask.hidden = drawn; again.hidden = !studio.recuts;
      // Une tenue reprise du carnet a sa fiche avant son dessin.
      beside.disabled = retouch.disabled = image.hidden = !vignette;
      if (vignette && image.getAttribute('src') !== vignette) image.src = vignette;
    },
  };
}

export function createOutfitPanel(context) {
  const { store, studio, go } = context, drawing = createDrawing(context);
  const type = choices({ legend: 'Modèle', hideLegend: true, kind: 'bascule modeles', options: TYPES, onChange: (id) => { const wasFlocage = store.get().tab === 'flocage'; store.dispatch('setDesign', { type: id }); if (id !== 'maillot' && wasFlocage) open('logo'); } });
  const detail = h('p', { class: 'aide' });
  const port = choices({ legend: 'Porté', hideLegend: true, kind: 'bascule porte',
    options: Object.entries(PORTS).map(([id,label]) => ({ id,label })),
    onChange: (id) => { store.dispatch('setDesign', { port: id }); studio.rig.to('tenue'); },
  });
  const tabs = choices({ legend: 'Réglages de la tenue', hideLegend: true, kind: 'onglets', options: TABS, onChange: (id) => open(id === 'finitions' ? reopened(finishing, store.get().design) : id) }), kinds = createKinds((id) => open(id));
  let finishing = 'garnitures'; // la dernière finition regardée : l'onglet y revient
  const placement = createPlacement(context), colors = createColors(context), lettering = createLettering(context);
  const views = { logo: placement, couleurs: colors, style: createStyle(context), tissus: createCloths(context), etabli: createBench(context), garnitures: createTrimmings(context), flocage: lettering };
  const shotOf = (tab) => {
    const { design, placements, logoId } = store.get(), spot = resolvePlacements(design, placements).find((p) => p.id === logoId);
    return { style: 'coupe', couleurs: 'tenue', tissus: 'tenue', etabli: 'tenue', garnitures: 'tenue', flocage: 'dos', logo: spot ? pieceAt(spot.at, layoutOf(design.type)).shot : 'tenue' }[tab];
  };
  function open(tab) { placement.arm(false); store.dispatch('set', { tab }); studio.rig.to(shotOf(tab), { speed: 2.4 }); }
  const root = h('div', { class: 'panneau' }, h('div', { class: 'titre-modele' }, h('h2', { tabindex: '-1' }, 'La tenue'), port.root, drawing.root, type.root, detail), tabs.root, kinds.root, Object.values(views).map((v) => v.root),
    h('div', { class: 'bas-panneau' }, button('Lancer le défilé', () => { store.dispatch('set', { animation: 'defiler' }); go('defile'); }, 'principal')));
  return {
    root, place: placement.place, compare: views.etabli.compare, get spools() { return store.get().tab === 'couleurs' ? [colors.spools] : []; },
    update(state, before) {
      const { design, tab } = state;
      type.set(design.type); port.set(design.port); port.root.hidden = !tucks(design.type); drawing.update(design, state.step, before); tabs.set(tabOf(tab)); kinds.update(state); if (tabOf(tab) === 'finitions') finishing = tab;
      detail.textContent = MODELS[design.type].detail + (design.port === 'rentre' ? ' · Ceinture 32 mm' : '');
      const tones = resolveDesign(design); Object.keys(PARTS).forEach((k) => root.style.setProperty(`--${k}`, tones[k]));
      Object.entries(views).forEach(([id, view]) => { view.root.hidden = id !== tab; view.update(state, before); });
      if (before && state.step !== before.step) placement.arm(false);
    },
  };
}
