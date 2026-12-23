// Réglages de la table de coupe : ce que l'atelier a lu, et ce qu'on peut corriger avant de coudre.
import { button, choices, h } from '../ui/dom.js';
import { ALERTES } from './alertes.js';
import { THREADS } from '../config.js';
import { EDGES, hemName, NECKLINES } from './fiche.js';
import { threadFor } from './registre.js';

const KINDS = { tissu: 'Tissu', trait: 'Trait', papier: 'Papier', figure: 'Corps' }, FAINT = 0.004, MOST = 8; // plus petite part montrée ; un trait compte à partir de cinq fois plus
const READ = 'lu'; // garder ce que montre le dessin
const TOPS = [{ id: 'epaules', label: 'Aux épaules' }, { id: 'bustier', label: 'Bustier' }], PIECES = [{ id: 'robe', label: 'Robe' }, { id: 'haut', label: 'Haut' }];
const BACKS = { dessin: 'Son dessin', copie: 'Comme le devant', uni: 'Uni' };
const listed = (labels) => [{ id: READ, label: 'Du dessin' }, ...Object.entries(labels).map(([id, label]) => ({ id, label }))];
const WAITING = 'C’est une photo : l’atelier attend que vous lui montriez la tenue. Un point sur chaque couleur du vêtement suffit d’ordinaire.';
const cm = (m) => `${Math.round(m * 100)} cm`;

function slider(id, label, props, onInput) {
  const input = h('input', { type: 'range', id, ...props, onInput: (e) => onInput(Number(e.target.value)) }), value = h('output', { for: id });
  return { input, value, root: h('div', { class: 'champ' }, h('div', { class: 'entre' }, h('label', { for: id }, label), value), input) };
}

