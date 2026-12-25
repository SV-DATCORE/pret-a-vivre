// Le carnet de créations : un cahier d'atelier ouvert en plein écran. On le feuillette, on y reprend une tenue, on y compare ses versions.
import cahier from '../assets/carnet/carnet.webp?url';
import feuille from '../assets/carnet/feuille.webp?url';
import { wordsFor } from '../ui/panels/garder.js';
import { button, h } from '../ui/dom.js';
import { lastOf, versionIn } from '../vestiaire/pages.js';
import { createPrints } from '../vestiaire/tirages.js';
import { placeOf, spreadsOf } from './feuillets.js';
import { createFlip } from './geste.js';
import { createPages } from './pages.js';
import './carnet.css';

const DOUBLE = matchMedia('(min-width: 1000px) and (min-height: 560px)'), PATIENCE = 400, SWIPE = 56; // attente des images avant de tourner, en millisecondes ; glissé qui tourne une page, en pixels
const FAILED = 'Le carnet a eu un accroc. Réessayez.';

/** Les images gardées, le temps que le carnet est ouvert. */
function createPictures(vestiaire) {
  const prints = createPrints(), drawn = new Map();
  return {
    of: prints.of,
    /** Le dessin d'une tenue dessinée : son adresse, ou la promesse de son adresse. @param {string} type */
    drawing(type) {
      if (!drawn.has(type)) drawn.set(type, vestiaire.drawing(type).catch(() => null).then((file) => { const src = drawn.has(type) ? prints.of(file) : null; if (src) drawn.set(type, src); return src; }));
      return drawn.get(type);
    },
    clear() { prints.only(); drawn.clear(); },
  };
}
/** Les images d'une page sont-elles prêtes à être vues ? On ne les attend pas longtemps. */
const settled = (...sheets) => Promise.race([Promise.all(sheets.filter(Boolean).flatMap((s) => [...s.querySelectorAll('img[src]:not([loading="lazy"])')]).map((img) => img.decode().catch(() => {}))), new Promise((r) => { setTimeout(r, PATIENCE); })]);

/**
 * @param {{ host: HTMLElement, vestiaire: object, share: object, calm: boolean, play?: (name: string) => void, notify: (words: string) => void, onOpen: () => void, onClose: () => void, onWorn: (words: string) => void, onCompare: (id: string, version: string) => void }} parts
 *   `calm` : les pages changent sans tourner ; `notify` : une phrase au visiteur, quand le carnet est déjà refermé ; `onWorn` : le visiteur retourne à l'établi, avec ce qu'il faut lui dire ; `onCompare` : comparer cette version sur le mannequin
 */
