// Une création, telle qu'on la garde ou qu'on l'envoie. Tout ce qui revient d'ailleurs (mémoire du navigateur, lien reçu) est relu ici, champ par champ.
import { SILHOUETTES } from '../body/silhouettes.js';
import { EMBLEMS } from '../collection.js';
import { FINISHES, FONTS, MANNEQUINS, SETS, THREADS } from '../config.js';
import { HAUT, ROBE } from '../garment/atlas.js';
import { wrapAngle, ZONES } from '../garment/design.js';
import { couponOf, WIDTH } from '../garment/coupon.js';
import { PATTERNS } from '../garment/fabric.js';
import { isDraped } from '../garment/souples.js';
import { isImported, isVeste, isWhole, MODELS, PORTS, retouchable, trimmable, tucks } from '../garment/models.js';
import { trimmed } from '../garment/garnitures.js';
import { PIECES, within } from '../garment/retouches.js';
import { ETOFFES } from '../garment/etoffes.js';
import { FITS, TRIMS, WEAVES } from '../garment/tailoring.js';
import { clamp } from '../core/sdf.js';
import { actions, INITIAL } from '../state.js';
import { PATRONS } from '../dessin/patron.js';
import { KEPT } from '../vue/historique.js';
import { isDrawn } from './patron.js';

const SHEETS = [HAUT.name, ROBE.name, ...Object.values(PATRONS).map((p) => p.layout.name)], FREE = /^libre-[1-9]\d{0,2}$/, HEX = /^#[0-9a-f]{6}$/i, BOLT = /^[0-9a-z]{8,14}$/;
const LONGEST_TEXT = 40, MOST_ZONES = 24, REACH = [-1, 3], SPREAD = [0.005, 0.5];
export const LONGEST_NAME = 40;

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
// `in` accepterait « constructor » : seules les clés écrites dans nos listes comptent.
const among = (list) => (v) => typeof v === 'string' && Object.hasOwn(list, v);
const listed = (list) => (v) => list.some((x) => x.id === v);
const thread = listed(THREADS);
const BOTTOMS = ['trousers', 'shorts'];
const DESIGN = {
  port: among(PORTS), coupe: among(FITS), tissu: among({ ...WEAVES.chemise, ...ETOFFES }), galon: among(TRIMS), motif: among(PATTERNS), finition: among(FINISHES),
  bottom: (v) => BOTTOMS.includes(v) || isDraped(v), toile: among({ ...WEAVES.jupe, ...ETOFFES }), veste: isVeste, drap: among({ ...WEAVES.veste, ...ETOFFES }), surtout: thread,
  poche: (v) => typeof v === 'boolean', corps: thread, second: thread, manches: thread, bas: thread,
};
const ROOM = { mannequin: listed(MANNEQUINS), silhouette: listed(SILHOUETTES), set: among(SETS) };
/** Les réglages reconnus, et ceux de départ à la place des autres. */
const readAll = (rules, raw, base) => Object.fromEntries(Object.entries(rules).map(([key, fine]) => [key, fine(raw[key]) ? raw[key] : base[key]]).filter(([, v]) => v !== undefined));
const words = (v, most) => (typeof v === 'string' ? v.replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, most) : '');

/** Une pièce que l'atelier sait remettre sur le mannequin : une des siennes, ou une tenue dessinée dont la fiche est inscrite (patron.js). */
export const portable = (type) => among(MODELS)(type) && (!isImported(type) || isDrawn(type));

/** Les retouches, dans les bornes de chaque pièce. L'ourlet d'un haut rentré est gardé : il ressort avec lui. */
function altered(design, raw) {
  if (!isObject(raw)) return design;
  const out = { ...design, port: 'libre' }, kept = PIECES.flatMap((piece) => { const own = within(Object.hasOwn(raw, piece) ? raw[piece] : null, retouchable(piece === 'haut' ? out : design, piece)); return Object.keys(own).length ? [[piece, own]] : []; });
  return kept.length ? { ...design, retouches: Object.fromEntries(kept) } : design;
}

/** Les finitions que chaque pièce accepte. Celles que cache un haut, rentré ou sorti, sont gardées comme son ourlet : elles reviennent avec l'autre porté. */
function finished(design, raw) {
  if (!isObject(raw)) return design;
  const kept = PIECES.flatMap((piece) => { const own = trimmed(Object.hasOwn(raw, piece) ? raw[piece] : null, trimmable(design, piece, true)); return Object.keys(own).length ? [[piece, own]] : []; });
  return kept.length ? { ...design, garnitures: Object.fromEntries(kept) } : design;
}

