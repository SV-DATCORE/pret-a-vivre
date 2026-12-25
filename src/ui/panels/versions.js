// Les versions de la création en cours : celles de sa page dans le carnet. On en choisit une, on tire le fil de l'une à l'autre, on la reprend ou on en garde une nouvelle.
import { changesBetween } from '../../carnet/feuillets.js';
import { partsOf } from '../../garment/models.js';
import { alike } from '../../versions/ecart.js';
import { createCompare } from '../../versions/comparer.js';
import { cleanCreation, creationOf } from '../../vestiaire/creation.js';
import { thumbOf } from '../../vestiaire/pages.js';
import { createPrints } from '../../vestiaire/tirages.js';
import { button, h, handOver } from '../dom.js';
import { wordsFor } from './garder.js';

const LIST = new Intl.ListFormat('fr-FR', { type: 'conjunction' });
const WORDS = {
  none: 'Gardez la tenue telle qu’elle est et continuez à coudre. Elle ouvre une page de votre carnet : chaque version que vous garderez s’y ajoutera, et vous pourrez les comparer sur le mannequin.',
  worn: 'C’est la tenue que porte le mannequin. Changez-la, puis revenez ici comparer les deux.',
};
/** Ce qui a changé depuis une version gardée. @param {string[]} names voir `changesBetween` */
export const sinceThen = (names) => (names.length ? `Changé depuis : ${LIST.format(names)}.` : 'Rien n’a changé depuis, sauf sa place dans le carnet.');

/** L'état de l'atelier avec cette version, sans choix qui ne la concerne plus. @param {object} version @param {{ part: string }} state */
export const wearing = (version, { part }) => ({ ...version, logoId: null, part: partsOf(version.design.type, version.design).includes(part) ? part : 'corps' });

