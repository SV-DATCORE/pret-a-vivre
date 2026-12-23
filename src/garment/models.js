// Registre des vêtements. Col, boutons, manches et bas sont facultatifs : une robe n'en a pas toujours.
import { level } from '../body/proportions.js';
import { BUSTIER, HAUT, ROBE } from './atlas.js';
import { couponFor, mirroredOf } from './coupon.js';
import { finishesOf, trimmed } from './garnitures.js';
import { limitsOf, within } from './retouches.js';
import { drapedLayout, fileOf, isDraped, SOUPLES } from './souples.js';
import { isVeste, VESTE_TYPES, VESTES, vesteType } from './vestes.js';

export { isVeste, VESTES, vesteType };

// Longueurs dans le repère du patron. La manche est mesurée sur l'axe du bras.
// `collar` : col rabattu qui accepte un logo. `bottoms` : bas porté d'office, `null` si la tenue n'en demande pas (pantalon sinon).
// `top` : bord supérieur réel d'une tenue sans épaules, le corps se voit au-dessus.
// `late` : pièce rangée dans son propre fichier (src/assets/vestiaire), chargée quand on la choisit. `sheet` : descente de la manche sur la feuille, quand elle remonte jusqu'au col.
// `echancre` : encolure ronde qui peut descendre.
// `thigh` : rayon du bas de la cuisse à heurter. `layout` : feuille de patron, celle des hauts sinon.
export const MODELS = {
  robe: { label: 'Robe', detail: 'Bustier à coutures princesse, jupe en demi-cercle', hem: .522, top: 1.345, bottoms: null, layout: ROBE },
  chemise: { label: 'Chemise', detail: 'Col rabattu, manches longues', hem: .871, curve: .007, cuff: .506, sleeve: .48, collar: true, open: 1.395, buttons: 7 },
  tee: { label: 'T-shirt', detail: 'Col rond côtelé, ourlet droit', hem: .885, cuff: .204, sleeve: .15, echancre: true },
  polo: { label: 'Polo', detail: 'Col rabattu, manches bord-côte', hem: .892, cuff: .188, sleeve: .14, collar: true, open: 1.400, buttons: 2 },
  maillot: { label: 'Maillot', detail: 'Col rond, manches de sport', hem: .864, cuff: .206, sleeve: .15, bottoms: 'shorts', thigh: .114, echancre: true },
  tunique: { label: 'Tunique', detail: 'Col officier, manches trois-quarts', hem: .816, cuff: .362, sleeve: .33, buttons: 7 },
  chemisier: { label: 'Chemisier', detail: 'Col montant, manches ballon froncées au poignet', hem: .898, curve: .004, cuff: .555, sleeve: .50, buttons: 8, placket: 1.44, gathered: true, full: true, late: true },
  blouse: { label: 'Blouse', detail: 'Encolure gansée, manches évasées', hem: .931, cuff: .500, sleeve: .34, echancre: true, full: true, late: true },
  raglan: { label: 'Raglan', detail: 'Manches taillées jusqu’au col, trois-quarts', hem: .903, cuff: .393, sleeve: .345, sheet: .115, echancre: true, late: true },
  bustier: { label: 'Bustier', detail: 'Baleiné, coutures princesse, pointe sur le devant', hem: .99, upper: .22, top: 1.326, single: true, layout: BUSTIER, late: true },
};
export const PORTS = { libre: 'Sorti', rentre: 'Rentré' };
/** Inscrit une tenue importée : elle devient un modèle comme les autres. `teintes`, `feuille` et `zones` viennent de son dessin. */
export const enroll = (type, model) => { Object.defineProperty(MODELS, type, { configurable: true, enumerable: true, value: Object.freeze({ ...model, imported: true }) }); };
/** Une tenue importée dont on ne garde plus la pièce renvoie à une plus récente : « Annuler » trouve toujours quelque chose à porter. */
export const forward = (type, to) => { Object.defineProperty(MODELS, type, { configurable: true, enumerable: true, get: () => MODELS[to] }); };
// Les pièces portées avec un modèle, simulées comme lui : jupes, vestes. Elles n'apparaissent pas au choix des modèles.
const LAYERS = {};
/** Nom d'un bas souple parmi les pièces simulées. @param {string} kind identifiant de `SOUPLES` */
export const drapedType = (kind) => `bas-${fileOf(kind)}`;
export const isDrapedType = (type) => typeof type === 'string' && type.startsWith('bas-');
/** Inscrit un bas chargé, à la taille de sa feuille. @param {string} kind @param {{ sheet: Float32Array }} geo @returns {string} son nom parmi les pièces simulées */
export function enrollDraped(kind, geo) {
  const type = drapedType(kind);
  LAYERS[type] ??= Object.freeze({ ...SOUPLES[kind], bottoms: null, layer: true, shins: true, layout: drapedLayout(fileOf(kind), geo.sheet[0]), mirrored: mirroredOf(geo) });
  return type;
}
/** Un haut chargé à la demande. @param {unknown} type */
export const isLate = (type) => typeof type === 'string' && Object.hasOwn(MODELS, type) && Boolean(MODELS[type].late);
/** Fiche d'un modèle ou d'une pièce portée avec lui. */
export const modelOf = (type) => MODELS[type] ?? LAYERS[type] ?? VESTE_TYPES[type];
/** Le bas vu comme une pièce à part entière : sa couleur est celle du bas, sauf pour une combinaison, d'un seul tissu avec le haut. */
export const drapedDesign = (design) => (bottomsOf(design) === 'combinaison' ? drapedIn({ ...design, bas: design.corps, toile: design.tissu }) : drapedIn(design));
const drapedIn = (design) => ({ ...design, type: drapedType(bottomsOf(design)), corps: design.bas, manches: design.bas, motif: 'uni', galon: 'simple', tissu: design.toile, coupon: couponFor(design, bottomsOf(design) === 'combinaison' ? 'haut' : 'bas'), coupe: 'droite', port: 'libre', zones: [], retouche: retouchOf(design, 'bas'), garniture: trimsOf(design, 'bas') });
/** La veste vue comme une pièce à part entière, d'une seule couleur. */
export const vesteDesign = (design) => ({ ...design, type: vesteType(design.veste), corps: design.surtout, manches: design.surtout, motif: 'uni', tissu: design.drap, coupon: couponFor(design, 'veste'), coupe: 'droite', port: 'libre', zones: [], retouche: retouchOf(design, 'veste'), garniture: trimsOf(design, 'veste') });
/**
 * Veste portée avec la tenue, `null` s'il n'y en a pas. Une manche ballon ou évasée n'entre pas dedans, ni une robe ou une tenue importée ;
 * un manteau ne tient pas non plus par-dessus une jupe ample. @returns {string|null}
 */
