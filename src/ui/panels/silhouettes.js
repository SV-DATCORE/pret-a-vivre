// Choix de la silhouette : une vignette par corps, les femmes puis les hommes, et les mesures du corps choisi.
import { SILHOUETTES } from '../../body/silhouettes.js';
import { choices, h } from '../dom.js';

const WHO = { femme: 'Femme', homme: 'Homme' };
/** Mesures en toutes lettres. @param {string} id @returns {string} */
export function measuresOf(id) {
  const { kind, measures: m } = SILHOUETTES.find((s) => s.id === id) ?? SILHOUETTES[0];
  return `${WHO[kind]}, ${m.stature} cm. Poitrine ${m.poitrine}, taille ${m.taille}, hanches ${m.hanches}.`;
}

/** @param {{ onChange: (id: string) => void }} options */
export function createSilhouettePicker({ onChange }) {
  const picker = choices({
    legend: 'Silhouette', kind: 'silhouettes', onChange,
    options: SILHOUETTES.map(({ id, label, kind }, i) => ({ id, name: `${label}, ${kind}`, title: measuresOf(id), content: [h('i', { class: 'corps', 'aria-hidden': 'true', style: { '--case': i } }), label] })),
  });
  const details = h('p', { class: 'aide', 'aria-live': 'polite' });
  picker.root.append(details);
  return {
    root: picker.root,
    set(id) { picker.set(id); const said = measuresOf(id); if (details.textContent !== said) details.textContent = said; },
  };
}
