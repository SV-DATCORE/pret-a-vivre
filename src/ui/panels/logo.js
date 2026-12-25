// Le tambour, d'où sort la griffe : importer un logo, écrire un nom ou prendre l'exemple, puis choisir broderie ou impression.
import { FINISHES, FONTS, hexOf } from '../../config.js';
import { prepareLogo } from '../../logo/pipeline.js';
import { realStitchCount } from '../../logo/stitches.js';
import { button, choices, h } from '../dom.js';

const WIDTH_CM = 9, MAX_TEXT = 22, TYPING_PAUSE = 420;
const number = new Intl.NumberFormat('fr-FR');
const asFont = (f) => h('span', { style: { 'font-family': `"${f.id}"`, 'font-weight': String(f.weight ?? 400) } }, f.label);

export function createLogoPanel({ store, studio, pickFile, go, spoolPicker, notify }) {
  let draft = { text: '', font: FONTS[0].id, thread: 'coquelicot' }, timer = 0, turn = 0;
  const forget = () => { clearTimeout(timer); turn += 1; };
  // Le texte est préparé d'abord, montré ensuite : un caractère absent de la police ne casse rien.
  async function show(logo, mine) {
    try { await prepareLogo(logo); } catch (e) { if (mine === turn) notify(e.message); return; }
    if (mine === turn) store.dispatch('set', { logo });
  }
  const edit = (patch) => {
    draft = { ...draft, ...patch };
    forget();
    if (!draft.text.trim()) return;
    timer = setTimeout(show, TYPING_PAUSE, { kind: 'texte', text: draft.text.trim(), font: draft.font, color: hexOf(draft.thread) }, turn);
  };
  const fonts = choices({ legend: 'Écriture', kind: 'polices', options: FONTS.map((f) => ({ id: f.id, content: asFont(f) })), onChange: (font) => edit({ font }) });
  const spools = spoolPicker({ legend: 'Fil', onPick: (thread) => edit({ thread }) });
  fonts.set(draft.font); spools.set(draft.thread);
  const extra = h('div', { class: 'suite', hidden: true }, fonts.root, spools.root);
  const field = h('input', {
    type: 'text', id: 'nom-logo', maxlength: String(MAX_TEXT), autocomplete: 'organization', placeholder: 'Votre nom, ou celui de votre maison',
    onInput: (e) => { edit({ text: e.target.value }); extra.hidden = !e.target.value.trim(); },
  });
  const finish = choices({ legend: 'Technique', kind: 'bascule', options: Object.entries(FINISHES).map(([id, label]) => ({ id, label })), onChange: (finition) => store.dispatch('setDesign', { finition }) });
  const count = h('p', { class: 'compteur' });
  const root = h('div', { class: 'panneau' },
    h('h2', { tabindex: '-1' }, 'Votre griffe'), h('p', { class: 'aide' }, 'La signature de votre maison : un nom ou un logo, brodé ou imprimé sur la tenue.'),
    h('div', { class: 'import' }, button('Importer un logo', pickFile, 'plein'), h('p', { class: 'aide' }, 'PNG, JPG, WebP ou SVG, 8 Mo maximum. Le fichier reste sur votre appareil.')),
    h('div', { class: 'champ' }, h('label', { for: 'nom-logo' }, 'Ou écrivez votre nom'), field), extra,
    finish.root,
    h('div', { class: 'ligne' }, count, button('Rejouer', () => studio.replay(), 'discret')),
    h('p', { class: 'aide' }, 'Gardez le doigt ou la souris appuyés sur le tambour : l’aiguille accélère.'),
    h('div', { class: 'bas-panneau' }, button('Poser sur la tenue', () => { store.dispatch('set', { tab: 'logo' }); go('tenue'); }, 'principal')));
  return {
    root, spools: [spools],
    update(state, before) {
      if (before && state.logo !== before.logo && state.logo.kind !== 'texte') forget();
      finish.set(state.design.finition);
      if (state.logo.kind !== 'texte' && document.activeElement !== field) { field.value = ''; extra.hidden = true; }
    },
    onLogo({ art: { program }, finish: kind }) {
      count.textContent = kind === 'broderie'
        ? `Environ ${number.format(realStitchCount({ labels: program.labels, size: program.size }, WIDTH_CM))} points de machine pour ${WIDTH_CM} cm de large.`
        : 'L’encre est déposée à la raclette, en un seul passage.';
    },
  };
}