/** @param {{ store: object, studio: object, vestiaire: object, carnet: { open: Function }, view: () => object, hold: Function, idle: () => boolean, notify: (text: string) => void }} context `hold` : arrête l'affichage le temps d'un travail ; `idle` : il est déjà arrêté */
export function createVersions({ store, studio, vestiaire, carnet, view, hold, idle, notify }) {
  let chosen = null, beside = null, working = false, shown = null; // version regardée ; la même, prête à porter, pendant la comparaison ; page affichée
  const prints = createPrints();
  const compare = createCompare({
    studio, canvas: studio.renderer.domElement, hold, idle, onChange: (left) => { sync(); if (left) handOver(pair, title); },
    onFail: (e) => { console.error(e); notify('Les deux versions n’ont pas pu être photographiées. Réessayez.'); },
  });
  // Dit à voix haute ce que l'écran montre : la zone reste en place, seul son texte change.
  const say = h('p', { class: 'invisible', role: 'status' }), invite = h('p', { class: 'aide' }, WORDS.none), title = h('h3', { tabindex: '-1' }), text = h('p', { class: 'aide' });
  const strip = h('div', { class: 'versions-gardees', role: 'group', 'aria-label': 'Versions gardées' });
  const save = button('', () => run(async () => { const { page, version, already } = await vestiaire.keep(); chosen = version.id; notify(already ? `C’est déjà la version ${version.n} de « ${page.name} ».` : `Version ${version.n} de « ${page.name} » gardée dans votre carnet.`); }), 'plein');
  const pair = button('', () => (compare.on ? compare.close() : open()), 'clair');
  const back = button('', () => run(async () => { const { page, version } = here(), fate = await vestiaire.open(page.id, version.id); notify(`Version ${version.n} reprise. ${wordsFor(fate)}`.trim()); }), 'discret');
  const apart = button('Garder sur une nouvelle page', () => run(async () => { const { page, version } = await vestiaire.keep({ apart: true }); chosen = version.id; notify(`« ${page.name} » a sa propre page dans votre carnet.`); }), 'discret');
  const read = button('Ouvrir le carnet', () => { const { page, version } = here(); carnet.open(page?.id, version?.id); }, 'discret');
  const card = h('div', { class: 'groupe' }, title, strip, text), root = h('div', { class: 'groupe' }, invite, card, h('div', { class: 'duo' }, save, pair), h('div', { class: 'versions-suite' }, back, apart, read), say);

  /** La page en cours et la version regardée : la dernière que le mannequin ne porte pas, si le visiteur n'en a pas choisi. */
  function here() {
    const { page, version: worn } = vestiaire.current;
    if (!page) return { page: null, version: null, worn: null };
    return { page, worn, version: page.versions.find((v) => v.id === chosen) ?? page.versions.filter((v) => v !== worn).at(-1) ?? worn };
  }
  async function run(work) {
    if (working) return;
    compare.close(); working = true; sync();
    try { await work(); } catch (e) { if (e.constructor !== Error) console.error(e); notify(e.message); } finally { working = false; sync(); handOver(save, title); }
  }
  /** Pose la version regardée à côté de la tenue en cours. */
  const open = () => run(async () => { const { page, version } = here(); beside = null; beside = await vestiaire.show(page.id, version.id); }).then(() => { if (beside && !alike(beside, store.get())) { view().setMode('matiere'); return compare.open(beside); } return undefined; });
  function choose(id) { chosen = id; if (compare.on) open(); sync(); }
  function thumbs(page, version, worn) {
    const held = strip.contains(document.activeElement) ? document.activeElement.dataset.version : null;
    prints.only(page.versions.map(thumbOf));
    strip.replaceChildren(...page.versions.map((v) => { const src = prints.of(thumbOf(v)); return h('button', { type: 'button', 'data-version': v.id, 'aria-pressed': String(v === version), 'aria-label': `Version ${v.n}${v === worn ? ', sur le mannequin' : ''}`, onClick: () => choose(v.id) }, src ? h('img', { src, alt: '', decoding: 'sync' }) : h('i'), h('span', {}, String(v.n))); }));
    if (held) strip.querySelector(`[data-version="${CSS.escape(held)}"]`)?.focus({ preventScroll: true });
  }
  function sync() {
    const { page, version, worn } = here(), busy = working || compare.shooting, same = Boolean(version) && version === worn, seen = page && [page.id, page.name, version.id, worn?.id, ...page.versions.map((v) => v.id)].join();
    invite.hidden = Boolean(page); card.hidden = !page; pair.hidden = back.hidden = !page || same; apart.hidden = !page || Boolean(worn);
    save.hidden = Boolean(worn); save.textContent = page ? 'Garder cette version' : 'Garder la tenue'; pair.textContent = compare.on ? 'Fermer la comparaison' : 'Comparer';
    if (page) {
      title.textContent = `${page.name}, version ${version.n}`; back.textContent = `Reprendre la version ${version.n}`;
      const state = store.get();
      text.textContent = same ? WORDS.worn : sinceThen(changesBetween(version, { creation: cleanCreation(creationOf(state)) ?? version.creation, mark: vestiaire.markOf(state) ?? version.mark }));
      if (seen !== shown) thumbs(page, version, worn);
    }
    shown = seen;
    [save, pair, back, apart].forEach((b) => { b.disabled = busy; });
    const said = compare.shooting ? 'Séance photo des deux versions.' : compare.on ? 'Les deux versions sont côte à côte. Les flèches tirent le fil de l’une à l’autre.' : '';
    if (said && say.textContent !== said) say.textContent = said;
  }
  vestiaire.subscribe(sync); sync();
  return {
    root,
    /** Compare une version gardée à la tenue en cours, à la demande du carnet. @param {string} id @param {string} own */
    async compare(id, own) {
      const { page } = vestiaire.current;
      if (page?.id === id) { chosen = own; sync(); await open(); return; }
      beside = await vestiaire.show(id, own); view().setMode('matiere'); await compare.open(beside);
    },
    update(state, before) {
      const bench = state.step === 'tenue' && state.tab === 'etabli' && state.outil === 'versions';
      if (compare.on) { if (!bench || alike(beside, state)) compare.close(); else if (before && ['design', 'placements', 'logo', 'silhouette', 'mannequin', 'set'].some((k) => state[k] !== before[k])) compare.refresh(); }
      if (before && state.design !== before.design) chosen = null;
      if (bench) sync();
    },
  };
}
