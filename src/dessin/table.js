// La table de coupe : on y pose un dessin, on vérifie ce que l'atelier y a lu, et il devient une tenue sur le mannequin.
import croquis from '../assets/croquis.svg?url';
import toilesUrl from '../assets/toiles.bin?plie';
import { loadGeometry } from '../core/geometry.js';
import { button, h } from '../ui/dom.js';
import { newDrawn } from '../vestiaire/patron.js';
import { createSketch } from './calque.js';
import { createAtelier } from './client.js';
import { ACCEPTS, closer, openDrawing } from './image.js';
import { createSettings } from './reglages.js';
import { drawPlanche } from './planche.js';
import { planOf, resorted, resumed, wishOf } from './recette.js';
import { modelOf } from './registre.js';
import './table.css';

const SHEET = { large: 2048, small: 1024 }; // côté de la feuille teinte, en pixels
const WORDS = {
  lecture: 'On étudie votre dessin…', reprise: 'On ressort votre dessin et vos réglages…', couture: 'On coupe la toile, on la monte sur le mannequin, on la teint…',
  vide: 'Aucun vêtement ne se détache de cette image. Essayez une vue de face, entière, sur un fond uni, ou recadrez autour de la tenue.',
  reste: 'Il ne reste plus de tissu avec ce choix : la zone est gardée.', rate: 'Rien ne se détache à cet endroit. Touchez plutôt le milieu du vêtement.',
  tri: 'L’atelier détoure la tenue…', croquis: 'Notre croquis n’a pas pu être chargé. Réessayez.', panne: 'La table de coupe a eu un accroc. Réessayez, ou choisissez une autre image.',
};
const HINTS = {
  dessin: 'Le fil rouge suit ce qui sera cousu. Touchez une zone pour l’ajouter ou la retirer, et déplacez les épingles si une mesure est fausse.',
  photo: 'Touchez la tenue sur la photo, une fois par couleur : l’atelier la détache du décor.',
  detouree: 'Le fil rouge suit ce qui sera cousu. Touchez une partie oubliée pour l’ajouter, une partie en trop pour la retirer.',
};
const mirrored = (name) => (name.endsWith('G') ? `${name.slice(0, -1)}D` : name.endsWith('D') ? `${name.slice(0, -1)}G` : null);
const painted = (data, size) => { const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size }); canvas.getContext('2d', { willReadFrequently: true }).putImageData(new ImageData(data, size, size), 0, 0); return canvas; };

/** Nos refus sont écrits pour le visiteur. Le reste est une panne : on la note, et on le dit simplement. */
const wordsOf = (e) => { if (e.constructor === Error) return e.message; console.error(e); return WORDS.panne; };

/**
 * @param {{ host: HTMLElement, studio: object, small: boolean, onOpen: () => void, onClose: () => void, onWorn: (done: Promise<boolean>) => void }} parts
 *   `small` : téléphone, la feuille est peinte plus petite ; `onWorn` : la tenue est cousue ; `done` se tient quand elle est entière sur le mannequin
 */
