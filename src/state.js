// État de l'application : un objet immuable, remplacé à chaque changement.
import { PASSAGES } from './collection.js';
import { THREADS } from './config.js';
import { clamp } from './core/sdf.js';
import { fitWidth, isFull, placed, resolvePlacements, wrapAngle, ZONES } from './garment/design.js';
import { bottomsOf, drapedType, layoutOf, partsOf, retouchable, trimmable, tucks, vesteOf } from './garment/models.js';
import { trimmed } from './garment/garnitures.js';
import { WIDTH } from './garment/coupon.js';
import { PIECES, within } from './garment/retouches.js';

export const INITIAL = {
  step: 'accueil', design: PASSAGES[0].design, logo: PASSAGES[0].logo, placements: {}, animation: 'poser', set: 'travail', mannequin: 'blanc', silhouette: 'elancee', part: 'corps', tab: 'couleurs', outil: 'mesures', logoId: null, window: false, sound: true,
};
const PARTS = ['corps', 'second', 'manches', 'bas', 'surtout'], LAPEL = 'noir'; // couleur d'une veste qu'on vient de choisir
const withZones = (s, zones) => ({ ...s, design: { ...s.design, zones } });
const known = (id) => THREADS.some((t) => t.id === id);
/** Range les retouches d'une tenue : une pièce qui n'en a pas ne laisse pas de trace, pour que deux tenues pareilles le soient aussi dans le vestiaire. */
const altered = ({ retouches: _, ...design }, retouches) => { const kept = Object.entries(retouches).filter(([, own]) => own && Object.keys(own).length); return kept.length ? { ...design, retouches: Object.fromEntries(kept) } : design; };
/** Range les finitions de la même façon. */
const finished = ({ garnitures: _, ...design }, garnitures) => { const kept = Object.entries(garnitures).filter(([, own]) => own && Object.keys(own).length); return kept.length ? { ...design, garnitures: Object.fromEntries(kept) } : design; };
/** Le même bas ? Une combinaison sortie se montre en pantalon large : ce sont les mêmes jambes. */
const sameBottom = (a, b) => { const [one, two] = [bottomsOf(a), bottomsOf(b)]; return Boolean(one) && (one === two || (Boolean(two) && a.bottom === b.bottom && drapedType(one) === drapedType(two))); };
/** Une autre pièce arrive sans les finitions de la précédente. */
const undressed = (design, before) => {
  if (!design.garnitures) return design;
  const { haut, bas, veste } = design.garnitures;
  return finished(design, { haut: design.type === before.type ? haut : null, bas: sameBottom(design, before) ? bas : null, veste: design.veste === before.veste ? veste : null });
};
/** Une autre pièce arrive sans les retouches de la précédente ; une autre coupe reprend sa propre taille. */
const refit = (design, before) => {
  if (!design.retouches) return design;
  const { haut, bas, veste } = design.retouches, { taille, ...lengths } = haut ?? {};
  return altered(design, {
    haut: design.type !== before.type ? null : design.coupe !== before.coupe ? lengths : haut,
    bas: sameBottom(design, before) ? bas : null,
    veste: design.veste === before.veste ? veste : null,
  });
};
/** Nom de la pièce portée à cette place, vide s'il n'y en a pas. @param {object} design @param {string} piece haut, bas ou veste */
export const nameOfPiece = (design, piece) => ({ haut: design.type, bas: bottomsOf(design), veste: design.veste }[piece] ?? '');
const SAME = { haut: (a, b) => a.type === b.type, bas: sameBottom, veste: (a, b) => a.veste === b.veste };
/**
 * Une pièce de retour reprend les retouches et les finitions que son départ avait emportées.
 * @param {object} design tenue où elle revient @param {object} before la même, juste avant @param {(piece: string) => object|undefined} from tenue où la pièce portait son travail
 */
export const regained = (design, before, from) => {
  const back = PIECES.filter((piece) => !SAME[piece](design, before) && from(piece));
  if (!back.length) return design;
  const work = (field, fit) => ({ ...design[field], ...Object.fromEntries(back.map((piece) => [piece, fit({ ...design, [field]: from(piece)[field] }, from(piece))[field]?.[piece]])) });
  return finished(altered(design, work('retouches', refit)), work('garnitures', undressed));
};