/** Le tissu du visiteur : son nom, sa teinte et ses pièces. L'image voyage à part, comme celle d'un logo ; sans elle, la pièce garde sa teinte. */
function readCoupon(raw) {
  if (!isObject(raw) || typeof raw.teinte !== 'string' || !HEX.test(raw.teinte) || !Number.isFinite(raw.large) || !Array.isArray(raw.sur)) return null;
  return { ...(typeof raw.id === 'string' && BOLT.test(raw.id) && { id: raw.id }), teinte: raw.teinte.toLowerCase(), large: clamp(raw.large, WIDTH.least, WIDTH.most), sur: PIECES.filter((piece) => raw.sur.includes(piece)) };
}
/** La même création, sans l'image de son tissu : elle ne quitte pas l'appareil. */
export const withoutCloth = (creation) => { const { coupon } = creation.design; if (!coupon?.id) return creation; const { id: _, ...rest } = coupon; return { ...creation, design: { ...creation.design, coupon: rest } }; };

function readDesign(raw) {
  const { design: base } = INITIAL, zones = Array.isArray(raw.zones) ? raw.zones.slice(0, MOST_ZONES).filter((z) => typeof z === 'string' && (Object.hasOwn(ZONES, z) || FREE.test(z))) : [];
  const coupon = readCoupon(raw.coupon), design = { ...base, ...readAll(DESIGN, raw, base), type: raw.type, zones: [...new Set(zones)], ...(coupon && { coupon }) };
  const worn = finished(altered(tucks(design.type) ? design : { ...design, port: 'libre' }, raw.retouches), raw.garnitures);
  return actions.setLettering({ design: worn }, { nom: words(raw.nom, LONGEST_TEXT), numero: words(raw.numero, LONGEST_TEXT) }).design;
}

function readSpot(raw) {
  if (!isObject(raw) || !Array.isArray(raw.at) || raw.at.length !== 2 || ![...raw.at, raw.width, raw.angle].every(Number.isFinite)) return null;
  return { at: raw.at.map((v) => clamp(v, ...REACH)), width: clamp(raw.width, ...SPREAD), angle: wrapAngle(raw.angle), sheet: SHEETS.includes(raw.sheet) ? raw.sheet : HAUT.name };
}
function readPlacements(raw, zones) {
  if (!isObject(raw)) return {};
  return Object.fromEntries(zones.flatMap((id) => {
    const spot = Object.hasOwn(raw, id) ? readSpot(raw[id]) : null;
    if (!spot) return [];
    const others = SHEETS.flatMap((name) => { const kept = isObject(raw[id].others) && Object.hasOwn(raw[id].others, name) ? readSpot(raw[id].others[name]) : null; return kept ? [[name, kept]] : []; });
    return [[id, { ...spot, ...(others.length && { others: Object.fromEntries(others) }) }]];
  }));
}

/** L'image d'un logo importé voyage à part : jamais son adresse. */
function readLogo(raw) {
  if (!isObject(raw)) return { ...INITIAL.logo };
  if (raw.kind === 'fichier') return { kind: 'fichier' };
  if (raw.kind === 'demo' && among(EMBLEMS)(raw.id)) return { kind: 'demo', id: raw.id };
  const text = words(raw.text, LONGEST_TEXT);
  if (raw.kind === 'texte' && text && listed(FONTS)(raw.font) && typeof raw.color === 'string' && HEX.test(raw.color)) return { kind: 'texte', text, font: raw.font, color: raw.color };
  return { ...INITIAL.logo };
}

/** @param {object} state @returns {object} ce qui, dans l'état de l'atelier, fait la création */
export const creationOf = (state) => Object.fromEntries(KEPT.map((k) => [k, state[k]]));

/** Relit une création venue d'ailleurs. @param {unknown} raw @returns {object|null} `null` si la pièce elle-même n'est pas connue */
export function cleanCreation(raw) {
  if (!isObject(raw) || !isObject(raw.design) || !portable(raw.design.type)) return null;
  const design = readDesign(raw.design);
  return { design, placements: readPlacements(raw.placements, design.zones), logo: readLogo(raw.logo), ...readAll(ROOM, raw, INITIAL) };
}

// L'ordre des clés ne compte pas : il change selon le chemin suivi pour arriver à la même tenue.
const sorted = (v) => (Array.isArray(v) ? v.map(sorted) : isObject(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
export const sameCreation = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

/** « Robe garance », puis « Robe garance 2 » ; « Robe dans votre tissu » si elle y est coupée ; « Haut dessiné émeraude » s'il vient d'un dessin. @param {object} creation @param {string[]} taken noms déjà pris */
export function nameFor({ design }, taken) {
  const label = !isImported(design.type) ? MODELS[design.type].label : isWhole(design.type) ? 'Robe dessinée' : 'Haut dessiné', name = `${label} ${couponOf(design) ? 'dans votre tissu' : THREADS.find((t) => t.id === design.corps).label.toLowerCase()}`;
  let n = 1;
  while (taken.includes(n > 1 ? `${name} ${n}` : name)) n += 1;
  return n > 1 ? `${name} ${n}` : name;
}
export const cleanName = (name) => words(name, LONGEST_NAME).trim();
