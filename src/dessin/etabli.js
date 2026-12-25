// L'établi : garde l'image importée, la lit, puis coud la tenue. Il travaille dans un fil séparé (ouvrier.js) et ne connaît rien de l'écran.
import { distance, hexToRgb } from '../core/color.js';
import { alertesOf } from './alertes.js';
import { axisOf } from './contour.js';
import { isPhoto, mainColors, sorted, worn } from './couleurs.js';
import { coupure } from './coupure.js';
import { coudre, moule } from './couture.js';
import { cutOut, viewsOf } from './detourage.js';
import { tailler } from './fiche.js';
import { boxOf, pieces } from './grille.js';
import { jambesOf } from './jambes.js';
import { propose } from './reperes.js';
import { dyed, etoffe, inkOf } from './teinture.js';
import { bareZones, touched } from './zones.js';

const BLANK = 14, KIN = 60; // écart de clarté sous lequel une page est vide ; écart de couleur entre le devant et le dos d'une même tenue
const PLAIN = '#d8d2c4'; // toile écrue, faute de mieux
const SAME = 40; // une teinte du dos à moins de cet écart d'une teinte du devant est la même
const rgb = (hex) => hexToRgb(hex);
const inked = (labels, swatches) => Uint8Array.from(labels, (l) => (l && ['trait', 'flou'].includes(swatches[l - 1].kind) && !swatches[l - 1].on ? 1 : 0));
const within = (mask, other) => mask.map((v, i) => v & other[i]);

/** La tenue d'une photo, détourée au doigt : tout ce qu'on y voit est du tissu, plis et ombres compris. */
function snapped(image, { mask, ground }) {
  const { data, w, h } = image.petit, { labels, swatches } = sorted(data, mask, ground, w, h);
  return { image, mask, ground, plain: true, labels, swatches: swatches.map((s) => ({ ...s, kind: 'tissu', on: true })), neck: null, sol: null, bare: [], photo: true };
}

/** Une vue de la tenue : son détourage et ses teintes. */
function viewed(image, mask, ground, plain) {
  const { data, w, h } = image.petit, { labels, swatches, neck } = sorted(data, mask, ground, w, h);
  return { image, mask, ground, plain, labels, swatches, neck, sol: neck === null ? null : Math.floor(mask.lastIndexOf(1) / w), bare: bareZones(labels, swatches, w, h, neck).map(([x, y]) => ({ x, y, on: false })) };
}

/** Détoure l'image et sépare ses vues : un dessin technique montre souvent le devant puis le dos. */
function opened(image, cut) {
  const { data, w, h } = image.petit, { mask, ground, plain } = cut ?? cutOut(data, w, h), all = viewsOf(mask, w, h);
  return (all.length > 1 ? all.map((v) => v.mask) : [mask]).map((own) => viewed(image, own, ground, plain));
}

/** La tenue d'une vue, avec les teintes gardées et les zones touchées. */
function outfit(view, on = view.swatches.map((s) => s.on), touches = []) {
  const { w, h, data } = view.image.petit, swatches = view.swatches.map((s, i) => ({ ...s, on: Boolean(on[i]) })), base = Uint8Array.from(view.labels, (l) => (l && swatches[l - 1].on ? 1 : 0));
  const { mask, colored } = view.photo ? { mask: base, colored: base } : worn(view.labels, swatches, w, h, touched(base, [...view.bare, ...touches], view.labels, swatches, w, h), view.ground), [whole] = pieces(mask, w, h);
  if (!whole) return null;
  const legs = jambesOf(mask, data, w, whole.box, axisOf(mask, w, h, whole.box)), above = legs && mask.map((v, i) => (i < legs.taille * w ? v : 0));
  return { swatches, legs, mask: above ?? mask, colored: above ? within(colored, above) : colored };
}

/** La tenue d'une vue et ses repères. */
function read(view, on, touches) {
  const { w, h } = view.image.petit, seen = outfit(view, on, touches), read = seen && propose(seen.mask, w, h, view.neck);
  if (!read) return null;
  return { ...seen, ...read };
}

/** Fiche de coupe d'une vue, avec les réglages du visiteur. */
function measured(view, { on, touches, pins, bustier, manches, ...wish }) {
  const seen = outfit(view, on, touches), { w, h } = view.image.petit;
  if (!seen) throw new Error('Aucune zone n’est retenue. Touchez la tenue sur le dessin.');
  const { legs, mask, swatches } = seen, sol = view.sol ?? (legs && !legs.court ? legs.fin : null);
  return { seen, fiche: tailler({ mask, encre: inked(view.labels, swatches), w, h, bustier, manches, pins }, { ...wish, sol, piece: legs ? 'haut' : wish.piece ?? null }) };
}