/** @param {{ onChange: (patch: object) => void, onSwatch: (index: number, on: boolean) => void, onUndo: () => void, onBack: () => void, onMode: (photo: boolean) => void, near: HTMLElement }} on `near` : bouton qui agrandit le dessin (calque.js) */
export function createSettings({ onChange, onSwatch, onUndo, onBack, onMode, near }) {
  const warnings = h('ul', { class: 'tc-alertes' }), summary = h('p', { class: 'tc-lecture', role: 'status' });
  const tones = h('fieldset', { class: 'choix-groupe tc-teintes' }), undo = button('Annuler la dernière zone', onUndo, 'discret'), mode = button('', () => onMode(!photo), 'discret');
  const piece = choices({ legend: 'Pièce', kind: 'bascule', options: PIECES, onChange: (id) => onChange({ piece: id }) });
  const top = choices({ legend: 'Tenue par', kind: 'bascule', options: TOPS, onChange: (id) => onChange({ bustier: id === 'bustier' }) });
  const neck = choices({ legend: 'Encolure', kind: 'puces', options: listed(NECKLINES), onChange: (id) => onChange({ encolure: id === READ ? null : id }) });
  const edge = choices({ legend: 'Bord du bustier', kind: 'puces', options: listed(EDGES), onChange: (id) => onChange({ encolure: id === READ ? null : id }) });
  const hem = slider('tc-longueur', 'Ourlet', { min: '4', max: '104', step: '1' }, (v) => onChange({ ourlet: v / 100 }));
  const ease = slider('tc-ampleur', 'Ampleur', { min: '80', max: '130', step: '1' }, (v) => onChange({ ampleur: v / 100 }));
  const back = choices({ legend: 'Dos', kind: 'puces', options: Object.entries(BACKS).map(([id, label]) => ({ id, label })), onChange: (id) => onChange({ dos: id }) }), addBack = button('Ajouter le dessin du dos', onBack, 'discret');
  const details = choices({
    legend: 'Détails', hideLegend: true, kind: 'puces', multiple: true, options: [{ id: 'symetrie', label: 'Symétrique' }, { id: 'manches', label: 'Manches' }, { id: 'traits', label: 'Garder les traits' }],
    onChange: (id, on) => onChange({ [id]: on }),
  });
  const reset = button('Reprendre les mesures du dessin', () => onChange({ ourlet: null, ampleur: 1, encolure: null }), 'discret');
  const measures = h('div', { class: 'tc-mesures' }, piece.root, top.root, neck.root, edge.root, hem.root, ease.root, details.root, h('div', { class: 'groupe' }, back.root, addBack), reset);
  const root = h('div', { class: 'tc-reglages' }, summary, warnings, h('div', { class: 'groupe' }, tones, near, undo, mode), measures);

  let shown = '', photo = false;
  function drawTones(swatches, on) {
    const list = swatches.map((s, i) => ({ ...s, i })).filter((s) => KINDS[s.kind] && (s.share > (s.kind === 'trait' ? 5 : 1) * FAINT || on[s.i])).slice(0, MOST), key = JSON.stringify([list.map((s) => s.hex), on]);
    if (key === shown) return;
    shown = key;
    const held = tones.contains(document.activeElement) ? document.activeElement.value : null;
    tones.replaceChildren(h('legend', {}, 'Couleurs du vêtement'), h('div', { class: 'rangee' }, list.map(({ hex, kind, i }) => h('label', { class: 'choix' },
      h('input', { type: 'checkbox', value: String(i), checked: on[i], 'aria-label': `${KINDS[kind]}, proche du fil ${THREADS.find((t) => t.id === threadFor(hex)).label}`, onChange: (e) => onSwatch(i, e.target.checked) }),
      h('span', {}, h('span', { class: 'partie' }, h('i', { class: 'pastille', style: { background: hex } }), KINDS[kind]))))));
    if (held !== null) tones.querySelector(`input[value="${held}"]`)?.focus();
  }
  return {
    root,
    /** @param {object} plan réglages en cours @param {object} seen lecture du dessin @param {object|null} cut mesures lues (établi, `mesurer`) */
    update(plan, seen, cut) {
      photo = Boolean(seen.photo); tones.hidden = photo; measures.hidden = !seen.pins;
      undo.hidden = !plan.touches.length; undo.textContent = photo ? 'Annuler le dernier point' : 'Annuler la dernière zone'; mode.textContent = photo ? 'Lire l’image comme un dessin' : 'Détourer la tenue au doigt';
      warnings.replaceChildren(...seen.alertes.map((id) => h('li', {}, ALERTES[id]))); warnings.hidden = !seen.alertes.length;
      if (!seen.pins) { summary.textContent = WAITING; return; }
      drawTones(seen.swatches, plan.on);
      piece.root.hidden = Boolean(seen.bas); top.set(plan.bustier ? 'bustier' : 'epaules');
      neck.root.hidden = plan.bustier; edge.root.hidden = !plan.bustier; (plan.bustier ? edge : neck).set(plan.encolure ?? READ);
      details.set(['symetrie', 'manches', 'traits'].filter((k) => plan[k]));
      details.items.find((i) => i.id === 'manches').label.hidden = plan.bustier || !plan.pins.poignetG; details.items.find((i) => i.id === 'traits').label.hidden = photo;
      back.set(plan.dos); back.items.find((i) => i.id === 'dessin').label.hidden = !plan.verso; addBack.hidden = plan.verso;
      ease.input.value = String(plan.ampleur * 100); ease.value.textContent = plan.ampleur === 1 ? 'Du dessin' : plan.ampleur < 1 ? 'Plus près du corps' : 'Plus large';
      reset.hidden = plan.ourlet === null && plan.ampleur === 1 && plan.encolure === null;
      if (!cut) return;
      piece.set(cut.piece); hem.input.value = String(cut.ourlet * 100); hem.value.textContent = `${cut.piece === 'robe' ? `${hemName(cut.ourlet)}, ` : ''}${cm(cut.ourlet)} du sol`;
      summary.textContent = `Longueur ${cut.sources.longueur.replace('lu ', 'lue ').replace('corrigé', 'corrigée')}. Le dos est ${plan.dos === 'dessin' ? 'lu sur son dessin' : 'supposé : votre image ne le montre pas'}.`;
    },
  };
}
