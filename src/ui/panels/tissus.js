// La tissuthèque : la matière de chaque pièce, choisie sur un échantillon à ses couleurs, vu au compte-fils.
import PIECES_OF from '../../assets/geometrie.bin?pieces';
import samplesUrl from '../../assets/tissus/compte-fils.bin?plie';
import { loadGeometry } from '../../core/geometry.js';
import { CUT } from '../../coupon/raccord.js';
import { boltOf, couponFill } from '../../garment/coupon.js';
import { resolveDesign } from '../../garment/design.js';
import { tintOf } from '../../garment/etoffes.js';
import { weaveTexture } from '../../garment/fabric.js';
import { bottomsOf, drapedDesign, isWhole, MODELS, vesteDesign, vesteOf, VESTES } from '../../garment/models.js';
import { isDraped, nameOf } from '../../garment/souples.js';
import { cloths, weaveOf } from '../../garment/tailoring.js';
import { button, choices, h, handOver } from '../dom.js';
import { lit, reduced } from '../loupe.js';
import './tissus.css';

const SIZE = 96; // côté d'un échantillon, en pixels : le même que dans compte-fils.bin
const SLOTS = ['tissu', 'toile', 'drap'], CUT_OF = { tissu: 'haut', toile: 'bas', drap: 'veste' };
/** Pièces qu'on peut couper dans une matière : leur nom, et la pièce telle que le tailleur la voit. Un pantalon droit ou un short reste en sergé. */
export const PIECES = {
  tissu: { name: (d) => (bottomsOf(d) === 'combinaison' ? nameOf('combinaison') : MODELS[d.type].label), worn: () => true, alone: (d) => d },
  toile: { name: (d) => nameOf(bottomsOf(d)), worn: (d) => isDraped(bottomsOf(d)) && bottomsOf(d) !== 'combinaison', alone: drapedDesign },
  drap: { name: (d) => VESTES[vesteOf(d)].label, worn: (d) => Boolean(vesteOf(d)), alone: vesteDesign },
};
/** @param {object} design @returns {string[]} réglages de matière que cette tenue accepte */
export const slotsOf = (design) => SLOTS.filter((slot) => PIECES[slot].worn(design));

/** Les échantillons de la maison et ceux des étoffes, lus à la première ouverture du volet. @param {{ seen: () => boolean, onReady: () => void }} options `seen` : le volet est-il ouvert ? */
function createSamples({ seen, onReady }) {
  const own = new Map(), left = new Set([PIECES_OF.echantillons.url, samplesUrl]); let bolt = {};
  const fetchBolt = (url) => { left.delete(url); loadGeometry(url).then((tree) => { bolt = { ...bolt, ...tree }; onReady(); }).catch(() => { left.add(url); }); };
  return (weave) => {
    if (own.has(weave)) return own.get(weave);
    if (bolt[weave]) return bolt[weave];
    try { const { data, width } = weaveTexture(weave).image; own.set(weave, reduced(data, width, SIZE)); return own.get(weave); } catch { /* matière pas encore chargée : son échantillon arrive avec les autres */ }
    if (seen()) left.forEach(fetchBolt);
    return null;
  };
}

function createSwatch(sampleOf) {
  const canvas = h('canvas', { width: SIZE, height: SIZE, class: 'echantillon', 'aria-hidden': 'true' }), ctx = canvas.getContext('2d'); let drawn = '';
  return {
    canvas,
    draw(weave, design) {
      const tile = sampleOf(weave.weave), tint = tintOf(design), key = [weave.weave, design.corps, tint].join();
      if (!tile || key === drawn) return;
      drawn = key; ctx.putImageData(new ImageData(lit(tile, SIZE, { corps: design.corps, tint, shine: (1 - weave.rough) * .7 }), SIZE, SIZE), 0, 0);
    },
  };
}

const CM = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }), SPAN = 0.24; // tissu montré par l'échantillon du visiteur, en mètres
/** Largeur du carreau qui se répète, en part de la découpe. */
const shareOf = (id) => (boltOf(id)?.width ?? CUT) / CUT;
/** Pièces d'une tenue qu'on peut couper dans le tissu du visiteur, avec leur nom. @param {object} design @returns {{ piece: 'haut'|'bas'|'veste', name: string }[]} */
export const cuttable = (design) => slotsOf(design).map((slot) => ({ piece: CUT_OF[slot], name: PIECES[slot].name(design) }));