// Choisir un fil pour une pièce la remet au fil : elle quitte le tissu du visiteur.
const COVERS = { corps: 'haut', bas: 'bas', surtout: 'veste' };
const uncovered = ({ coupon }, piece) => (coupon?.sur.includes(piece) ? { coupon: { ...coupon, sur: coupon.sur.filter((p) => p !== piece) } } : {});

export const actions = {
  setDesign: (s, patch) => {
    const next = { ...s.design, ...patch, ...(patch.bottom === 'combinaison' ? { port: 'rentre' } : {}), ...(patch.veste && !(patch.surtout ?? s.design.surtout) ? { surtout: LAPEL } : {}) }, worn = tucks(next.type) ? next : { ...next, port: 'libre' }, cut = 'retouches' in patch ? worn : refit(worn, s.design), design = 'garnitures' in patch ? cut : undressed(cut, s.design); // une robe ne se rentre pas
    return { ...s, design, ...(partsOf(next.type, next).includes(s.part) ? {} : { part: 'corps' }), ...(design.type !== 'maillot' && s.tab === 'flocage' ? { tab: 'logo' } : {}) };
  },
  /** Retouche une pièce : `patch` donne ses nouvelles mesures (voir retouches.js), `null` les efface toutes. @param {'haut'|'bas'|'veste'} piece */
  retouch: (s, piece, patch) => {
    if (!PIECES.includes(piece)) return s;
    const { retouches = {} } = s.design, own = patch && within({ ...retouches[piece], ...patch }, retouchable(s.design, piece));
    // Ce que le porté cache pour l'instant (l'ourlet d'un haut rentré) n'est pas oublié.
    const kept = patch && { ...retouches[piece], ...patch, ...own }, clean = kept && Object.fromEntries(Object.entries(kept).filter(([field, v]) => Number.isFinite(v) && (field in own || !(field in patch))));
    if (JSON.stringify(clean ?? {}) === JSON.stringify(retouches[piece] ?? {})) return s;
    return { ...s, design: altered(s.design, { ...retouches, [piece]: clean }) };
  },
  /** Finit une pièce : `patch` donne ses nouvelles finitions (voir garnitures.js), `null` dans un champ l'enlève, `null` seul les enlève toutes. @param {'haut'|'bas'|'veste'} piece */
  trim: (s, piece, patch) => {
    if (!PIECES.includes(piece)) return s;
    const { garnitures = {} } = s.design, asked = patch ?? {}, own = trimmed(asked, trimmable(s.design, piece)), before = patch ? garnitures[piece] ?? {} : {};
    // Ce que le porté cache pour l'instant (l'ourlet d'un haut rentré) n'est pas oublié.
    const next = { ...Object.fromEntries(Object.entries(before).filter(([field]) => !(field in asked))), ...own };
    if (JSON.stringify(next) === JSON.stringify(garnitures[piece] ?? {})) return s;
    return { ...s, design: finished(s.design, { ...garnitures, [piece]: next }) };
  },
  setColor: (s, part, id) => {
    if (!PARTS.includes(part) || !known(id)) return s;
    // Tant que les manches sont de la couleur du corps, elles le suivent.
    const follow = part === 'corps' && s.design.manches === s.design.corps ? { manches: id } : {};
    return { ...s, design: { ...s.design, ...follow, [part]: id, ...uncovered(s.design, COVERS[part]) } };
  },
  /** Votre tissu : `patch` change le coupon (`id`, `teinte`, `large`) ou les pièces qui y sont coupées (`sur`), `null` le range. */
  setCoupon: (s, patch) => {
    const { coupon, ...plain } = s.design;
    if (!patch) return coupon ? { ...s, design: plain } : s;
    const asked = { large: WIDTH.first, sur: [], ...coupon, ...patch }, next = { ...asked, large: clamp(asked.large, WIDTH.least, WIDTH.most) }, fresh = next.sur.includes('haut') && !coupon?.sur.includes('haut');
    // Le tissu porte déjà son motif, et les manches se coupent dedans avec le reste.
    return { ...s, design: { ...s.design, coupon: { ...next, sur: PIECES.filter((piece) => next.sur.includes(piece)) }, ...(fresh && { motif: 'uni', manches: s.design.corps }) } };
  },
  // Emplacement proposé : posé d'un clic (et sélectionné), retiré de même.
  toggleZone: (s, id) => {
    if (!ZONES[id]) return s;
    if (s.design.zones.includes(id)) return actions.removeLogo(s, id);
    return isFull(s.design, s.placements) ? s : { ...withZones(s, [...s.design.zones, id]), logoId: id };
  },
  // Logo libre, posé là où la personne a touché le tissu.
  addLogo: (s, at) => {
    if (isFull(s.design, s.placements)) return s;
    let n = 1;
    while (s.design.zones.includes(`libre-${n}`)) n += 1;
    const id = `libre-${n}`;
    return { ...withZones(s, [...s.design.zones, id]), placements: { ...s.placements, [id]: placed(undefined, { at }, s.design.type) }, logoId: id };
  },
  removeLogo: (s, id) => {
    const zones = s.design.zones.filter((z) => z !== id), { [id]: _, ...placements } = s.placements;
    // Le suivant doit se voir sur la tenue portée.
    return { ...withZones(s, zones), placements, logoId: s.logoId === id ? resolvePlacements({ ...s.design, zones }, placements).at(-1)?.id ?? null : s.logoId };
  },
  selectLogo: (s, id) => (id === s.logoId || (id && !s.design.zones.includes(id)) ? s : { ...s, logoId: id }),
  // `patch` : { at, width, angle }. La taille reste dans ce que la pièce de tissu permet.
  adjustLogo: (s, id, patch) => {
    const spot = resolvePlacements(s.design, s.placements).find((p) => p.id === id);
    if (!spot) return s;
    const { at, width, angle } = { ...spot, ...patch }, layout = layoutOf(s.design.type);
    return { ...s, placements: { ...s.placements, [id]: placed(s.placements[id], { at, width: fitWidth(at, width, layout), angle: wrapAngle(angle) }, s.design.type) } };
  },
  setLettering: (s, { nom, numero }) => ({
    ...s, design: {
      ...s.design,
      ...(nom === undefined ? {} : { nom: nom.toUpperCase().replace(/[^\p{L}\p{N} .'-]/gu, '').slice(0, 14) }),
      ...(numero === undefined ? {} : { numero: numero.replace(/\D/g, '').slice(0, 2) }),
    },
  }),
  applyExample: (s, id) => {
    const e = PASSAGES.find((x) => x.id === id);
    if (!e) return s;
    return actions.adopt(s, { design: { ...e.design }, logo: { ...e.logo }, placements: {} });
  },
  // Une création entière prend la place de l'autre : les réglages ouverts doivent exister pour la nouvelle pièce.
  adopt: (s, creation) => {
    const { type } = creation.design, tab = type !== 'maillot' && s.tab === 'flocage' ? 'logo' : s.tab, part = partsOf(type, creation.design).includes(s.part) ? s.part : 'corps';
    return { ...s, ...creation, logoId: null, tab, part };
  },
  // Une pièce choisie n'a pas pu être chargée : on garde celle qui est portée. `key` : type, bottom ou veste.
  // Une combinaison ou un haut qui ne se rentre pas avaient décidé du porté : absents, ils rendent celui d'avant (`port`). Le short, lui, ne se porte que sous un haut sorti.
  // `left` : la dernière tenue où l'on a vu chaque pièce quittée (studio/rayons.js).
  refuse: (s, key, asked, worn, port, left) => {
    if (s.design[key] !== asked) return s;
    const forced = key === 'bottom' ? asked === 'combinaison' : key === 'type' && !tucks(asked), back = key === 'bottom' && worn === 'shorts' ? 'libre' : forced ? port : null;
    const design = { ...s.design, [key]: worn ?? undefined, ...(back && { port: back }) };
    return { ...s, design: regained(design, s.design, (piece) => left?.[piece][nameOfPiece(design, piece)]) };
  },
  set: (s, patch) => ({ ...s, ...patch }),
  // La silhouette choisie n'a pas pu être chargée : on garde celle qui est portée. L'historique l'oublie.
  withdraw: (s, silhouette) => ({ ...s, silhouette }),
};

export function createStore(initial = INITIAL) {
  let state = initial;
  const listeners = new Set();
  const dispatch = (name, ...args) => {
    const next = actions[name](state, ...args);
    if (next === state) return state;
    const previous = state;
    state = next;
    listeners.forEach((fn) => fn(state, previous, name));
    return state;
  };
  return { get: () => state, dispatch, subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); } };
}