export const vesteOf = (d) => {
  const kind = d.veste;
  if (!isVeste(kind) || !jackets(d.type)) return null;
  return VESTES[kind].long && SOUPLES[bottomsOf(d)]?.wide ? null : kind;
};
/** Peut-on mettre une veste sur ce haut ? */
export const jackets = (type) => !isWhole(type) && !isImported(type) && !MODELS[type].full;
export const isImported = (type) => Boolean(MODELS[type]?.imported);
/** Une tenue d'une seule pièce ne se rentre pas et ne se porte avec aucun bas. */
export const isWhole = (type) => modelOf(type)?.bottoms === null;
/** Une pièce moulée sur le corps, sans épaules ni manches. */
export const isMoulded = (type) => Boolean(modelOf(type)?.top) && !isImported(type);
/** Peut-on rentrer ce haut dans le bas ? Un haut importé est coupé pour tomber droit, un bustier se porte dessus. */
export const tucks = (type) => !isWhole(type) && !isImported(type) && !isMoulded(type);
/** Le haut existe-t-il en plusieurs coupes ? */
export const recuts = (type) => !isImported(type) && !modelOf(type).single;
/** Parties à colorer. Les manches d'une tenue importée sont déjà dans son dessin ; la veste compte si `design` en porte une. @returns {string[]} */
export const partsOf = (type, design = null) => {
  const second = isImported(type) && MODELS[type].teintes.length < 2 ? [] : ['second'];
  return ['corps', ...second, ...(tucks(type) ? ['manches'] : []), ...(isWhole(type) ? [] : ['bas']), ...(design && vesteOf({ ...design, type }) ? ['surtout'] : [])];
};
export const layoutOf = (type) => modelOf(type)?.layout ?? HAUT;
/** Bas porté avec la tenue : pantalon, short, ou un bas souple de `SOUPLES`. Rentré, le haut ne va pas dans un short ; une combinaison demande un haut rentré. @returns {string|null} */
export const bottomsOf = (d) => {
  const { bottoms = 'trousers' } = MODELS[d.type];
  if (!bottoms) return null;
  const chosen = d.bottom === 'combinaison' && d.port !== 'rentre' ? 'large' : d.bottom || bottoms;
  return d.port === 'rentre' && !isDraped(chosen) ? 'trousers' : chosen;
};
// Pièce de la tenue qu'une retouche concerne : son nom, sa fiche et la façon dont elle est portée.
const WORN = { haut: (d) => [d.type, MODELS[d.type], { tucked: d.port === 'rentre' }], bas: (d) => [bottomsOf(d), SOUPLES[bottomsOf(d)]], veste: (d) => [vesteOf(d), VESTES[vesteOf(d)]] };
/** Retouches que cette pièce accepte, telle qu'elle est portée. @param {object} design @param {'haut'|'bas'|'veste'} piece @returns {Record<string, [number, number]>} */
export const retouchable = (design, piece) => limitsOf(piece, ...WORN[piece](design));
/** Retouches d'une pièce, dans les bornes de celle qu'on porte. @returns {{ long?: number, manche?: number, taille?: number, col?: number, ample?: number }} */
export const retouchOf = (design, piece) => within(design.retouches?.[piece], retouchable(design, piece));
/** Finitions que cette pièce accepte, telle qu'elle est portée. @param {object} design @param {'haut'|'bas'|'veste'} piece @param {boolean} [hidden] avec celles que cache la façon de porter le haut @returns {Record<string, string[]>} */
export const trimmable = (design, piece, hidden = false) => { const [, sheet] = WORN[piece](design), tucked = design.port === 'rentre'; return finishesOf(piece, sheet, { tucked: piece === 'haut' ? tucked && !hidden : tucked || hidden }); };
/** Finitions d'une pièce, parmi celles qu'elle accepte. @returns {Record<string, string>} */
export const trimsOf = (design, piece) => trimmed(design.garnitures?.[piece], trimmable(design, piece));
/** Finitions de la pièce que décrit `design`. */
export const ownTrims = (design) => design.garniture ?? trimsOf(design, 'haut');
/** Retouches de la pièce que décrit `design` : le haut, ou celle que `drapedDesign` et `vesteDesign` en ont tirée. */
export const ownRetouch = (design) => design.retouche ?? retouchOf(design, 'haut');
export const WAIST = 1.033;
export const hemOf = (d) => {
  const { hem, curve = 0 } = MODELS[d.type], { long = 0 } = retouchOf(d, 'haut');
  // Le pantalon ne doit pas reculer derrière les pans rentrés, même dans
  // la zone de transition de 75 mm du matériau du bas.
  return d.port === 'rentre' ? [WAIST + .10, 0] : [level(hem) - long, level(hem + curve) - level(hem)];
};
export const buttonColor = (d) => d.type === 'polo' ? d.corps : '#caa66b';

const LONG = 0.3; // au-dessous, un ourlet peut rencontrer le soulier
/** Petits pas de calcul par image au-dessous desquels une pièce ne descend pas, même sur un appareil lent : avec moins, le soulier traverserait un ourlet long. @param {string} type */
export const coarsestOf = (type) => (isDrapedType(type) && modelOf(type).hem < LONG ? 3 : 2);
