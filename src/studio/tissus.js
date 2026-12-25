// La tissuthèque de l'atelier : la tuile d'une étoffe et le tombé d'une pièce dans sa main sont lus au premier choix. En attendant, la pièce garde son tissu d'avant.
import { ETOFFES, isEtoffe, isFiled } from '../garment/etoffes.js';
import { addWeave, hasWeave } from '../garment/fabric.js';
import { isDraped } from '../garment/souples.js';
import { bottomsOf, drapedType, trimsOf, vesteOf } from '../garment/models.js';
import { PIECES } from '../garment/retouches.js';
import { sculpted } from '../garment/garnitures.js';
import { weaveOf } from '../garment/tailoring.js';
import { enrollTrims, hasTrims } from '../garment/passementerie.js';
import { dropName, enrollDrops, handOf } from '../garment/tombes.js';

const NO_TRIMS = 'Les garnitures n’ont pas pu être chargées. Vérifiez la connexion, puis changez une finition pour réessayer.', MISSING = 'Cette étoffe n’a pas pu être chargée. Vérifiez la connexion, puis réessayez.';
const plains = new WeakMap();
/** Le revers d'un tissu photographié est uni : la seconde version d'une création le quitte. @param {{ design: object }} look @returns {{ design: object }} la même tenue au fil */
export function lined(look) {
  const { design } = look; if (!design.coupon) return look;
  if (!plains.has(design)) { const { coupon: _, ...plain } = design; plains.set(design, plain); }
  return { ...look, design: plains.get(design) };
}

/** Pièces d'une tenue et réglage de leur matière. Une combinaison est d'un seul tissu avec le haut. */
export function clothed(design) {
  const bottom = bottomsOf(design), whole = bottom === 'combinaison';
  return [
    { slot: 'tissu', types: [design.type, ...(whole ? [drapedType(bottom)] : [])] },
    ...(isDraped(bottom) && !whole ? [{ slot: 'toile', types: [drapedType(bottom)] }] : []),
    ...(vesteOf(design) ? [{ slot: 'drap', types: [] }] : []),
  ];
}

/**
 * @param {{ tiles: Record<string, string>, drops: Record<string, string>, load: (url: string) => Promise<object>, refresh: () => void, onMissing: (e: Error, slot: string, id: string, worn: string) => void }} options
 *   `tiles`, `drops` : adresses des fichiers, par étoffe et par pièce ; `trims` : celle des garnitures ; `refresh` : habille de nouveau ; `onMissing` : une étoffe ne se charge pas
 */
export function createFabrics({ tiles, drops, trims, load, refresh, onMissing }) {
  const asked = new Map(), there = new Set(), refused = new Map(); let shown = {}, given = null;
  const fetchOnce = (url, keep, said = MISSING) => {
    if (!asked.has(url)) asked.set(url, load(url).then((tree) => { keep(tree); there.add(url); }).catch((e) => { asked.delete(url); throw new Error(said, { cause: e }); }));
    return asked.get(url);
  };
  /** Fichiers qu'il manque encore à cette pièce. */
  const missing = (id, types) => {
    if (!isEtoffe(id)) return [];
    const { weave } = ETOFFES[id], names = handOf({ tissu: id }) ? types.map(dropName).filter((name) => drops[name] && !there.has(drops[name])) : [];
    return [...(isFiled(id) && !hasWeave(weave) ? [[tiles[weave], (tile) => addWeave(weave, tile)]] : []), ...names.map((name) => [drops[name], (hands) => enrollDrops(name, hands)])];
  };
  /** Cette matière peut-elle se coudre sur ces pièces dès maintenant ? D'un vêtement à l'autre, un même nom n'a pas la même trame. */
  const worn = (id, types) => Boolean(id) && !missing(id, types).length && types.every((type) => hasWeave(weaveOf({ type, tissu: id }).weave));
  const fetchAll = (list) => Promise.all(list.map(([url, keep, said]) => fetchOnce(url, keep, said)));
  /** Les garnitures sont toutes dans un même fichier, lu à la première qu'on coud. */
  const sewn = (design) => (design.garnitures && !hasTrims() && PIECES.some((piece) => sculpted(trimsOf(design, piece))) ? [[trims, enrollTrims, NO_TRIMS]] : []);
  // En attendant, la tenue se montre sans elles ; un échec ne se retente que si on en choisit d'autres.
  function fetchTrims(design) {
    if (!sewn(design).length || asked.has(trims) || given === design.garnitures) return;
    given = design.garnitures; fetchAll(sewn(design)).then(refresh, onMissing);
  }
  return {
    /** Tout ce qu'il faut pour montrer cette tenue. @param {object} design @returns {Promise<unknown>} */
    open: (design) => fetchAll([...clothed(design).flatMap(({ slot, types }) => missing(design[slot], types)), ...sewn(design)]),
    /** Une étoffe de cette tenue se charge-t-elle encore ? Ce qui n'a pas pu l'être n'est plus attendu : la tenue se montre sans. */
    waits: (design) => (sewn(design).length > 0 && (asked.has(trims) || given !== design.garnitures)) || clothed(design).some(({ slot, types }) => refused.get(slot) !== design[slot] && missing(design[slot], types).length > 0),
    /** La tenue telle qu'on peut la montrer. @param {{ design: object }} look */
    of(look) {
      const { design } = look, held = {}; fetchTrims(design);
      for (const { slot, types } of clothed(design)) {
        const id = design[slot], list = missing(id, types);
        if (refused.has(slot) && refused.get(slot) !== id) refused.delete(slot);
        if (!list.length) { shown = { ...shown, [slot]: id }; continue; }
        const before = worn(shown[slot], types) ? shown[slot] : 'uni'; held[slot] = before;
        // Un échec ne se retente pas à chaque image : seulement si on la choisit de nouveau.
        if (refused.get(slot) === id || list.every(([url]) => asked.has(url))) continue;
        fetchAll(list).then(refresh, (e) => { refused.set(slot, id); onMissing(e, slot, id, before); });
      }
      return Object.keys(held).length ? { ...look, design: { ...design, ...held } } : look;
    },
  };
}