/** Une page vide : rien à lire, et rien à toucher. */
const blank = (data) => { let low = 255, high = 0; for (let i = 0; i < data.length; i++) if (i % 4 < 3) { low = Math.min(low, data[i]); high = Math.max(high, data[i]); } return high - low < BLANK; };

/** Point du milieu de l'image le plus proche d'une couleur, `null` si aucun ne lui ressemble. */
function alike(data, w, h, tone) {
  let best = { x: w >> 1, y: h >> 1 }, least = Infinity;
  for (let y = Math.round(h * 0.2); y < h * 0.8; y += 2) for (let x = Math.round(w * 0.2); x < w * 0.8; x += 2) { const i = 4 * (y * w + x), away = distance([data[i], data[i + 1], data[i + 2]], tone); if (away < least) { least = away; best = { x, y }; } }
  return least < KIN ? best : null;
}

/** Agrandit un masque lu sur la petite image aux mesures de la grande. */
function enlarged(mask, { petit: p, grand: g }) {
  const out = new Uint8Array(g.w * g.h), k = p.w / g.w;
  for (let y = 0; y < g.h; y++) { const row = Math.min(p.h - 1, Math.floor((y + 0.5) * k)) * p.w; for (let x = 0; x < g.w; x++) out[y * g.w + x] = mask[row + Math.min(p.w - 1, Math.floor((x + 0.5) * k))]; }
  return out;
}

/** Étoffes d'une vue : avec les traits intérieurs du dessin, et sans. */
function cloths(view, colored, swatches, keep) {
  const { data, w, h } = view.image.grand, on = enlarged(colored, view.image), hexes = (keep) => swatches.filter(keep).map((s) => s.hex), ink = inkOf(data, on, hexes((s) => s.on), hexes((s) => s.kind === 'trait'), enlarged(inked(view.labels, swatches), view.image)), clean = etoffe(data, on, w, h, { lines: ink, keep: false });
  return { clean, drawn: keep && ink.includes(1) ? etoffe(data, on, w, h, { lines: ink, keep: true }) : clean };
}
/** Une photo au décor chargé : rien n'est lu tant que la tenue n'a pas été touchée. */
const waiting = ({ petit: { w, h } }) => ({ w, h, net: false, photo: true, figurine: false, mask: new Uint8Array(w * h), swatches: [], bas: null, bustier: false, manches: false, pins: null, alertes: [], dos: false });
const scaled = (list, k) => list.map((v) => (v + 0.5) * k - 0.5);

