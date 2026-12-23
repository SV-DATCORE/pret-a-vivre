// La planche à tissus : on y pose la photo d'un coupon, on choisit la partie à garder, et l'atelier en fait un tissu qui se répète.
import { ACCEPTS, openDrawing } from '../dessin/image.js';
import { unroll, WIDTH } from '../garment/coupon.js';
import { clamp } from '../core/sdf.js';
import { button, h, svg } from '../ui/dom.js';
import { cornersOf, framed, LEAST } from './cadre.js';
import { CUT, evened, nameOf, seamless, toneOf } from './raccord.js';
import './planche.css';

const FIRST = { share: 0.72, span: 0.3 }, SPAN = [0.05, 2], LEAN = 45, PAUSE = 140, VIEW = 320, REPEATS = 2.4;
const KEYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const CM = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }), BROKEN = 'La planche à tissus a eu un accroc. Réessayez, ou choisissez une autre photo.';
const wordsOf = (e) => { if (e.constructor === Error) return e.message; console.error(e); return BROKEN; };

/** @param {{ host: HTMLElement, onOpen: () => void, onClose: () => void, onCut: (cloth: { id: string, teinte: string, large: number }, piece: string|null) => void }} parts `piece` : la pièce à y couper, `null` pour les mêmes qu'avant */
export function createPlank({ host, onOpen, onClose, onCut }) {
  let photo = null, frame = null, piece = 'haut', tile = null, light = true, span = FIRST.span, timer = 0, turn = 0, grip = null, quarter = 0;
  let kept = null; // le dernier tissu coupé, avec sa photo et ses réglages : quitter la planche sans couper y ramène
  const size = () => ({ w: photo.width, h: photo.height });
  const picker = h('input', { type: 'file', accept: ACCEPTS, hidden: true, onChange: () => { const [file] = picker.files; picker.value = ''; if (file) load(file); } }), pick = () => picker.click();
  const title = h('h2', { id: 'planche-titre', tabindex: '-1' }, 'Votre tissu'), refusal = h('p', { class: 'pt-refus', role: 'alert' });

  // La photo, et la découpe qu'on y déplace : au doigt, à la souris ou au clavier.
  const canvas = h('canvas', { 'aria-hidden': 'true' }), veil = svg('path', { class: 'pt-voile', 'fill-rule': 'evenodd' }), thread = svg('path', { class: 'pt-fil' }), layer = svg('svg', { 'aria-hidden': 'true' }, veil, thread);
  const heads = [0, 1, 2, 3].map((i) => h('i', { class: 'pt-coin', 'data-coin': String(i) })), hand = h('button', { type: 'button', class: 'pt-main', 'aria-label': 'Découpe. Flèches du clavier pour la déplacer.', onKeydown: (e) => { const way = KEYS[e.key]; if (!way) return; e.preventDefault(); const step = e.shiftKey ? 0.06 : 0.015; put({ x: frame.x + way[0] * step, y: frame.y + way[1] * step }); } });
  const sheet = h('div', { class: 'pt-photo' }, canvas, layer, hand, ...heads);
  const at = (e) => { const box = sheet.getBoundingClientRect(); return [(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height]; };
  sheet.addEventListener('pointerdown', (e) => {
    if (!frame) return;
    e.preventDefault(); sheet.setPointerCapture(e.pointerId);
    const [x, y] = at(e); grip = { corner: e.target.dataset?.coin !== undefined, dx: frame.x - x, dy: frame.y - y };
  });
  sheet.addEventListener('pointermove', (e) => {
    if (!grip) return;
    const [x, y] = at(e), { w, h: tall } = size();
    if (!grip.corner) { put({ x: x + grip.dx, y: y + grip.dy }); return; }
    // Un coin tiré agrandit autour du milieu : la découpe reste carrée.
    put({ share: (Math.SQRT2 * Math.hypot((x - frame.x) * w, (y - frame.y) * tall)) / Math.min(w, tall) });
  });
  for (const end of ['pointerup', 'pointercancel']) sheet.addEventListener(end, () => { grip = null; });

  const range = (id, label, props, onInput) => { const input = h('input', { type: 'range', id, ...props, onInput: () => onInput(Number(input.value)) }), value = h('output', { for: id }); return { input, value, root: h('div', { class: 'champ' }, h('div', { class: 'entre' }, h('label', { for: id }, label), value), input) }; };
  const wide = range('tissu-photo', 'Largeur de tissu visible sur la photo', { min: String(SPAN[0] * 100), max: String(SPAN[1] * 100), step: '1' }, (v) => { span = v / 100; tell(); });
  const share = range('tissu-decoupe', 'Taille de la découpe', { min: String(LEAST * 100), max: '100', step: '1' }, (v) => put({ share: v / 100 })), lean = range('tissu-fil', 'Droit-fil', { min: String(-LEAN), max: String(LEAN), step: '1' }, (v) => put({ lean: quarter * 90 + v }));
  const even = h('input', { type: 'checkbox', checked: true, onChange: () => { light = even.checked; soon(); } });
  const preview = h('canvas', { width: VIEW, height: VIEW, class: 'pt-raccord', role: 'img', 'aria-label': 'Aperçu du tissu répété' }), note = h('p', { class: 'aide' });
  const sew = button('Couper dans ce tissu', () => finish(), 'principal');
  const empty = h('div', { class: 'pt-accueil' }, h('p', { class: 'pt-voix' }, 'Posez votre coupon.'), h('p', {}, 'Photographiez-le à plat, bien en face et bien éclairé. Il devient le tissu de votre pièce, avec son vrai motif, à sa vraie taille.'), button('Choisir une photo', pick, 'principal'), h('p', { class: 'aide' }, 'La photo reste sur votre appareil. Rien n’est envoyé.'));
  const work = h('div', { class: 'pt-travail' }, h('div', { class: 'pt-plan' }, sheet), h('div', { class: 'pt-cote' }, h('div', { class: 'pt-reglages' },
    h('figure', {}, preview, h('figcaption', { class: 'aide' }, 'Le tissu, une fois répété')), wide.root, note, share.root, lean.root,
    h('div', { class: 'ligne' }, h('label', { class: 'pt-case' }, even, 'Égaliser la lumière'), button('Tourner d’un quart', () => { quarter = (quarter + 1) % 4; put({ lean: quarter * 90 + Number(lean.input.value) }); }, 'discret'))),
  h('div', { class: 'pt-pied' }, button('Changer de photo', pick, 'clair'), sew)));
  const dialog = h('dialog', { class: 'planche-tissu', 'aria-labelledby': 'planche-titre' }, h('header', {}, title, button('Fermer', () => close(), 'discret')), refusal, empty, work, picker);
  host.append(dialog);

  function view() { empty.hidden = Boolean(photo); work.hidden = !photo; }
  function draw() {
    const { w, h: tall } = size(), corners = cornersOf(frame, { w, h: tall }), path = `M${corners.map((c) => c.map((v) => v.toFixed(1)).join(' ')).join('L')}Z`;
    veil.setAttribute('d', `M0 0H${w}V${tall}H0Z${path}`); thread.setAttribute('d', path);
    corners.forEach(([x, y], i) => { heads[i].style.left = `${(100 * x) / w}%`; heads[i].style.top = `${(100 * y) / tall}%`; });
    hand.style.left = `${100 * frame.x}%`; hand.style.top = `${100 * frame.y}%`;
    share.input.value = String(Math.round(frame.share * 100)); share.value.textContent = `${CM.format(frame.share * 100)} %`;
    lean.value.textContent = `${lean.input.value}°`;
    tell();
  }
  const large = () => (span * frame.share * Math.min(photo.width, photo.height)) / photo.width;
  function tell() {
    wide.value.textContent = `${CM.format(span * 100)} cm`;
    note.textContent = tile ? `Le motif se répétera tous les ${CM.format(Math.max(1, (100 * large() * tile.canvas.width) / CUT))} cm.` : '';
  }
  function put(patch) { frame = framed({ ...frame, ...patch }, size()); draw(); soon(); }
  // Le raccord se recalcule quand la main s'arrête.
  const soon = () => { clearTimeout(timer); sew.disabled = true; timer = setTimeout(() => { try { join(); sew.disabled = false; } catch (e) { refusal.textContent = wordsOf(e); } }, PAUSE); };
  function join() {
    const { w, h: tall } = size(), cut = Object.assign(document.createElement('canvas'), { width: CUT, height: CUT }), ctx = cut.getContext('2d', { willReadFrequently: true }), scale = CUT / (frame.share * Math.min(w, tall));
    ctx.imageSmoothingQuality = 'high'; ctx.translate(CUT / 2, CUT / 2); ctx.scale(scale, scale); ctx.rotate((-frame.lean * Math.PI) / 180); ctx.drawImage(photo, -frame.x * w, -frame.y * tall);
    const { data } = ctx.getImageData(0, 0, CUT, CUT), made = seamless(light ? evened(data, CUT) : data, CUT), out = Object.assign(document.createElement('canvas'), { width: made.w, height: made.h });
    out.getContext('2d').putImageData(new ImageData(made.data, made.w, made.h), 0, 0);
    tile = { canvas: out, made };
    const show = preview.getContext('2d'), zoom = VIEW / (REPEATS * Math.min(made.w, made.h));
    show.setTransform(zoom, 0, 0, zoom, 0, 0); show.imageSmoothingQuality = 'high';
    for (let y = 0; y * made.h * zoom < VIEW; y++) for (let x = 0; x * made.w * zoom < VIEW; x++) show.drawImage(out, x * made.w, y * made.h);
    tell();
  }
  /** Pose une photo sur la planche, avec ses réglages. */
  function lay(set) {
    ({ photo, quarter, span, light } = set); tile = null; even.checked = light; lean.input.value = String(set.lean); wide.input.value = String(Math.round(span * 100));
    Object.assign(canvas, { width: photo.width, height: photo.height }); canvas.getContext('2d').drawImage(photo, 0, 0);
    layer.setAttribute('viewBox', `0 0 ${photo.width} ${photo.height}`); sheet.style.setProperty('--allure', String(photo.width / photo.height));
    view(); put(set.frame);
  }
  async function load(file) {
    const mine = ++turn; refusal.textContent = '';
    try {
      const { vue } = await openDrawing(file);
      if (mine !== turn || !dialog.open) return;
      lay({ photo: vue, quarter: 0, span: FIRST.span, light, lean: 0, frame: { x: 0.5, y: 0.5, share: FIRST.share, lean: 0 } });
    } catch (e) { if (mine === turn) refusal.textContent = wordsOf(e); }
  }
  function finish() {
    const { canvas: out, made } = tile, id = nameOf(made);
    unroll(id, out); kept = { id, photo, quarter, span, light, lean: Number(lean.input.value), frame };
    // Fermée d'abord, la planche rend le clavier au panneau ; il le passe à ce qui se voit une fois le tissu coupé.
    const cloth = { id, teinte: toneOf(made.data), large: clamp(large(), WIDTH.least, WIDTH.most) };
    close(); onCut(cloth, piece);
  }
  function close() { if (dialog.open) dialog.close(); }
  dialog.addEventListener('close', () => { turn += 1; clearTimeout(timer); onClose(); });
  dialog.addEventListener('paste', (e) => { const [file] = e.clipboardData?.files ?? []; if (file) { e.preventDefault(); load(file); } });
  view();
  return {
    get opened() { return dialog.open; }, close,
    /** Nom du dernier tissu coupé ici : sa photo est encore sur la planche. */
    get cut() { return kept?.id ?? ''; },
    /** @param {'haut'|'bas'|'veste'|null} next pièce à couper, `null` pour celles qui le sont déjà @param {File|null} [file] photo déjà choisie @param {boolean} [fresh] une autre photo que celle du tissu coupé */
    open(next, file = null, fresh = false) {
      if (!dialog.open) {
        piece = next; onOpen(); refusal.textContent = ''; dialog.showModal(); title.focus({ preventScroll: true });
        if (fresh) { photo = null; view(); } else if (kept && !file) lay(kept); else if (photo && !file) soon();
      }
      if (file) load(file);
    },
  };
}
