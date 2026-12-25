// Ce qui est écrit et collé sur les pages du carnet : le sommaire, puis chaque création avec son portrait, ses versions, ses tissus, son dessin et ses notes.
import { hexOf, THREADS } from '../config.js';
import { bottomsOf, isWhole, MODELS, partsOf, vesteOf, VESTES } from '../garment/models.js';
import { nameOf } from '../garment/souples.js';
import { createShare } from '../ui/panels/garder.js';
import { button, h } from '../ui/dom.js';
import { LONGEST_NAME } from '../vestiaire/creation.js';
import { LONGEST_NOTE, thumbOf } from '../vestiaire/pages.js';
import { isDrawn } from '../vestiaire/patron.js';
import { AT_ONCE, changesBetween } from './feuillets.js';

const DAY = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }), SHORT = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });
const LIST = new Intl.ListFormat('fr-FR', { type: 'conjunction' });
const PARTS = { corps: 'Corps', second: 'Second', manches: 'Manches', bas: 'Bas', surtout: 'Veste' };
const SAFE = 'Vos créations restent sur cet appareil : rien n’est envoyé. Un navigateur peut les effacer après une longue absence.', CLOSED = 'Votre navigateur ne laisse rien garder ici, peut-être à cause de la navigation privée.';
const DRAWN = 'Une tenue dessinée ne tient pas dans un lien : son tissu et sa coupe restent sur cet appareil.';

const WRITTEN = 800; // une note s'enregistre après ce repos, en millisecondes, sans attendre qu'on la quitte

/** Un carré coupé aux ciseaux à cranter. */
const TEETH = 9, side = (at) => Array.from({ length: TEETH * 2 }, (_, i) => at(i / (TEETH * 2) * 100, i % 2 ? 6 : 0));
export const PINKED = `polygon(${[...side((u, d) => [u, d]), ...side((u, d) => [100 - d, u]), ...side((u, d) => [100 - u, 100 - d]), ...side((u, d) => [d, 100 - u])].map(([x, y]) => `${x.toFixed(1)}% ${y.toFixed(1)}%`).join()})`;

const count = (n, one, many) => `${n} ${n > 1 ? many : one}`;
const swatch = (label, style) => h('li', {}, h('i', { class: 'cn-coupon' }, h('i', { style: { 'clip-path': PINKED, ...style } })), h('span', {}, label));
/** Les pièces portées, en mots : « Chemise, pantalon et blazer ». */
const HOUSE = { trousers: 'Pantalon', shorts: 'Short' };
const outfit = (d) => LIST.format([MODELS[d.type].label, !isWhole(d.type) && (HOUSE[bottomsOf(d)] ?? nameOf(bottomsOf(d))), vesteOf(d) && VESTES[vesteOf(d)].label].filter(Boolean).map((name, i) => (i ? name.toLowerCase() : name)));

/**
 * @param {{ vestiaire: object, share: object, pictures: { of: (file: Blob|null) => string|null }, act: Record<string, Function>, tell: (text: string) => void }} context
 *   `pictures` : adresse d'une image gardée ; `act` : ce que font les boutons, voir index.js ; `tell` : une phrase au visiteur
 */
