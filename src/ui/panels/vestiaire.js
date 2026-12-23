// Garder et partager : le bloc de l'étape Défilé, et le vestiaire de l'étape Collection.
import { hexOf } from '../../config.js';
import { isWhole } from '../../garment/models.js';
import { KEPT } from '../../vue/historique.js';
import { LONGEST_NAME } from '../../vestiaire/creation.js';
import { button, h } from '../dom.js';
import './vestiaire.css';

const LONG = 1800;
const SAID = { envoye: 'Le lien est parti. Le voici si vous voulez l’envoyer ailleurs.', copie: 'Lien copié : collez-le dans un message.', montre: 'Copiez ce lien et envoyez-le.' };
const PLAIN = ' Votre tissu reste sur votre appareil : la personne qui ouvre le lien en voit la teinte, pas le motif.';
const KEEPS = 'L’atelier retient votre création en cours sur cet appareil. ', FORGETS = 'Ce navigateur ne retient pas votre création : partagez un lien pour la retrouver. ', NO_SERVER = 'Le lien contient la tenue : rien n’est envoyé à un serveur.';
const day = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' });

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

export function createKeepBlock({ vestiaire, share, notify, go }) {
  const sharing = createShare({ make: () => share.address(), send: share.send, notify, clothed: () => vestiaire.clothed() });
  const keep = button('Garder', busy(notify, async () => {
    const { name, already } = await vestiaire.keep();
    notify(already ? `« ${name} » est déjà dans votre vestiaire.` : `« ${name} » est dans votre vestiaire, à l’étape Collection.`);
  }), 'plein');
  const promise = h('p', { class: 'aide' }), promised = () => { promise.textContent = (vestiaire.retained ? KEEPS : FORGETS) + NO_SERVER; };
  vestiaire.subscribe(promised); promised();
  const root = h('div', { class: 'groupe' }, h('h3', {}, 'Garder et partager'), h('div', { class: 'duo' }, keep, sharing.start), sharing.said, sharing.result,
    promise,
    button('Ouvrir mon vestiaire', () => go('exemples', 'vestiaire'), 'discret'));
  return { root, update(state, before) { if (before && KEPT.some((k) => state[k] !== before[k])) sharing.clear(); } };
}

const TOUCH = matchMedia('(pointer: coarse)');
/** Ce qu'est devenue la création que le visiteur avait sur le mannequin. @param {{ stashed: boolean, lost: boolean }} fate @param {boolean} undoable la flèche Annuler la connaît-elle ? */
export const wordsFor = ({ stashed, lost }, undoable = true) => {
  if (stashed) return 'La vôtre est rangée dans votre vestiaire, à l’étape Collection.';
  if (!lost) return '';
  return undoable ? 'La vôtre n’a pas pu être rangée : la flèche Annuler vous la rend.' : 'La vôtre n’a pas pu être rangée : rechargez la page avant de changer quoi que ce soit pour la retrouver.';
};
const swatches = ({ type, corps, second, bas }) => h('i', { class: 'teintes' }, [...new Set(isWhole(type) ? [corps, second] : [corps, second, bas])].map((id) => h('i', { class: 'pastille', style: { background: hexOf(id) } })));