/** Le tissu du visiteur : sa photo, les pièces qu'il y coupe et la taille du motif. @param {{ store: object, cloth: object, pieceOf: () => string }} context */
function createOwnCloth({ store, cloth, pieceOf }) {
  const first = button('Photographier un tissu', () => cloth.open(pieceOf()), 'plein');
  const ask = h('div', { class: 'groupe' }, h('p', { class: 'aide' }, 'Photographiez un coupon à plat : la pièce se coupe dedans, avec son vrai motif. La photo reste sur votre appareil.'), first);
  const canvas = h('canvas', { width: SIZE, height: SIZE, class: 'coupon', 'aria-hidden': 'true' }), ctx = canvas.getContext('2d'), note = h('p', { class: 'aide' });
  const cuts = choices({ legend: 'Pièces coupées dans votre tissu', kind: 'puces', multiple: true, options: Object.values(CUT_OF).map((id) => ({ id, label: '' })), onChange: (id, on) => { const { sur } = store.get().design.coupon; store.dispatch('setCoupon', { sur: on ? [...sur, id] : sur.filter((p) => p !== id) }); } });
  const input = h('input', { type: 'range', id: 'motif-tissu', min: '1', max: '60', step: '1', onInput: () => { const { id } = store.get().design.coupon; store.dispatch('setCoupon', { large: Number(input.value) / 100 / shareOf(id) }); } }), value = h('output', { for: 'motif-tissu' });
  // Recadrer ou changer de photo garde les pièces déjà coupées ; sans aucune, on coupe celle qu'on regarde.
  const same = () => (store.get().design.coupon.sur.length ? null : pieceOf());
  const again = button('Recadrer', () => cloth.open(same()), 'discret'), other = button('Autre photo', () => cloth.open(same(), null, true), 'discret');
  const off = button('Retirer', () => { store.dispatch('setCoupon', null); handOver(first); }, 'discret');
  const worn = h('div', { class: 'groupe' }, h('div', { class: 'coupon-porte' }, canvas, h('div', {}, cuts.root, note)), h('div', { class: 'champ' }, h('div', { class: 'entre' }, h('label', { for: 'motif-tissu' }, 'Le motif se répète tous les'), value), input),
    h('div', { class: 'ligne' }, again, other, off));
  let drawn = '';
  return {
    root: h('section', { class: 'groupe votre-tissu' }, h('h3', {}, 'Votre tissu'), ask, worn),
    update({ design }) {
      const { coupon } = design, cut = Boolean(coupon) && !ask.hidden && ask.contains(document.activeElement); ask.hidden = Boolean(coupon); worn.hidden = !coupon;
      if (!coupon) return;
      const own = cuttable(design), key = [coupon.id, coupon.teinte, coupon.large].join(), there = Boolean(boltOf(coupon.id));
      cuts.items.forEach((item) => { const named = own.find((o) => o.piece === item.id); item.label.hidden = !named; if (named) item.label.lastChild.textContent = named.name; });
      cuts.set(coupon.sur); const every = Math.max(1, Math.round(coupon.large * shareOf(coupon.id) * 100)); input.max = String(Math.max(60, every)); input.value = String(every); value.textContent = `${CM.format(every)} cm`; input.setAttribute('aria-valuetext', value.textContent);
      // Reçu par un lien, le tissu n'a que sa teinte : son image n'a pas quitté l'appareil de celui qui l'envoie.
      note.hidden = there; note.textContent = 'Ce tissu vient d’un lien : seule sa teinte a voyagé. Prenez-en une photo pour retrouver son motif.';
      again.hidden = !cloth.holds(coupon.id); input.parentElement.hidden = !there;
      if (cut) handOver(again, other);
      if (key !== drawn) { drawn = key; ctx.fillStyle = couponFill(ctx, { coupon: { ...coupon, sur: ['haut'] } }, SPAN, SIZE) ?? coupon.teinte; ctx.fillRect(0, 0, SIZE, SIZE); }
    },
  };
}

/** @param {{ store: object, cloth: object }} context `cloth` : la planche à tissus, ouverte à la demande */
export function createCloths({ store, cloth }) {
  let slot = 'tissu', grid = null, shape = '';
  const mine = createOwnCloth({ store, cloth, pieceOf: () => CUT_OF[slot] });
  const sampleOf = createSamples({ seen: () => !root.hidden, onReady: () => update(store.get()) });
  const piece = choices({ legend: 'Pièce à couper', kind: 'bascule', options: SLOTS.map((id) => ({ id, label: '' })), onChange: (id) => { slot = id; update(store.get()); } });
  const holder = h('div', {}), detail = h('p', { class: 'aide' }), note = h('p', { class: 'aide' });
  // Une grille par liste de matières : elle ne change qu'avec le modèle.
  const lay = (list) => {
    const swatches = new Map(Object.keys(list).map((id) => [id, createSwatch(sampleOf)]));
    const group = choices({ legend: 'Matière', kind: 'etoffes', options: Object.entries(list).map(([id, { label }]) => ({ id, content: h('span', { class: 'etoffe' }, swatches.get(id).canvas, label) })), onChange: (id) => store.dispatch('setDesign', { [slot]: id }) });
    holder.replaceChildren(group.root);
    return { group, swatches };
  };
  function update(state) {
    const { design } = state;
    mine.update(state);
    const slots = slotsOf(design); if (!slots.includes(slot)) slot = slots[0];
    piece.root.hidden = slots.length < 2;
    piece.items.forEach((item) => { item.label.hidden = !slots.includes(item.id); if (slots.includes(item.id)) item.label.lastChild.textContent = PIECES[item.id].name(design); });
    piece.set(slot);
    const alone = PIECES[slot].alone(resolveDesign(design)), list = cloths(alone.type), now = `${slot} ${alone.type}`;
    if (now !== shape) { shape = now; grid = lay(list); }
    const chosen = design[slot] && list[design[slot]] ? design[slot] : Object.keys(list).find((id) => list[id].label === weaveOf(alone).label) ?? 'uni';
    grid.group.set(chosen);
    grid.swatches.forEach((swatch, id) => swatch.draw(list[id], { ...alone, tissu: id }));
    detail.textContent = list[chosen].detail ?? ''; detail.hidden = !list[chosen].detail;
    note.hidden = isWhole(design.type) || slots.includes('toile') || bottomsOf(design) === 'combinaison';
  }
  note.textContent = 'Le pantalon droit et le short se taillent en sergé. Une jupe ou un pantalon souple, dans « Style », prend toutes les étoffes.';
  const root = h('div', { class: 'volet' }, piece.root, holder, detail, note, mine.root);
  return { root, update };
}
