// Les pièces du vestiaire : hauts, bas souples et vestes. Chacune a son fichier, chargé une seule fois, quand on la choisit.
import { fileOf, isDraped } from '../garment/souples.js';
import { bottomsOf, drapedType, enrollDraped, isLate, isVeste, MODELS, vesteOf, vesteType } from '../garment/models.js';
import { PIECES } from '../garment/retouches.js';
import { nameOfPiece } from '../state.js';

export const MISSING = 'Cette pièce n’a pas pu être chargée. Vérifiez la connexion, puis réessayez.';

/**
 * Un rayon : des pièces chargées à la demande. Un chargement raté se retente au choix suivant.
 * @param {{ files: Record<string, string>, load: (url: string) => Promise<object>, has: (kind: unknown) => boolean, file?: (kind: string) => string, make: (name: string, geo: object) => object }} options
 *   `has` : ce nom est-il de ce rayon ; `file` : fichier de la pièce ; `make` : la prépare une fois chargée
 */
function createShelf({ files, load, has, file = (kind) => kind, make }) {
  const asked = new Map(), ready = new Map();
  return {
    has,
    /** La pièce si elle est déjà là, `null` sinon. @param {string|null|undefined} kind */
    get: (kind) => (has(kind) ? ready.get(file(kind)) : null) ?? null,
    /** Toutes celles qui sont prêtes. */
    all: () => [...ready.values()],
    /** Charge une pièce. @returns {Promise<object|null>} `null` si elle n'est pas de ce rayon */
    open(kind) {
      if (!has(kind)) return Promise.resolve(null);
      const name = file(kind);
      if (!asked.has(name)) {
        asked.set(name, load(files[name]).then((geo) => {
          const piece = make(name, geo);
          ready.set(name, piece);
          return piece;
        }).catch((e) => { asked.delete(name); throw new Error(MISSING, { cause: e }); }));
      }
      return asked.get(name);
    },
  };
}

/**
 * @param {{ files: Record<string, string>, load: (url: string) => Promise<object>, dress: (type: string, geo: object) => object, geo: { garments: Record<string, object> }, garments: Record<string, object>, open: (type: string) => void }} studio
 *   `dress` : prépare une pièce portée avec une autre ; `open` : prépare un haut à son premier essayage
 */
export function createDressing({ files, load, dress, geo, garments, open }) {
  const shelf = (options) => createShelf({ files, load, ...options });
  return {
    tops: shelf({ has: isLate, make(type, part) { geo.garments[type] = part; if (!Object.hasOwn(garments, type)) open(type); return MODELS[type]; } }),
    drapes: shelf({ has: isDraped, file: fileOf, make(kind, part) { enrollDraped(kind, part); return dress(drapedType(kind), part); } }),
    vestes: shelf({ has: isVeste, make: (kind, part) => dress(vesteType(kind), part) }),
  };
}

/**
 * La veste à montrer : celle qu'on demande si elle est prête, sinon celle d'avant, tant qu'elle va avec la tenue.
 * @param {object} design @param {string|null} worn veste portée @param {(kind: string) => boolean} ready @returns {string|null}
 */
export function shownVeste(design, worn, ready) {
  const asked = vesteOf(design);
  return !asked || ready(asked) ? asked : (worn && vesteOf({ ...design, veste: worn })) ?? null;
}

/**
 * Tout ce qu'il faut pour montrer une tenue d'un coup, d'où que ça vienne : pièces de base (reserve.js), haut du vestiaire, tenue dessinée rangée dans le carnet. Le reste se pose par-dessus en arrivant.
 * @param {{ reserve: object, imported: { missing: (type: string) => boolean, bring: (type: string) => Promise<void> }, geo: { bottoms: Record<string, object>, shoes: Record<string, object> } } & ReturnType<typeof createDressing>} parts
 */
export function createArrivals({ reserve, tops, drapes, geo, imported }) {
  const late = ({ type }) => imported.missing(type) || (tops.has(type) && !tops.get(type));
  // En attendant une jupe, les jambes gardent le pantalon droit et ses derbies. S'ils ne sont pas là non plus, la tenue entière attend.
  const bare = (design) => { const kind = bottomsOf(design); return !(geo.bottoms.trousers && geo.shoes.derby) && drapes.has(kind) && !drapes.get(kind); };
  const of = (part) => (e) => { throw Object.assign(new Error(e.message, { cause: e }), { part }); };
  return {
    /** @param {object} design */
    lacks: (design) => late(design) || bare(design) || reserve.missing(design).length > 0,
    /** L'erreur porte le réglage qui demandait la pièce (`part`). @param {object} design */
    open: (design) => Promise.all([imported.bring(design.type).catch(of('type')), tops.open(design.type).catch(of('type')), bare(design) ? drapes.open(bottomsOf(design)).catch(of('bottom')) : null, reserve.open(design)]),
  };
}

/** Une pièce de cette tenue n'est-elle pas encore chargée ? @param {ReturnType<typeof createDressing>} dressing @param {object} design */
export const isFetching = ({ tops, drapes, vestes }, design) => [[tops, design.type], [drapes, bottomsOf(design)], [vestes, vesteOf(design)]].some(([shelf, kind]) => shelf.has(kind) && !shelf.get(kind));

/** Retient, pour chaque pièce quittée, la dernière tenue où on l'a vue : si celle qui la remplace n'arrive pas, elle revient avec son travail. @param {object} store */
export function createLeft(store) {
  let all = Object.fromEntries(PIECES.map((piece) => [piece, {}]));
  store.subscribe((state, before, action) => {
    if (action === 'refuse' || state.design === before.design) return; // la pièce refusée n'a jamais été portée
    for (const piece of PIECES) { const name = nameOfPiece(before.design, piece); if (name && name !== nameOfPiece(state.design, piece)) all = { ...all, [piece]: { ...all[piece], [name]: before.design } }; }
  });
  return { get all() { return all; } };
}

/**
 * La création telle qu'on peut la montrer : tant qu'une de ses pièces se charge, le mannequin garde ce qu'il porte.
 * @param {(design: object) => boolean} lacks manque-t-il une pièce à cette tenue ? @param {object} base création de départ, toujours prête
 * @param {(design: object) => boolean} [mine] est-ce la création du visiteur ? Celles du défilé et des exports ne font que passer
 */
export function createPatience(lacks, base, mine = () => true) {
  let last = base, own = base;
  const patient = (look) => {
    const { design } = look, theirs = mine(design);
    if (lacks(design)) return { ...look, design: theirs ? own : last };
    last = design; if (theirs) own = design;
    return look;
  };
  /** La dernière création du visiteur montrée entière. */
  return Object.defineProperty(patient, 'worn', { get: () => own });
}