export function createTable({ host, studio, small, onOpen, onClose, onWorn }) {
  const { geo, reserve } = studio, atelier = createAtelier(async () => { const [toiles] = await Promise.all([loadGeometry(toilesUrl), reserve.fetch(['bottoms/trousers'])]); return { toiles, figure: geo.body.figure, below: geo.bottoms.trousers.position }; });
  let shown = null; // l'image dont la coupe a déjà été montrée : une retouche se tisse sans repasser sur la table lumineuse
  let laid = null, taken = {}, rear = null; // la tenue cousue avec ce qui est sur la table ; comment l'image a été lue ; l'image du dos, si elle est à part
  let source = null, drawing = null, seen = null, plan = null, cut = null, settled = null, working = false, sorting = false;
  const turns = { task: 0, sort: 0, measure: 0 }; // la dernière demande de chaque sorte compte seule

  const picker = h('input', { type: 'file', accept: ACCEPTS, hidden: true, onChange: () => { const [file] = picker.files, back = picker.dataset.pour === 'dos'; picker.value = ''; if (file) (back ? turnOver(file) : load(file)); } });
  const pick = (pour = 'devant') => { picker.dataset.pour = pour; picker.click(); };
  const sketch = createSketch({ onPin: movePin, onTouch: touch }), settings = createSettings({ onChange: change, onSwatch: (i, on) => sort({ on: plan.on.map((v, k) => (k === i ? on : v)) }), onUndo: () => sort({ touches: plan.touches.slice(0, -1) }), onBack: () => pick('dos'), onMode: (photo) => load(source, photo), near: sketch.near });
  const title = h('h2', { id: 'table-titre', tabindex: '-1' }, 'La table de coupe'), message = h('p', { class: 'tc-refus', role: 'alert' }), refusal = h('p', { class: 'tc-refus', role: 'alert' });
  const empty = h('div', { class: 'tc-accueil' }, h('p', { class: 'tc-voix' }, 'Posez votre dessin.'), h('p', {}, 'Croquis, dessin technique ou photo du vêtement : de face et en entier. Il devient une tenue en trois dimensions.'),
    message, h('div', { class: 'tc-appels' }, button('Choisir une image', () => pick(), 'principal'), button('Essayer avec notre croquis', () => sample(), 'clair')), h('p', { class: 'aide' }, 'L’image reste sur votre appareil. Rien n’est envoyé.'));
  const sew = button('Coudre la tenue', () => stitch(), 'principal'), work = h('div', { class: 'tc-travail' }, sketch.root, h('div', { class: 'tc-cote' }, settings.root, h('div', { class: 'tc-pied' }, refusal, button('Changer d’image', () => pick(), 'clair'), sew)));
  const wait = h('div', { class: 'tc-attente', role: 'status' }, h('p', { class: 'tc-voix' }), h('i', { 'aria-hidden': 'true' }));
  const hint = h('p', { class: 'aide tc-mode', role: 'status' });
  const dialog = h('dialog', { class: 'table-coupe', 'aria-labelledby': 'table-titre' }, h('header', {}, title, button('Fermer', () => close(), 'discret')), hint, empty, work, wait, picker);
  host.append(dialog);

  function view() {
    const ready = Boolean(plan);
    empty.hidden = ready; work.hidden = hint.hidden = !ready; wait.hidden = !working; sew.disabled = Boolean(working) || sorting || !plan?.pins;
    [empty, work].forEach((part) => { part.inert = Boolean(working); });
    if (working) wait.firstChild.textContent = working;
  }
  function draw() {
    const hidden = [...(plan.bustier ? ['epauleG', 'epauleD'] : []), ...(plan.bustier || !plan.manches ? ['poignetG', 'poignetD'] : [])];
    sketch.place(plan.pins, hidden); sketch.marks(seen.photo ? plan.touches : null); settings.update(plan, seen, cut);
    hint.textContent = sorting && seen.photo ? WORDS.tri : HINTS[!seen.photo ? 'dessin' : seen.pins ? 'detouree' : 'photo']; sketch.root.setAttribute('aria-busy', String(sorting)); sew.disabled = Boolean(working) || sorting || !plan.pins;
  }
  /** Message dans la table : l'avis de l'atelier, derrière elle, ne se verrait pas. */
  const say = (words) => { message.textContent = plan ? '' : words; refusal.textContent = plan ? words : ''; };
  /** Si l'établi a tout perdu, le dessin est à rouvrir. */
  function fail(e) { if (e.lost) { drawing = seen = plan = cut = null; view(); } say(wordsOf(e)); }
  /**
   * Mène une tâche longue derrière l'écran d'attente. Une nouvelle tâche remplace celle en cours, dont la suite est abandonnée.
   * @param {string} words @param {(current: () => boolean) => Promise<void>} job `current` : cette tâche est-elle encore la dernière demandée ?
   */
  async function busy(words, job) {
    const mine = ++turns.task, current = () => mine === turns.task, held = document.activeElement;
    let fault = null;
    working = words; say(''); view();
    try { await job(current); } catch (e) { fault = e; }
    if (!current()) return;
    working = false; view(); if (fault) fail(fault);
    if (dialog.open && !dialog.contains(document.activeElement)) (dialog.contains(held) && held.offsetParent ? held : title).focus({ preventScroll: true });
  }

  /** Mesures affichées : redemandées à chaque réglage. */
  async function measure() {
    const mine = ++turns.measure, latest = () => mine === turns.measure && plan;
    if (!plan.pins) return;
    try { const next = await atelier.ask('mesurer', wishOf(plan)); if (latest()) { cut = next; settings.update(plan, seen, cut); } } catch (e) { if (latest()) fail(e); }
  }
  /** Ouvre l'image et la fait lire. Une tenue petite dans sa page est relue de plus près. @returns {Promise<object[]|null>} l'image, ce qu'on y a lu, et comment ; `null` si une autre image a été demandée entre-temps */
  async function studied(file, photo, current) {
    const at = async (frame, doigt) => {
      const opened = await openDrawing(file, frame), found = current() ? await atelier.ask('lire', { image: { petit: opened.petit, grand: opened.grand }, doigt }) : null;
      return current() ? [opened, found, { cadre: frame ?? null, doigt }] : null;
    };
    const first = await at(undefined, photo), found = first?.[1], frame = found && !found.photo ? closer(found.cadre, found.w / found.h) : null, near = frame && await at(frame, false);
    return !current() ? null : near?.[1] ? near : first;
  }
  /**
   * Pose une image sur la table. Si elle ne se lit pas, celle qui y était reste, avec son travail.
   * @param {File|Blob|(() => Promise<Blob>)} from @param {boolean|null} [photo] le visiteur dit si c'est une photo ; sinon l'établi en décide
   */
  const load = (from, photo = null) => busy(WORDS.lecture, async (current) => {
    const file = from instanceof Blob ? from : await from(), read = await studied(file, photo, current);
    if (!read) return;
    const [opened, found, how] = read;
    if (!found) throw new Error(WORDS.vide);
    await atelier.ask('garder');
    if (!current()) return;
    turns.sort++; sorting = false; source = file; taken = how; laid = rear = null; lay(opened, found, planOf(found));
  });
  /** Montre une image et ses réglages. */
  function lay(opened, found, settings) {
    drawing = opened; seen = found; plan = settings; settled = { on: plan.on, touches: plan.touches }; cut = null;
    sketch.show(drawing.vue, seen.w, seen.h); sketch.outline(seen.mask); draw(); measure();
  }
  /** Ressort le dessin d'une tenue gardée, avec ses réglages. @param {string} type @param {{ image: Blob, dos: Blob|null, cadre: number[]|null, doigt: boolean|null, plan: object }} recette */
  const reopen = (type, { image, dos, cadre, doigt, plan: kept }) => busy(WORDS.reprise, async (current) => {
    const opened = await openDrawing(image, cadre ?? undefined), found = current() && await atelier.ask('lire', { image: { petit: opened.petit, grand: opened.grand }, doigt });
    if (!current()) return;
    if (!found) throw new Error(WORDS.vide);
    await atelier.ask('garder');
    if (dos) { const back = await openDrawing(dos); if (current()) await atelier.ask('retourner', { image: { petit: back.petit, grand: back.grand } }); }
    const again = current() && resorted(kept, planOf(found)) ? await atelier.ask('trier', { on: kept.on, touches: kept.touches }) : null;
    if (!current()) return;
    turns.sort++; sorting = false; source = shown = image; taken = { cadre, doigt }; laid = type; rear = dos;
    lay(opened, again ?? found, resumed(kept, again ?? found));
  });
  const sample = () => load(async () => { const r = await fetch(croquis).catch(() => null); if (!r?.ok) throw new Error(WORDS.croquis); return r.blob(); });
  const turnOver = (file) => busy(WORDS.lecture, async (current) => {
    const { petit, grand } = await openDrawing(file), found = current() && await atelier.ask('retourner', { image: { petit, grand } });
    if (!current()) return;
    if (!found) throw new Error(WORDS.vide);
    rear = file; plan = { ...plan, verso: true, dos: 'dessin' }; draw();
  });
  /** Relit la tenue avec d'autres couleurs ou d'autres zones. Les épingles déjà déplacées restent où elles sont, même si elles bougent pendant la lecture. */
  async function sort(patch) {
    const mine = ++turns.sort, latest = () => mine === turns.sort && plan;
    plan = { ...plan, ...patch }; sorting = true; say(''); draw();
    try {
      const found = await atelier.ask('trier', { on: plan.on, touches: plan.touches });
      if (!latest()) return;
      sorting = false;
      if (!found) {
        const added = seen.photo && plan.touches.at(-1)?.on;
        plan = { ...plan, ...settled }; draw(); say(added ? WORDS.rate : WORDS.reste);
        // L'établi revient lui aussi à la dernière lecture acceptée.
        await atelier.ask('trier', settled); return;
      }
      const own = { ...plan, on: found.swatches.map((s) => s.on) };
      seen = found; cut = found.pins ? cut : null; plan = plan.moved && found.pins ? own : { ...own, moved: false, pins: found.pins, bustier: found.bustier, manches: found.manches };
      settled = { on: plan.on, touches: plan.touches }; sketch.outline(seen.mask); draw(); measure();
    } catch (e) { if (latest()) { sorting = false; plan = { ...plan, ...settled }; draw(); fail(e); } }
  }
  function touch([x, y]) { if (!working && plan) sort({ touches: [...plan.touches, { x, y, on: !seen.mask[y * seen.w + x] }] }); }
  function movePin(name, at, done) {
    const twin = plan.symetrie ? mirrored(name) : null, [dx, dy] = at.map((v, k) => v - plan.pins[name][k]);
    const across = twin && plan.pins[twin] && { [twin]: [plan.pins[twin][0] - dx, plan.pins[twin][1] + dy] };
    plan = { ...plan, moved: true, pins: { ...plan.pins, ...across, [name]: at } };
    draw(); if (done) measure();
  }
  function change(patch) { plan = { ...plan, ...patch }; draw(); if (!('traits' in patch || 'dos' in patch)) measure(); }

  const stitch = () => busy(WORDS.couture, async (current) => {
    const size = small ? SHEET.small : SHEET.large, made = await atelier.ask('coudre', { ...wishOf(plan), traits: plan.traits, dos: plan.dos, size });
    if (!current() || !dialog.open) return;
    const play = shown !== source, piece = {
      type: newDrawn(), suite: laid, geo: made.geo, bas: made.bas, coupe: { plat: made.plat, view: drawing.vue, mask: seen.mask, wide: seen.w }, recette: { image: source, dos: rear, ...taken, plan },
      model: modelOf(made, { feuille: painted(made.sheet, size), vignette: drawing.vignette, planche: drawPlanche(drawing.vue, made.calage, drawing.vue.width / seen.w) }),
    };
    shown = source; laid = piece.type; close(); onWorn(studio.wearDrawing(piece, { play }));
  });

  function close() { if (dialog.open) dialog.close(); }
  dialog.addEventListener('close', () => { onClose(); });
  dialog.addEventListener('paste', (e) => { const [file] = e.clipboardData?.files ?? []; if (file) { e.preventDefault(); load(file); } });
  view();
  return {
    get opened() { return dialog.open; }, close,
    /** Ouvre la table, avec une image déjà choisie s'il y en a une, ou avec le dessin d'une tenue à retoucher. @param {File|null} [file] @param {{ type: string, recette: object }|null} [worn] */
    open(file = null, worn = null) { if (!dialog.open) { onOpen(); dialog.showModal(); title.focus({ preventScroll: true }); } if (file) load(file); else if (worn && worn.type !== laid) reopen(worn.type, worn.recette); },
  };
}