/** @param {{ toiles: Record<string, object>, figure: { position: Float32Array, normal: Float32Array }, below: Float32Array }} atelier robes de base, corps du mannequin et son pantalon */
export function createEtabli({ toiles, figure, below }) {
  const moulds = {}, mould = (kind) => (moulds[kind] ??= moule(figure, kind === 'haut' ? below : undefined));
  // Ce qui est sur l'établi. `photo` : l'image dont la tenue se détoure au doigt ; `picked` : les endroits touchés, pour ne pas la relire à chaque réglage.
  let now = { face: null, dos: null, photo: null, picked: '' }, next = null;
  const told = (view, on, touches) => {
    const seen = read(view, on, touches), { w, h } = view.image.petit;
    if (!seen) return null;
    const { mask, swatches, legs, bustier, manches, pins } = seen;
    return { w, h, net: view.plain, figurine: view.neck !== null, mask, swatches, bas: legs, bustier, manches, pins, alertes: alertesOf({ mask, w, h, pins, legs, swatches, photo: Boolean(view.photo) }) };
  };
  return {
    /**
     * Lit une image, sans quitter celle qui est sur l'établi. @param {{ image: object, cut?: object, doigt?: boolean|null }} order `doigt` : détourer au doigt, ou jamais ; sinon l'établi en décide
     * @returns {object|null} ce que l'écran montre, `photo` à vrai si la tenue reste à toucher du doigt ; `null` si aucune tenue ne s'en détache
     */
    lire({ image, cut = null, doigt = null }) {
      if (!cut && blank(image.petit.data)) return null;
      const views = opened(image, cut), [first, second = null] = views, { data, w, h } = image.petit;
      if (doigt ?? (!cut && (!first.plain || isPhoto(data, first.labels, first.swatches, w)))) { next = { face: null, dos: null, photo: image, picked: '' }; return waiting(image); }
      const seen = told(first);
      if (!seen) return null;
      next = { face: first, dos: second && read(second) ? second : null, photo: null, picked: '' };
      return { ...seen, dos: Boolean(next.dos), cadre: boxOf(views.map((v) => v.mask), w, h) };
    },
    /** L'écran a retenu la dernière image lue : elle prend la place de l'autre. */
    garder() { if (next) now = next; next = null; return true; },
    /** Ajoute un dessin de dos venu d'une autre image. */
    retourner({ image, cut = null }) {
      const [first] = opened(image, cut), { data, w, h } = image.petit, main = mainColors(now.face?.swatches ?? [])[0], from = main ? alike(data, w, h, rgb(main)) : null;
      // Sur une photo, la couleur du devant montre où est le dos.
      const guided = from && (!first.plain || isPhoto(data, first.labels, first.swatches, w)) ? coupure(data, w, h, [{ ...from, on: true }]) : null, view = guided ? snapped(image, guided) : first;
      if (!read(view)) return null;
      now = { ...now, dos: view }; return { dos: true };
    },
    /** Relit avec d'autres teintes ou d'autres zones. */
    trier({ on, touches }) {
      const { photo, face, picked } = now;
      if (!photo) return told(posed(face), on, touches);
      const asked = JSON.stringify(touches);
      if (asked === picked) return { ...told(face, on, []), photo: true };
      if (!touches.some((t) => t.on)) { now = { ...now, face: null, picked: '' }; return waiting(photo); }
      const { data, w, h } = photo.petit, cut = coupure(data, w, h, touches), view = cut && snapped(photo, cut), seen = view && told(view);
      if (!seen) return null;
      now = { ...now, face: view, picked: asked };
      return { ...seen, photo: true, cadre: boxOf([cut.mask], w, h) };
    },
    /** Mesures lues avec ces réglages, sans coudre. */
    mesurer(wish) { const { dessin: _, profil: __, ...cut } = measured(posed(now.face), wish).fiche; return cut; },
    /**
     * Coud la tenue.
     * @param {{ on: boolean[], touches: object[], pins: object, bustier: boolean, manches: boolean, symetrie: boolean, ampleur: number, ourlet: number|null, encolure: string|null, traits: boolean, dos: 'dessin'|'copie'|'uni', size: number }} wish
     */
    coudre({ traits, dos: behind, size, ...wish }) {
      const { dos } = now, face = posed(now.face), { seen, fiche } = measured(face, wish), { w } = face.image.petit;
      const rear = behind === 'dessin' && dos ? turned(dos, fiche, seen.swatches) : null;
      const made = coudre(fiche, { toiles, body: mould(fiche.piece), behind: rear?.fiche ?? null }), k = face.image.grand.w / w, front = cloths(face, seen.colored, seen.swatches, traits), kept = mainColors(seen.swatches), tones = kept.length ? kept : [leading(face, seen.mask)];
      const back = rear ? cloths(dos, rear.colored, rear.swatches, traits) : null, main = rgb(tones[0]);
      const spots = { front: scaled(made.spots.front, k), back: scaled(made.spots.back, rear ? dos.image.grand.w / dos.image.petit.w : k), turned: made.spots.turned, flank: made.spots.flank };
      const sheet = dyed({ uv: made.geo.uv, index: made.geo.index.subarray(0, made.faces) }, spots, { front: front.drawn, side: front.clean, back: behind === 'uni' ? main : back?.drawn ?? front.clean, rear: back?.clean ?? front.clean, ground: main }, size);
      const { dessin: { k: scale, axe, lignes }, profil: _, ...cut } = fiche;
      return { calage: { k: scale, axe, lignes }, plat: { ...made.plat, k: scale }, dosLu: Boolean(rear), geo: made.geo, sheet, toile: made.toile, tombe: made.tombe, fiche: cut, teintes: tones.slice(0, 3), bas: seen.legs && { hex: seen.legs.hex, court: seen.legs.court } };
    },
  };
}

const posed = (face) => { if (!face) throw new Error('Il n’y a plus de dessin sur l’établi. Rouvrez le vôtre.'); return face; };

/** Teinte la plus présente dans la tenue, même décochée : une zone peut avoir été ajoutée au doigt sans que sa couleur soit retenue. */
function leading({ labels, swatches }, mask) {
  const counts = labels.reduce((all, l, i) => { if (l && mask[i]) all[l - 1]++; return all; }, new Array(swatches.length).fill(0));
  return swatches[counts.indexOf(Math.max(...counts))]?.hex ?? PLAIN;
}

/** Fiche du dos, à la même longueur et avec les mêmes teintes que le devant. */
function turned(view, { ourlet }, swatches) {
  const { w, h } = view.image.petit, on = view.swatches.map((s) => { const twin = swatches.find((q) => distance(rgb(q.hex), rgb(s.hex)) < SAME); return twin ? twin.on : s.on; }), seen = read(view, on);
  return seen && { ...seen, fiche: tailler({ ...seen, w, h }, { ourlet }) };
}