export function createVestiairePanel({ vestiaire, share, notify, go }) {
  let chosen = null;
  const photos = new Map(), list = h('ul', { class: 'cintres' }), empty = h('p', { class: 'aide' }, 'Votre vestiaire est vide. Habillez le mannequin, puis gardez la tenue : elle vous attendra ici à la prochaine visite.');
  const name = h('input', { type: 'text', id: 'nom-creation', maxlength: String(LONGEST_NAME), autocomplete: 'off', enterkeyhint: 'done', onChange: () => rename(), onKeydown: (e) => { if (e.key === 'Enter' && TOUCH.matches) name.blur(); } });
  const rename = () => vestiaire.rename(chosen, name.value).catch((e) => notify(e.message)).then(() => { name.value = vestiaire.items.find((i) => i.id === chosen)?.name ?? ''; });
  const sharing = createShare({ make: () => share.address(chosen), send: share.send, notify, clothed: () => vestiaire.clothed(chosen) });
  const wear = button('Reprendre cette tenue', busy(notify, async () => { const fate = await vestiaire.open(chosen); go('tenue'); if (fate.stashed || fate.lost) notify(`Tenue reprise. ${wordsFor(fate)}`); }), 'principal');
  const drop = button('Supprimer', busy(notify, async () => { await vestiaire.remove(chosen); undo.focus(); }), 'clair');
  const card = h('div', { class: 'suite fiche-creation', role: 'group', tabindex: '-1', hidden: true }, h('div', { class: 'champ' }, h('label', { for: 'nom-creation' }, 'Nom'), name), wear, h('div', { class: 'duo' }, sharing.start, drop), sharing.said, sharing.result);
  // La phrase reste en place, même vide : un lecteur d'écran n'annonce que ce qui change dans une zone déjà là.
  const gone = h('span', { id: 'adieu', role: 'status' }), undo = button('Remettre', busy(notify, async () => { const { id } = vestiaire.removed; await vestiaire.restore(); select(id); list.querySelector('[aria-pressed="true"]')?.focus(); }), 'discret');
  undo.setAttribute('aria-describedby', 'adieu');
  const farewell = h('div', { class: 'ligne adieu' }, gone, undo);
  const keep = button('Garder ma création en cours', busy(notify, async () => {
    const { id, name: called, already } = await vestiaire.keep();
    select(id); if (already) notify(`« ${called} » est déjà dans votre vestiaire.`);
  }), 'plein');
  const root = h('div', { class: 'volet' }, keep, farewell, empty, list, card, h('p', { class: 'aide' }, 'Vos créations restent sur cet appareil. Un navigateur peut les effacer après une longue absence : le lien, lui, reste valable.'));

  function photoOf({ id, photo }) {
    if (photo && !photos.has(id)) photos.set(id, URL.createObjectURL(photo));
    return photos.get(id);
  }
  const hanger = (item) => {
    const src = photoOf(item), pressed = item.id === chosen;
    return h('li', {}, h('button', { type: 'button', class: 'cintre', 'aria-pressed': String(pressed), 'data-id': item.id, onClick: () => reveal(item.id) },
      src ? h('img', { src, alt: '', width: '264', height: '352' }) : h('span', { class: 'sans-photo', 'aria-hidden': 'true' }, swatches(item.creation.design)),
      h('b', {}, item.name), h('span', {}, day.format(item.date))));
  };
  // Avec beaucoup de cintres, la fiche est loin : on y mène l'œil et le clavier.
  function reveal(id) { select(id); card.focus({ preventScroll: true }); card.scrollIntoView({ block: 'nearest' }); }
  function select(id) { if (id !== chosen) sharing.clear(); chosen = id; render(); }
  function render() {
    const { items, removed } = vestiaire, item = items.find((i) => i.id === chosen) ?? null, held = list.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    [...photos].filter(([id]) => id !== removed?.id && !items.some((i) => i.id === id)).forEach(([id, url]) => { URL.revokeObjectURL(url); photos.delete(id); });
    list.replaceChildren(...items.map(hanger));
    if (held) list.querySelector(`[data-id="${CSS.escape(held)}"]`)?.focus({ preventScroll: true });
    empty.hidden = items.length > 0; list.hidden = !items.length; card.hidden = !item;
    if (item) card.setAttribute('aria-label', item.name);
    if (item && document.activeElement !== name) name.value = item.name;
    farewell.classList.toggle('vide', !removed); undo.hidden = !removed; gone.textContent = removed ? `« ${removed.name} » est supprimée.` : '';
  }
  vestiaire.subscribe(render); render();
  return { root };
}