export function createPages({ vestiaire, share, pictures, act, tell }) {
  /** Une image du carnet. Au-delà des premières, celles qu'il faut dérouler pour voir attendent leur tour. */
  const portrait = (file, alt = '', rank = 0) => { const src = pictures.of(file); return src ? h('img', { src, alt, width: 600, height: 800, ...(rank < AT_ONCE ? { decoding: 'sync' } : { decoding: 'async', loading: 'lazy' }), draggable: 'false' }) : h('span', { class: 'cn-sans', role: alt ? 'img' : null, 'aria-label': alt || null }); };

  // --- Le sommaire
  const cover = (page, i) => h('li', {}, h('button', { type: 'button', class: 'cn-vignette', 'data-cle': `page-${page.id}`, onClick: () => act.visit(page.id) },
    portrait(thumbOf(page.versions.at(-1)), '', i), h('b', {}, page.name), h('span', {}, page.versions.length > 1 ? `${page.versions.length} versions` : SHORT.format(page.date))));
  const grid = (items) => h('ul', { class: 'cn-grille' }, items.map(cover));
  function welcome() {
    const { items, available, retained, current } = vestiaire, { page, version } = current, words = !available ? CLOSED : !retained ? 'Votre navigateur ne retient plus rien : son espace est peut-être plein.' : SAFE;
    return [
      h('p', { class: 'cn-enseigne' }, 'Carnet de créations'),
      h('p', { class: 'cn-main' }, items.length ? `${count(items.length, 'création', 'créations')}, ${count(items.reduce((n, p) => n + p.versions.length, 0), 'version', 'versions')}.` : 'Tout commence par une première tenue.'),
      h('div', { class: 'cn-garder' },
        version ? h('p', {}, `Le mannequin porte « ${page.name} », version ${version.n}.`) : h('p', {}, page ? `Le mannequin porte une tenue tirée de « ${page.name} », pas encore gardée.` : 'La tenue du mannequin n’est pas encore dans le carnet.'),
        version ? button('Ouvrir sa page', () => act.visit(page.id), 'clair') : button(page ? 'Garder cette nouvelle version' : 'Garder cette tenue', () => act.keep(), 'principal')),
      h('p', { class: 'cn-petit' }, words),
    ];
  }

  // --- Une création
  function head(page, folio) {
    let typed = false; // y passer sans rien changer n'écrit rien
    const name = h('input', { type: 'text', class: 'cn-nom', 'data-cle': 'nom', maxlength: String(LONGEST_NAME), autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'done', 'aria-label': 'Nom de la création', onInput: () => { typed = true; }, onBlur: () => { if (typed) act.rename(page.id, name.value); typed = false; }, onKeydown: (e) => { if (e.key === 'Enter') name.blur(); } });
    name.value = page.name;
    return h('div', { class: 'cn-tete' }, h('p', { class: 'cn-petit' }, `Page ${folio}, ouverte le ${DAY.format(page.versions[0].date)}`), name);
  }
  function figure(page, version) {
    const worn = vestiaire.current.version?.id === version.id, rank = page.versions.indexOf(version), before = page.versions[rank - 1], moved = before ? changesBetween(before, version) : [];
    const said = !before ? (page.versions.length > 1 ? 'La première idée.' : '') : moved.length ? `Depuis la version ${before.n} : ${LIST.format(moved)}.` : `Pareille à la version ${before.n}.`;
    return h('figure', { class: 'cn-photo' }, h('div', { class: 'cn-tirage' }, portrait(version.photo, `${page.name}, version ${version.n}`)),
      h('figcaption', {}, h('b', {}, `Version ${version.n}`), h('span', {}, DAY.format(version.date)), said && h('span', {}, said), worn && h('span', { class: 'cn-porte' }, 'Sur le mannequin')));
  }
  const strip = (page, chosen) => (page.versions.length < 2 ? null : h('div', { class: 'cn-versions', role: 'group', 'aria-label': 'Versions' }, page.versions.map((v) => h('button', { type: 'button', 'data-cle': `version-${v.id}`, 'aria-pressed': String(v === chosen), 'aria-label': `Version ${v.n}, ${DAY.format(v.date)}`, onClick: () => act.choose(page.id, v.id) }, portrait(thumbOf(v)), h('span', {}, String(v.n))))));
  function actions(page, version) {
    const worn = vestiaire.current.version?.id === version.id, drawn = isDrawn(version.creation.design.type), many = page.versions.length > 1;
    const sharing = createShare({ make: () => share.address(page.id, version.id), send: share.send, notify: tell, clothed: () => vestiaire.clothed(page.id, version.id) });
    return h('div', { class: 'cn-gestes' },
      worn ? button('Retourner à l’établi', () => act.leave(), 'principal') : button(many ? `Reprendre la version ${version.n}` : 'Reprendre cette tenue', () => act.wear(page.id, version.id), 'principal'),
      h('div', { class: 'cn-suite' }, !worn && button('Comparer', () => act.compare(page.id, version.id), 'clair'), !drawn && sharing.start, many && button('Supprimer', () => act.remove(page.id, version.id), 'clair')),
      drawn ? h('p', { class: 'cn-petit' }, DRAWN) : [sharing.said, sharing.result]);
  }
  function cloths({ creation: { design }, cloth }) {
    const own = pictures.of(cloth ?? null), coupon = design.coupon?.sur.length ? design.coupon : null;
    return h('div', { class: 'cn-tissus' }, h('h3', {}, outfit(design)), h('ul', {}, partsOf(design.type, design).map((part) => swatch(`${PARTS[part]} ${THREADS.find((t) => t.id === design[part])?.label.toLowerCase() ?? ''}`, { '--teinte': hexOf(design[part]) })),
      coupon && swatch('Votre tissu', { '--teinte': coupon.teinte, ...(own && { 'background-image': `url("${own}")`, 'background-size': 'cover' }) })));
  }
  /** Le dessin d'où vient la tenue, collé dans la page. Il sort de la mémoire un peu après elle. */
  function drawing({ creation: { design: { type } } }) {
    if (!isDrawn(type)) return null;
    const image = h('img', { alt: 'Votre dessin', hidden: true, draggable: 'false' }), root = h('div', { class: 'cn-dessin' }, image);
    const seen = pictures.drawing(type);
    if (typeof seen === 'string') { image.src = seen; image.decoding = 'sync'; image.hidden = false; } else seen?.then((src) => { if (src) { image.src = src; image.hidden = false; } else root.hidden = true; });
    return root;
  }
  function notes(page) {
    let timer = 0, typed = false;
    const save = () => { clearTimeout(timer); if (typed) act.note(page.id, text.value); typed = false; };
    const text = h('textarea', { class: 'cn-main', 'data-cle': 'note', maxlength: String(LONGEST_NOTE), rows: 4, 'aria-label': 'Notes', placeholder: 'Une idée, une mesure, une occasion…', onInput: () => { typed = true; clearTimeout(timer); timer = setTimeout(save, WRITTEN); }, onBlur: save });
    text.value = act.unsaved(page.id) ?? page.note;
    return h('div', { class: 'cn-notes' }, text);
  }
  const removal = (page) => button(page.versions.length > 1 ? `Supprimer la page et ses ${page.versions.length} versions` : 'Supprimer la page', () => act.remove(page.id), 'cn-oter');

  const sheet = (...children) => h('div', { class: 'cn-feuille' }, children.flat());
  return {
    /**
     * Les deux côtés d'une double page ; un seul, à dérouler, si l'écran n'en montre qu'une.
     * @param {object} spread voir feuillets.js @param {{ single: boolean, version?: object }} how `version` : celle qu'on regarde @returns {{ left: HTMLElement|null, right: HTMLElement }}
     */
    of({ key, left, right, page, folio }, { single, version }) {
      if (!page) {
        const empty = h('p', { class: 'cn-main cn-vide' }, 'Habillez le mannequin, dessinez une robe, choisissez un tissu : la tenue que vous garderez s’écrira ici.');
        if (key !== 'sommaire') return { left: sheet(grid(left)), right: sheet(right.length ? grid(right) : null) };
        if (single) return { left: null, right: sheet(welcome(), right.length ? grid(right) : null) };
        return { left: sheet(h('div', { class: 'cn-garde' }, welcome())), right: sheet(right.length ? grid(right) : empty) };
      }
      const top = head(page, folio), photo = figure(page, version), list = strip(page, version), todo = actions(page, version), fabrics = cloths(version), sketch = drawing(version), note = notes(page), away = removal(page);
      if (single) return { left: null, right: sheet(top, photo, list, todo, fabrics, sketch, note, away) };
      return { left: sheet(top, h('div', { class: 'cn-planche' }, sketch, fabrics), note, away), right: sheet(photo, list, todo) };
    },
  };
}
