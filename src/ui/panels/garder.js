// Garder et partager : le bloc de l'étape Défilé, et l'entrée du carnet à l'étape Collection.
import { KEPT } from '../../vue/historique.js';
import { thumbOf } from '../../vestiaire/pages.js';
import { createPrints } from '../../vestiaire/tirages.js';
import { button, h } from '../dom.js';
import './garder.css';

const LONG = 1800;
const SAID = { envoye: 'Le lien est parti. Le voici si vous voulez l’envoyer ailleurs.', copie: 'Lien copié : collez-le dans un message.', montre: 'Copiez ce lien et envoyez-le.' };
const PLAIN = ' Votre tissu reste sur votre appareil : la personne qui ouvre le lien en voit la teinte, pas le motif.';
const KEEPS = 'L’atelier retient votre création en cours sur cet appareil. ', FORGETS = 'Ce navigateur ne retient pas votre création : partagez un lien pour la retrouver. ', NO_SERVER = 'Le lien contient la tenue : rien n’est envoyé à un serveur.';

// Pendant le travail, le bouton attend ; une erreur devient un avis.
const busy = (notify, work) => async ({ currentTarget: node }) => {
  if (node.getAttribute('aria-disabled') === 'true') return;
  node.setAttribute('aria-disabled', 'true');
  try { await work(node); } catch (e) { notify(e.message); } finally { node.removeAttribute('aria-disabled'); }
};

/** Bouton de partage et lien obtenu. @param {{ make: () => Promise<string>, send: (url: string) => Promise<string>, notify: (message: string) => void, clothed?: () => boolean }} options `send` rend ce qui a marché ; `clothed` : la création est-elle coupée dans un tissu photographié ? */
export function createShare({ make, send, notify, clothed = () => false }) {
  const field = h('input', { type: 'text', readonly: true, 'aria-label': 'Lien de la création', spellcheck: 'false', onFocus: () => field.select() });
  const said = h('p', { class: 'aide', role: 'status' }), result = h('div', { class: 'lien-obtenu', hidden: true }, field);
  let turn = 0;
  const clear = () => { turn += 1; result.hidden = true; field.value = ''; said.textContent = ''; };
  const start = button('Partager un lien', busy(notify, async () => {
    const mine = ++turn, url = await make();
    if (mine !== turn) return;
    const tell = (how) => { if (mine === turn) said.textContent = `${SAID[how]}${url.length > LONG ? ' Il est long, car il contient votre logo : préférez un e-mail ou une messagerie au SMS.' : ''}${clothed() ? PLAIN : ''}`; };
    // Le lien se montre avant l'envoi : la feuille de partage peut rester ouverte aussi longtemps qu'on veut.
    field.value = url; result.hidden = false; tell('montre');
    send(url).then(tell);
  }), 'clair');
  return { start, result, said, clear };
}

/** Garde la tenue et le dit. */
const keeper = ({ vestiaire, notify }) => busy(notify, async () => {
  const { page: { name }, version: { n }, already } = await vestiaire.keep();
  notify(already ? `« ${name} », version ${n}, est déjà dans votre carnet.` : n > 1 ? `Version ${n} de « ${name} » gardée dans votre carnet.` : `« ${name} » est dans votre carnet.`);
});

export function createKeepBlock({ vestiaire, share, notify, carnet }) {
  const sharing = createShare({ make: () => share.address(), send: share.send, notify, clothed: () => vestiaire.clothed() });
  const keep = button('Garder', keeper({ vestiaire, notify }), 'plein');
  const promise = h('p', { class: 'aide' }), promised = () => { promise.textContent = (vestiaire.retained ? KEEPS : FORGETS) + NO_SERVER; };
  vestiaire.subscribe(promised); promised();
  const root = h('div', { class: 'groupe' }, h('h3', {}, 'Garder et partager'), h('div', { class: 'duo' }, keep, sharing.start), sharing.said, sharing.result,
    promise,
    button('Ouvrir le carnet', () => carnet.open(), 'discret'));
  return { root, update(state, before) { if (before && KEPT.some((k) => state[k] !== before[k])) sharing.clear(); } };
}

/** Ce qu'est devenue la création que le visiteur avait sur le mannequin. @param {{ stashed: boolean, lost: boolean }} fate @param {boolean} undoable la flèche Annuler la connaît-elle ? */
export const wordsFor = ({ stashed, lost }, undoable = true) => {
  if (stashed) return 'La vôtre est rangée dans votre carnet.';
  if (!lost) return '';
  return undoable ? 'La vôtre n’a pas pu être rangée : la flèche Annuler vous la rend.' : 'La vôtre n’a pas pu être rangée : rechargez la page avant de changer quoi que ce soit pour la retrouver.';
};

const SHOWN = 6;
/** Le carnet vu du portant : ses dernières pages, et de quoi l'ouvrir. */
export function createCarnetRail({ vestiaire, notify, carnet }) {
  const prints = createPrints(), list = h('ul', { class: 'cintres' }), empty = h('p', { class: 'aide' }, 'Votre carnet est vide. Habillez le mannequin, puis gardez la tenue : elle vous attendra ici à la prochaine visite.');
  const root = h('div', { class: 'volet' }, h('p', { class: 'aide' }, 'Toutes vos créations, leurs versions et vos notes, dans un seul cahier.'), button('Ouvrir le carnet', () => carnet.open(), 'principal'), button('Garder ma création en cours', keeper({ vestiaire, notify }), 'plein'), empty, list);
  function render() {
    const { items } = vestiaire, shown = items.slice(0, SHOWN), held = document.activeElement?.dataset?.page;
    prints.only(shown.map((p) => thumbOf(p.versions.at(-1))));
    list.replaceChildren(...shown.map((page) => { const src = prints.of(thumbOf(page.versions.at(-1))); return h('li', {}, h('button', { type: 'button', class: 'cintre', 'data-page': page.id, onClick: () => carnet.open(page.id) }, src ? h('img', { src, alt: '', width: 264, height: 352, loading: 'lazy' }) : h('span', { class: 'sans-photo' }), h('b', {}, page.name), h('span', {}, page.versions.length > 1 ? `${page.versions.length} versions` : 'Une version'))); }));
    if (held) list.querySelector(`[data-page="${CSS.escape(held)}"]`)?.focus({ preventScroll: true });
    empty.hidden = items.length > 0; list.hidden = !items.length;
  }
  vestiaire.subscribe(render); render();
  return { root };
}
