// La réserve : le corps et les pièces de base, chacune dans son fichier, prises quand une tenue en a besoin.
import { shoesOf } from '../body/souliers.js';
import { parseGeometry } from '../core/geometry.js';
import { isDraped } from '../garment/souples.js';
import { bottomsOf, drapedType, vesteOf, vesteType } from '../garment/models.js';
import { weaveOf } from '../garment/tailoring.js';
import { MISSING } from './rayons.js';

const TWILL = 'weaves/serge'; // la matière des pantalons droits et des shorts
// Réglages qu'on peut reprendre quand une pièce n'arrive pas, du plus large au plus fin.
const PARTS = ['type', 'port', 'bottom', 'veste', 'tissu', 'toile', 'drap'];

/**
 * Pièces de base d'une tenue, avec le réglage qui les demande.
 * @param {object} design @returns {{ address: string, part: string }[]}
 */
export function needsOf(design) {
  const { type, port } = design, kind = bottomsOf(design), veste = vesteOf(design), whole = kind === 'combinaison';
  const cloth = (part, piece, tissu) => ({ address: `weaves/${weaveOf({ type: piece, tissu }).weave}`, part });
  return [
    { address: `garments/${type}`, part: 'type' }, cloth('type', type), { address: TWILL, part: 'type' }, cloth('tissu', type, design.tissu),
    { address: `shoes/${shoesOf(kind)}`, part: 'bottom' },
    ...(kind && !isDraped(kind) ? [{ address: `bottoms/${kind}`, part: 'bottom' }] : []),
    ...(port === 'rentre' ? [{ address: 'bottoms/trousers', part: 'port' }] : []), // la ceinture vient avec
    ...(isDraped(kind) ? [cloth('toile', drapedType(kind), design.toile), ...(whole ? [cloth('tissu', drapedType(kind), design.tissu)] : [])] : []), // avec une combinaison, la toile sert à la jupe d'avant tant qu'elle reste portée
    ...(veste ? [cloth('drap', vesteType(veste), design.drap)] : []),
  ];
}

/**
 * Le réglage à reprendre quand une pièce manque : celui qui la demande s'il vient de changer, sinon celui qui a changé.
 * @param {object} design tenue demandée @param {object} worn tenue portée @param {string} part réglage qui demande la pièce @returns {string|null}
 */
export const culprit = (design, worn, part) => [part, ...PARTS].find((key) => design[key] !== worn[key]) ?? null;

/**
 * @param {{ files: Record<string, { url: string, size: number }>, take: (file: object) => Promise<ArrayBuffer>, geo: object, weave: (name: string, tile: object) => void }} options
 *   `geo` : reçoit les pièces, comme si tout geometrie.bin s'y trouvait ; `weave` : range une armure
 */
export function createReserve({ files, take, geo, weave }) {
  const asked = new Map(), there = new Set();
  let onPiece = () => {};
  function store(address, tree) {
    const [shelf, name] = address.split('/');
    if (!name) geo[shelf] = tree;
    else if (shelf === 'weaves') weave(name, tree);
    else { const { belt, ...piece } = tree; if (belt) geo.belt = belt; geo[shelf][name] = piece; }
    there.add(address); onPiece(address);
  }
  const bring = (address) => {
    if (!asked.has(address)) asked.set(address, take(files[address]).then((buffer) => store(address, parseGeometry(buffer))).catch((e) => { asked.delete(address); throw new Error(MISSING, { cause: e }); }));
    return asked.get(address);
  };
  // Une matière sert parfois à deux pièces de la tenue : elle ne compte qu'une fois.
  const missing = (design) => needsOf(design).filter(({ address }, i, all) => files[address] && !there.has(address) && all.findIndex((n) => n.address === address) === i);
  return {
    /** Appelle `heard` à chaque pièce rangée, avec son adresse. @param {(address: string) => void} heard */
    listen(heard) { onPiece = heard; },
    /** Pièces de cette tenue qui ne sont pas encore là. @param {object} design */
    missing,
    /** Leurs fichiers, à commander d'avance. @param {object} design */
    filesFor: (design) => missing(design).map(({ address }) => files[address]),
    /** Prend ce qui manque à cette tenue. L'erreur porte le réglage qui demandait la pièce (`part`). @param {object} design @param {string[]} [parts] seulement ce que demandent ces réglages */
    open: (design, parts = PARTS) => Promise.all(missing(design).filter(({ part }) => parts.includes(part)).map(({ address, part }) => bring(address).catch((e) => { throw Object.assign(new Error(e.message, { cause: e }), { part }); }))),
    /** Prend des pièces par leur adresse. @param {string[]} addresses */
    fetch: (addresses) => Promise.all(addresses.map(bring)),
  };
}
