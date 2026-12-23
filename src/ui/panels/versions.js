// Comparer deux versions : on garde la tenue telle qu'elle est, on continue à coudre, puis on tire le fil de l'une à l'autre.
import { partsOf } from '../../garment/models.js';
import { alike, differences, versionOf } from '../../versions/ecart.js';
import { createCompare } from '../../versions/comparer.js';
import { button, h, handOver } from '../dom.js';

const LIST = new Intl.ListFormat('fr-FR', { type: 'conjunction' });
const WORDS = {
  none: 'Gardez la tenue telle qu’elle est et continuez à coudre. Vous pourrez ensuite passer de l’une à l’autre sur le mannequin.',
  same: 'C’est la tenue que porte le mannequin. Changez-la, puis revenez ici comparer les deux.',
};
/** Ce qui a changé depuis la version gardée. @param {string[]} names voir `differences` */
export const sinceThen = (names) => `Changé depuis : ${LIST.format(names)}.`;

/** L'état de l'atelier avec cette version, sans choix qui ne la concerne plus. @param {object} version @param {{ part: string }} state */
export const wearing = (version, { part }) => ({ ...version, logoId: null, part: partsOf(version.design.type, version.design).includes(part) ? part : 'corps' });

/** @param {{ store: object, studio: object, view: () => object, photo: () => Promise<Blob|null>, hold: Function, idle: () => boolean, notify: (text: string) => void }} context `hold` : arrête l'affichage le temps d'un travail ; `idle` : il est déjà arrêté */
export function createVersions({ store, studio, view, photo, hold, idle, notify }) {
  let kept = null, url = null, saving = false;
  const compare = createCompare({
    studio, canvas: studio.renderer.domElement, hold, idle, onChange: (left) => { sync(); if (left) handOver(beside, title); },
    onFail: (e) => { console.error(e); notify('Les deux versions n’ont pas pu être photographiées. Réessayez.'); },
  });
  // Dit à voix haute ce que l'écran montre : la zone reste en place, seul son texte change.
  const say = h('p', { class: 'invisible', role: 'status' }), title = h('h3', { tabindex: '-1' }, 'Version gardée');
  const image = h('img', { alt: 'La version gardée' }), text = h('p', { class: 'aide' });
  const save = button('', () => keep(), 'clair'), beside = button('', () => { if (compare.on) compare.close(); else { view().setMode('matiere'); compare.open(kept); } }, 'clair');
  const back = button('Reprendre la version gardée', () => { store.dispatch('set', wearing(kept, store.get())); handOver(title); notify('La version gardée est sur le mannequin. « Annuler » ramène l’autre.'); }, 'discret'), instead = button('Garder plutôt celle-ci', () => keep(), 'discret');
  const card = h('div', { class: 'version' }, image, h('div', { class: 'actions' }, title, text, beside, back, instead)), invite = h('p', { class: 'aide' }, WORDS.none);
  const root = h('div', { class: 'groupe' }, invite, save, card, say);

  async function keep() {
    if (saving) return;
    compare.close(); saving = true; sync();
    try {
      const next = versionOf(store.get()), blob = await photo();
      if (url) URL.revokeObjectURL(url);
      kept = next; url = blob && URL.createObjectURL(blob); image.hidden = !url; if (url) image.src = url;
      say.textContent = ''; saving = false; sync(); handOver(title); say.textContent = 'Version gardée.';
    } catch (e) { console.error(e); notify('Cette version n’a pas pu être gardée. Réessayez.'); } finally { saving = false; sync(); }
  }
  function sync() {
    const same = Boolean(kept) && alike(kept, store.get()), busy = saving || compare.shooting;
    invite.hidden = save.hidden = Boolean(kept); card.hidden = !kept; save.textContent = 'Garder cette version';
    beside.hidden = back.hidden = instead.hidden = same; beside.textContent = compare.on ? 'Fermer la comparaison' : 'Comparer les deux';
    if (kept) text.textContent = same ? WORDS.same : sinceThen(differences(kept, store.get()));
    [save, beside, back, instead].forEach((b) => { b.disabled = busy; });
    const said = compare.shooting ? 'Séance photo des deux versions.' : compare.on ? 'Les deux versions sont côte à côte. Les flèches tirent le fil de l’une à l’autre.' : '';
    if (said && say.textContent !== said) say.textContent = said;
  }
  sync();
  return {
    root,
    update(state, before) {
      const here = state.step === 'tenue' && state.tab === 'etabli' && state.outil === 'versions';
      if (compare.on) { if (!here || alike(kept, state)) compare.close(); else if (before && ['design', 'placements', 'logo', 'silhouette', 'mannequin', 'set'].some((k) => state[k] !== before[k])) compare.refresh(); }
      if (here) sync();
    },
  };
}
