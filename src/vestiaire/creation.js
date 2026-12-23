// Une création, telle qu'on la garde ou qu'on l'envoie. Tout ce qui revient d'ailleurs (mémoire du navigateur, lien reçu) est relu ici, champ par champ.
import { SILHOUETTES } from '../body/silhouettes.js';
import { EMBLEMS } from '../collection.js';
import { FINISHES, FONTS, MANNEQUINS, SETS, THREADS } from '../config.js';
import { HAUT, ROBE } from '../garment/atlas.js';
import { wrapAngle, ZONES } from '../garment/design.js';
import { PATTERNS } from '../garment/fabric.js';
import { isDraped } from '../garment/souples.js';
import { isVeste, MODELS, PORTS, tucks } from '../garment/models.js';
import { FITS, TRIMS, WEAVES } from '../garment/tailoring.js';
import { clamp } from '../core/sdf.js';
import { actions, INITIAL } from '../state.js';
import { KEPT } from '../vue/historique.js';

const SHEETS = [HAUT.name, ROBE.name], FREE = /^libre-[1-9]\d{0,2}$/, HEX = /^#[0-9a-f]{6}$/i;
const LONGEST_TEXT = 40, MOST_ZONES = 24, REACH = [-1, 3], WIDTH = [0.005, 0.5];
export const LONGEST_NAME = 40;

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
// `in` accepterait « constructor » : seules les clés écrites dans nos listes comptent.
const among = (list) => (v) => typeof v === 'string' && Object.hasOwn(list, v);
const listed = (list) => (v) => list.some((x) => x.id === v);
const thread = listed(THREADS);
const BOTTOMS = ['trousers', 'shorts'];
const DESIGN = {
  port: among(PORTS), coupe: among(FITS), tissu: among(WEAVES.chemise), galon: among(TRIMS), motif: among(PATTERNS), finition: among(FINISHES),
  bottom: (v) => BOTTOMS.includes(v) || isDraped(v), toile: among(WEAVES.jupe), veste: isVeste, drap: among(WEAVES.veste), surtout: thread,
  poche: (v) => typeof v === 'boolean', corps: thread, second: thread, manches: thread, bas: thread,
};
const ROOM = { mannequin: listed(MANNEQUINS), silhouette: listed(SILHOUETTES), set: among(SETS) };
/** Les réglages reconnus, et ceux de départ à la place des autres. */
const readAll = (rules, raw, base) => Object.fromEntries(Object.entries(rules).map(([key, fine]) => [key, fine(raw[key]) ? raw[key] : base[key]]).filter(([, v]) => v !== undefined));
const words = (v, most) => (typeof v === 'string' ? v.replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, most) : '');

/** Une pièce que l'atelier sait recoudre seul. Une tenue importée (`imported`) dépend d'un fichier que rien ne garde encore. */
export const portable = (type) => among(MODELS)(type) && !MODELS[type].imported;

function readDesign(raw) {
  const { design: base } = INITIAL, zones = Array.isArray(raw.zones) ? raw.zones.slice(0, MOST_ZONES).filter((z) => typeof z === 'string' && (Object.hasOwn(ZONES, z) || FREE.test(z))) : [];
  const design = { ...base, ...readAll(DESIGN, raw, base), type: raw.type, zones: [...new Set(zones)] };
  const worn = tucks(design.type) ? design : { ...design, port: 'libre' };
  return actions.setLettering({ design: worn }, { nom: words(raw.nom, LONGEST_TEXT), numero: words(raw.numero, LONGEST_TEXT) }).design;
}

function readSpot(raw) {
  if (!isObject(raw) || !Array.isArray(raw.at) || raw.at.length !== 2 || ![...raw.at, raw.width, raw.angle].every(Number.isFinite)) return null;
  return { at: raw.at.map((v) => clamp(v, ...REACH)), width: clamp(raw.width, ...WIDTH), angle: wrapAngle(raw.angle), sheet: SHEETS.includes(raw.sheet) ? raw.sheet : HAUT.name };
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

/** « Robe garance », puis « Robe garance 2 ». @param {object} creation @param {string[]} taken noms déjà pris */
export function nameFor({ design }, taken) {
  const name = `${MODELS[design.type].label} ${THREADS.find((t) => t.id === design.corps).label.toLowerCase()}`;
  let n = 1;
  while (taken.includes(n > 1 ? `${name} ${n}` : name)) n += 1;
  return n > 1 ? `${name} ${n}` : name;
}
export const cleanName = (name) => words(name, LONGEST_NAME).trim();