export function createCarnet({ host, vestiaire, share, calm, play = () => {}, notify, onOpen, onClose, onWorn, onCompare }) {
  const pictures = createPictures(vestiaire), single = () => !DOUBLE.matches, chosen = new Map(), unsaved = new Map(); // version regardée sur chaque page ; notes que l'appareil n'a pas encore écrites
  let spreads = [], drawn = '', at = 0, sides = { left: null, right: null }, turning = false, queued = null, working = false, said = 0, session = 0; // `session` : ce qui finit après une fermeture ne touche pas au carnet rouvert

  const title = h('h2', { id: 'carnet-titre', class: 'invisible', tabindex: '-1' }, 'Carnet de créations'), left = h('div', { class: 'cn-page gauche' }), right = h('div', { class: 'cn-page droite' }), book = h('div', { class: 'cn-cahier' }, left, right);
  const before = h('button', { type: 'button', class: 'cn-tourner', 'aria-label': 'Page précédente', onClick: () => move(-1) }, '‹'), after = h('button', { type: 'button', class: 'cn-tourner', 'aria-label': 'Page suivante', onClick: () => move(1) }, '›');
  const where = h('p', { class: 'cn-ou', role: 'status' }), contents = button('Sommaire', () => turnTo(0), 'cn-lien');
  const words = h('span', { role: 'status' }), undo = button('Remettre', () => run(async () => { const { page } = await vestiaire.restore(); hush(); await turnTo(placeOf(spreads, page.id, at)); }), 'cn-lien'), note = h('div', { class: 'cn-mot', hidden: true }, words, undo);
  const corners = ['gauche', 'droite'].map((name, i) => h('button', { type: 'button', class: `cn-coin ${name}`, tabindex: '-1', 'aria-hidden': 'true', onClick: () => move(i ? 1 : -1) }));
  book.append(...corners);
  const dialog = h('dialog', { class: 'carnet', 'aria-labelledby': 'carnet-titre', style: { '--cahier': `url("${cahier}")`, '--seule': `url("${feuille}")` } }, title, h('div', { class: 'cn-table' }, book), h('button', { type: 'button', class: 'bouton cn-fermer', 'aria-label': 'Fermer le carnet', onClick: () => close() }, h('span', {}, 'Fermer'), h('b', { 'aria-hidden': 'true' }, '×')), note, h('nav', { class: 'cn-pied', 'aria-label': 'Pages du carnet' }, before, contents, where, after));
  host.append(dialog);
  const flip = createFlip({ host: book, single });

  // --- Ce que le carnet dit
  function tell(text, undoable = false) { if (!dialog.open) { notify(text); return; } clearTimeout(said); words.textContent = text; undo.hidden = !undoable; note.hidden = false; if (!undoable) said = setTimeout(hush, 7000); }
  function hush() { clearTimeout(said); note.hidden = true; words.textContent = ''; }
  const occupy = () => dialog.toggleAttribute('aria-busy', working || turning) && dialog.setAttribute('aria-busy', 'true');
  /** Un travail à la fois ; ses erreurs sont écrites pour le visiteur. */
  async function run(work) {
    if (working || turning) return;
    working = true; occupy();
    try { await work(); } catch (e) { if (e.constructor !== Error) console.error(e); tell(e.constructor === Error ? e.message : FAILED); } finally { working = false; occupy(); }
  }
  const act = {
    visit: (id) => turnTo(placeOf(spreads, id, at)),
    choose(id, version) { chosen.set(id, version); paint(); },
    rename: (id, name) => vestiaire.rename(id, name).catch((e) => tell(e.message)).then(paint),
    note(id, text) { unsaved.set(id, text); return vestiaire.note(id, text).then(() => { if (unsaved.get(id) === text) unsaved.delete(id); }, (e) => tell(e.message)); },
    unsaved: (id) => unsaved.get(id),
    keep: () => run(async () => { const { page, version, already } = await vestiaire.keep(); chosen.set(page.id, version.id); play('fin'); if (!dialog.open) return; tell(already ? 'Cette tenue y était déjà.' : `Gardée : « ${page.name} », version ${version.n}.`); await turnTo(placeOf(spreads, page.id, at)); }),
    wear: (id, version) => run(async () => { const fate = await vestiaire.open(id, version); close(); onWorn(`Tenue reprise. ${wordsFor(fate)}`.trim()); }),
    compare(id, version) { close(); onCompare(id, version); },
    leave() { close(); onWorn(''); },
    remove: (id, version) => run(async () => { const { name } = spreads[at].page; await vestiaire.remove(id, version); chosen.delete(id); tell(version ? 'Version supprimée.' : `« ${name} » est supprimée.`, true); undo.focus(); }),
  };
  const pages = createPages({ vestiaire, share, pictures, act, tell });

  // --- Les pages
  const versionOf = ({ page }) => page && ((chosen.has(page.id) && versionIn(page, chosen.get(page.id))) || (vestiaire.current.page?.id === page.id && vestiaire.current.version) || lastOf(page));
  const build = (spread) => pages.of(spread, { single: single(), version: versionOf(spread) });
  /** Tout ce qui change le dessin d'une double page, hors le nom et la note de la création ouverte. */
  const traceOf = (spread) => { const { items, available, retained, current } = vestiaire; return JSON.stringify([spread.key, single(), available, retained, versionOf(spread)?.id, current.page?.id, current.version?.id, items.map((p) => [p.id, spread.page ? '' : p.name, p.versions.map((v) => v.id)])]); };
  /** `trace` : ce que disait le carnet quand ces pages ont été écrites. */
  function place(next, trace) { drawn = trace; sides = next; left.replaceChildren(...(next.left ? [next.left] : [])); right.replaceChildren(next.right); }
  function sign() {
    const { page, folio } = spreads[at], all = vestiaire.items.length;
    dialog.classList.toggle('seul', single()); contents.hidden = at === 0;
    [[before, at > 0], [after, at < spreads.length - 1]].forEach(([node, can], i) => { node.disabled = !can; corners[i].hidden = !can; });
    const text = page ? `Page ${folio} sur ${all}` : at ? 'Sommaire, suite' : 'Sommaire';
    if (where.textContent !== text) where.textContent = text;
  }
  /** Récrit la double page ouverte, sans déplacer ni le regard ni le clavier. */
  function paint() {
    if (!dialog.open || turning) return;
    const key = spreads[at]?.key, active = document.activeElement, held = active?.closest?.('[data-cle]')?.dataset.cle, typed = active?.matches?.('.cn-nom, .cn-notes textarea') && active, down = sides.right?.scrollTop ?? 0;
    spreads = spreadsOf(vestiaire.items, single()); at = placeOf(spreads, key, at);
    const { page } = spreads[at], field = (name) => book.querySelector(`[data-cle="${CSS.escape(name)}"]`);
    // Rien d'autre à redessiner que le nom ou la note : la page reste en place, et le bouton que le visiteur est en train de presser aussi.
    if (drawn === traceOf(spreads[at])) { if (page) [['nom', page.name], ['note', unsaved.get(page.id) ?? page.note]].forEach(([name, text]) => { const node = field(name); if (node && node !== typed && node.value !== text) node.value = text; }); return; }
    const caret = typed && [typed.selectionStart, typed.selectionEnd];
    place(build(spreads[at]), traceOf(spreads[at])); sign();
    if (spreads[at].key === key) { sides.right.scrollTop = down; if (typed) field(held)?.replaceWith(typed); } // un mot en cours de frappe n'est jamais effacé
    if (held) field(held)?.focus({ preventScroll: true });
    if (caret && document.activeElement === typed) typed.setSelectionRange(...caret);
  }
  const move = (step) => turnTo(at + step);
  async function turnTo(next) {
    if (turning) { queued = next; return; }
    if (!dialog.open || !spreads[next] || next === at) return;
    const mine = session, back = next < at, held = book.contains(document.activeElement), from = sides, to = build(spreads[next]), trace = traceOf(spreads[next]);
    at = next; turning = true; occupy();
    try {
      if (!calm) {
        await settled(to.left, to.right);
        if (mine !== session) return;
        // Sous la feuille qui tourne : à l'aller, la page de droite est déjà la suivante ; au retour, celle de gauche.
        const over = single() ? right : back ? left : right;
        const faces = single() ? (back ? { right: to.right, left: null } : { right: from.right, left: null }) : back ? { right: to.right, left: from.left } : { right: from.right, left: to.left };
        play('page');
        const flying = flip.turn({ ...faces, back });
        // La copie est faite : la vraie page peut céder sa place sous elle.
        if (!(single() && back)) over.replaceChildren(single() ? to.right : back ? to.left : to.right);
        await flying;
      }
    } catch (e) { console.error(e); }
    if (mine !== session) return;
    turning = false; occupy(); place(to, trace); sign(); if (sides.right) sides.right.scrollTop = 0;
    paint(); // une note a pu s'écrire, ou un autre onglet passer, pendant que la page tournait
    if (held && !book.contains(document.activeElement)) title.focus({ preventScroll: true });
    const more = queued; queued = null;
    if (more !== null && more !== at) turnTo(Math.max(0, Math.min(spreads.length - 1, more)));
  }

  // --- Clavier, doigt et taille de l'écran
  dialog.addEventListener('keydown', (e) => {
    if (e.target.matches('input, textarea') || e.altKey || e.ctrlKey || e.metaKey) return;
    const step = { ArrowLeft: -1, PageUp: -1, ArrowRight: 1, PageDown: 1 }[e.key];
    if (step) { e.preventDefault(); move(step); }
  });
  let touch = null;
  book.addEventListener('pointerdown', (e) => { touch = e.pointerType === 'mouse' || e.target.closest('input, textarea') ? null : [e.clientX, e.clientY]; });
  book.addEventListener('pointerup', (e) => { if (!touch) return; const dx = e.clientX - touch[0], dy = e.clientY - touch[1]; touch = null; if (Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(dy) * 1.6) move(dx < 0 ? 1 : -1); });
  book.addEventListener('pointercancel', () => { touch = null; });
  DOUBLE.addEventListener('change', () => paint());
  dialog.addEventListener('close', () => { session += 1; flip.halt(); turning = false; queued = null; occupy(); hush(); pictures.clear(); chosen.clear(); [left, right].forEach((p) => p.replaceChildren()); sides = { left: null, right: null }; onClose(); });
  vestiaire.subscribe(() => paint());

  function close() { if (dialog.open) dialog.close(); }
  return {
    get opened() { return dialog.open; }, close,
    /** Ouvre le carnet au sommaire, ou à la page d'une création. @param {string|null} [id] @param {string|null} [version] */
    open(id = null, version = null) {
      if (dialog.open) return;
      if (id && version) chosen.set(id, version);
      onOpen(); dialog.showModal();
      spreads = spreadsOf(vestiaire.items, single()); at = id ? placeOf(spreads, id) : 0;
      place(build(spreads[at]), traceOf(spreads[at])); sign(); title.focus({ preventScroll: true });
    },
  };
}
