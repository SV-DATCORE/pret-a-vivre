// L'établi : les mesures de chaque pièce portée, les mêmes que les épingles de la scène, au curseur et au clavier ; ses finitions ; et deux versions à comparer.
import { bottomsOf, isWhole, MODELS, retouchable, retouchOf, vesteDesign, vesteOf, VESTES, drapedDesign } from '../../garment/models.js';
import { FIELDS, measured, PIECES } from '../../garment/retouches.js';
import { nameOf } from '../../garment/souples.js';
import { valueOf } from '../../studio/epingles.js';
import { button, choices, h, handOver } from '../dom.js';
import { createFinishes } from './finitions.js';
import { createVersions } from './versions.js';
import './etabli.css';

const NAMES = { haut: (d) => MODELS[d.type].label, bas: (d) => nameOf(bottomsOf(d)), veste: (d) => VESTES[vesteOf(d)].label };
const ALONE = { haut: (d) => d, bas: drapedDesign, veste: vesteDesign };

function createSlider({ studio, view, piece, field }) {
  const { label, unit } = FIELDS[field], id = `retouche-${piece}-${field}`, fine = unit ? 200 : 20; // pas : un demi-centimètre, ou un vingtième
  // Revenu à sa place de départ, un curseur ne dit pas qu'il a changé : la main levée ou partie termine aussi le geste.
  // Au clavier, chaque flèche est déjà un geste complet : l'historique réunit celles qui se suivent.
  let sliding = false, typed = false;
  const end = () => { if (!sliding) return; sliding = false; studio.tailor.drop(); if (!typed) view().history.hold(false); };
  const input = h('input', {
    type: 'range', id, step: '1', onInput: () => { sliding = true; if (!typed) view().history.hold(true); studio.tailor.slide(piece, field, Number(input.value) / fine); },
    onKeydown: () => { if (!sliding) typed = true; }, onPointerdown: () => { end(); typed = false; }, onChange: end, onPointerup: end, onPointercancel: end, onBlur: end,
  }), value = h('output', { for: id });
  return {
    field, input, root: h('div', { class: 'champ' }, h('div', { class: 'entre' }, h('label', { for: id }, label), value), input),
    /** @param {[number, number]} limits @param {number} now @param {string} name pièce réglée : deux pièces ont chacune leur « Longueur » */
    update(limits, now, name) {
      const [low, high] = limits.map((v) => Math.round(v * fine));
      Object.assign(input, { min: String(low), max: String(high) });
      if (!studio.tailor.pulling || document.activeElement !== input) input.value = String(Math.round(now * fine));
      value.textContent = measured(field, now); input.setAttribute('aria-valuetext', value.textContent); input.setAttribute('aria-label', `${label}, ${name}`);
    },
  };
}

/** Étiquette qui suit l'épingle sous le doigt. */
function createTag({ studio, host }) {
  const root = h('div', { class: 'mesure', hidden: true, 'aria-hidden': 'true' });
  host.append(root);
  studio.tailor.subscribe((shown) => {
    root.hidden = !shown;
    if (!shown) return;
    const { left, top } = studio.renderer.domElement.getBoundingClientRect(), text = `${FIELDS[shown.field].label} : ${measured(shown.field, shown.value)}`;
    if (root.textContent !== text) root.textContent = text;
    root.classList.toggle('tenue', shown.held);
    root.style.transform = `translate(${Math.round(left + shown.at[0])}px, ${Math.round(top + shown.at[1])}px)`;
  });
}

/** @param {{ store: object, studio: object, view: () => object }} context `view` : la vue de l'atelier, qui tient l'historique */
export function createBench({ store, studio, view, host = document.body, ...rest }) {
  createTag({ studio, host });
  const groups = PIECES.map((piece) => {
    const sliders = Object.keys(FIELDS).map((field) => createSlider({ studio, view, piece, field })), title = h('h3', {}), back = button('Coupe d’origine', () => { store.dispatch('retouch', piece, null); handOver(...sliders.map((s) => s.input)); }, 'discret');
    return { piece, sliders, title, back, root: h('section', { class: 'reglages' }, h('div', { class: 'entre' }, title, back), sliders.map((s) => s.root)) };
  });
  const none = h('p', { class: 'aide' }), finishes = createFinishes({ store, studio, names: NAMES }), versions = createVersions({ store, studio, view, ...rest });
  const measures = h('div', { class: 'groupe' }, h('p', { class: 'aide' }, 'Tirez une épingle piquée dans la tenue : l’ourlet, la taille, l’encolure ou la manche suivent votre main.'), groups.map((g) => g.root), none);
  const tool = choices({ legend: 'Travail à l’établi', hideLegend: true, kind: 'bascule', options: [{ id: 'mesures', label: 'Mesures' }, { id: 'finitions', label: 'Finitions' }, { id: 'versions', label: 'Versions' }], onChange: (outil) => store.dispatch('set', { outil }) });
  return {
    root: h('div', { class: 'volet' }, tool.root, measures, finishes.root, versions.root),
    update(state, before) {
      const { design, outil } = state;
      tool.set(outil); measures.hidden = outil !== 'mesures'; finishes.root.hidden = outil !== 'finitions'; versions.root.hidden = outil !== 'versions'; finishes.update(state); versions.update(state, before);
      for (const { piece, sliders, title, back, root } of groups) {
        const limits = retouchable(design, piece);
        root.hidden = !Object.keys(limits).length;
        if (root.hidden) continue;
        const name = NAMES[piece](design);
        title.textContent = name; back.setAttribute('aria-label', `Coupe d’origine, ${name}`); back.hidden = !Object.keys(retouchOf(design, piece)).length;
        for (const slider of sliders) { slider.root.hidden = !limits[slider.field]; if (limits[slider.field]) slider.update(limits[slider.field], valueOf(ALONE[piece](design), slider.field), name); }
      }
      // Ce qui ne se retouche pas s'explique, au lieu de manquer sans un mot.
      const bottom = bottomsOf(design), notes = [
        MODELS[design.type].imported && 'Cette tenue vient de votre dessin : « Retoucher la coupe » la retaille.', design.port === 'rentre' && 'Le haut est rentré : sortez-le pour changer sa longueur.',
        ['trousers', 'shorts'].includes(bottom) && !isWhole(design.type) && 'Pour retoucher le bas, choisissez une jupe ou un pantalon souple dans « Style ».',
      ].filter(Boolean);
      none.textContent = notes.join(' '); none.hidden = !notes.length;
    },
  };
}
