// Taille les hauts : du devant, du dos et de la manche tracés aux pièces prêtes à couper, avec col, poignets, patte et poche.
import { isImported, MODELS } from '../garment/models.js';
import { MONTANT, OFFICIER, PIED, piedDeCol, tombantDeCol } from './cols.js';
import { auPli, boutonne, boutonsDe, CROISURE, filDe, tranche } from './ouvertures.js';
import { bande, bordDe, cranA, pieceA, RENTRE } from './piece.js';
import { boite, decale, miroir, ouvertureDe, pincee } from './traits.js';

const HAUT = 0.08; // la feuille des hauts commence à cette hauteur du patron
const COLS = { tee: 'cote', maillot: 'cote', raglan: 'cote', polo: 'polo', chemise: 'rabattu', tunique: 'officier', chemisier: 'montant', blouse: 'gansé' };
const CRAN = 0.075, FENTE = 0.12, PATTE = 0.13, POIGNET = 0.06; // crans d'emmanchure depuis le dessous de bras ; fente du dos ; fente d'un polo ; hauteur d'un poignet de chemise
const COTE = 0.017, TENDU = 0.85; // hauteur finie d'un bord-côte ; ce qu'on le coupe plus court que l'encolure
const LARGE_ASSEZ = 0.58; // tour d'encolure où la tête passe sans ouverture
const POCHE = { x: 0.031, y: 1.381, large: 0.112, haut: 0.128, pointe: 0.021 }, EMPIECEMENT = 1.338; // la poche et l'empiècement peints sur la chemise (src/garment/fabric.js)

/** Demi-tour d'encolure cousu : devant, dos, et le haut des manches raglan. */
function encolureDe({ devant, dos, manche }) {
  const own = bordDe(devant.bords, 'encolure') + bordDe(dos.bords, 'encolure');
  if (!manche || !manche.bords.some((b) => b.role === 'encolure')) return own;
  const { bords, pinces } = pincee(manche.bords, 'pince-epaule');
  return own + bordDe(bords, 'encolure') - pinces.reduce((s, d) => s + ouvertureDe(d), 0);
}
const cote = (bords, taille) => [...cranA(bords, 'cote', taille)];
const buste = (half, { taille }, dos) => ({ pinces: half.pinces, crans: [...cote(half.bords, taille), { role: 'emmanchure', at: CRAN, n: dos ? 2 : 1 }] });

/** La manche, avec le poignet qu'on lui retire s'il est rapporté. */
export function manches(trace, { regle, nom = 'Manche', poignet = 0, notes = [] }) {
  if (!trace.manche) return [];
  const { bords, pinces } = pincee(trace.manche.bords, 'pince-epaule'), low = boite(bords)[1], cut = poignet ? tranche(bords, low + poignet, true, 'poignet') : bords, own = poignet ? { ...regle, ourlet: 0.015 } : regle;
  return [pieceA(nom, cut, { regle: own, quantite: 2, miroir: true, pinces, notes, crans: [{ role: 'tete-dos', at: CRAN, n: 2 }, { role: 'tete-devant', at: CRAN, fin: true }, ...(pinces.length ? [] : [{ role: 'tete-dos', at: 0, fin: true }])], fil: null })];
}

/** Devant boutonné : deux devants, dont un peut couvrir l'autre au-delà du milieu. */
function devants(trace, piece, regle, { extra, homme }) {
  const { devant, pose } = trace, front = piece.panneaux.find((p) => p.id === 0), at = boutonsDe(piece).map(([x, y]) => pose([x - front.axe, y])), off = Math.abs(at.reduce((s, p) => s + p[0], 0) / at.length), aside = off > 0.01 ? off : 0;
  const make = (nom, bord, x, { retourne = false, traits = [], ...options }) => {
    const flip = (path) => (retourne ? miroir(path) : path), all = boutonne(devant.bords, bord), [, y0, , y1] = boite(all), shared = buste(devant, trace, false), inside = ({ points }) => points.every((p) => p[0] > bord);
    const pinces = [...shared.pinces, ...(bord < -CROISURE ? shared.pinces.map((d) => ({ ...d, points: miroir(d.points) })) : [])].filter(inside), over = (list) => list.map((t) => ({ ...t, points: flip(t.points) }));
    const bords = retourne ? over(all).toReversed() : all, crans = retourne ? shared.crans.map((c) => ({ ...c, fin: true })) : shared.crans;
    const lines = [{ genre: 'pliure', points: [[bord, y0], [bord, y1]], texte: 'pliure de la patte' }, ...(bord < 0 ? [{ genre: 'milieu', points: [[0, y0], [0, y1]], texte: 'milieu devant' }] : []), ...at.map(([, y]) => ({ genre: 'bouton', points: [[x, y]] })), ...traits];
    return pieceA(nom, bords, { regle, crans, pinces: over(pinces), ...options, traits: over(lines) });
  };
  if (!aside) return { pieces: [make('Devant', -CROISURE, 0, { quantite: 2, miroir: true, traits: extra, notes: [homme ? 'boutonnières à gauche, boutons à droite' : 'boutonnières à droite, boutons à gauche'] })], boutons: at.length };
  return { boutons: at.length, decale: aside, pieces: [make('Devant du dessus', -aside - CROISURE, -aside, { notes: ['boutonnières'] }), make('Devant du dessous', aside - CROISURE, aside, { retourne: true, notes: ['boutons'] })] };
}

/** Pièces d'un col, selon le modèle. @param {string} kind @param {number} demi demi-encolure @param {{ croisure: number, decale?: number }} fit */
function col(kind, demi, { croisure, decale: aside = 0 }) {
  const regle = { ourlet: 0.01, couture: 0.01 }, fold = (nom, bords, quantite, more = {}) => pieceA(nom, auPli(bords), { regle, quantite, entoile: true, fil: filDe(bords, 0.02), ...more });
  if (kind === 'rabattu') return [fold('Pied de col', piedDeCol(demi, croisure, PIED), 2, { notes: ['le bas se coud à l’encolure'] }), fold('Tombant de col', tombantDeCol(demi), 2)];
  if (kind === 'montant') return [fold('Col montant', piedDeCol(demi, croisure, MONTANT), 2)];
  if (!aside) return [fold('Col officier', piedDeCol(demi, croisure, OFFICIER), 2)];
  // Le col s'ouvre là où le devant se boutonne, donc d'un côté.
  const [long, short] = [piedDeCol(demi + aside, croisure, OFFICIER), piedDeCol(demi - aside, croisure, OFFICIER)], flip = short.toReversed().map((b) => ({ ...b, points: miroir(b.points) }));
  return [pieceA('Col officier', [...flip, ...long], { regle, quantite: 2, miroir: true, entoile: true, crans: [], traits: [{ genre: 'milieu', points: [[0, 0], [0, OFFICIER]], texte: 'milieu dos' }], notes: ['le côté long va sur le devant du dessus'] })];
}

function pocheDe({ pose }) {
  const [x, y] = pose([POCHE.x, POCHE.y - HAUT]), { large, haut, pointe } = POCHE, bords = [{ role: 'couture', points: [[0, 0], [large / 2, -pointe], [large, 0], [large, haut]] }, { role: 'ourlet', points: [[large, haut], [0, haut]] }, { role: 'couture', points: [[0, haut], [0, 0]] }];
  return { piece: pieceA('Poche', bords, { regle: { ourlet: 0.03 } }), trait: { genre: 'repere', texte: 'poche, devant gauche', points: decale([[0, 0], [0, -haut], [large / 2, -haut - pointe], [large, -haut], [large, 0], [0, 0]], x, y) } };
}

/**
 * Taille un haut à épaules de la maison, ou celui d'une tenue dessinée.
 * @param {{ piece: object, trace: ReturnType<import('./haut.js').tracerHaut>, type: string, design: object, trims: Record<string, string>, maille: boolean, homme?: boolean }} haut
 * @returns {{ pieces: object[], bandes: object[], boutons: number, encolure: number, ouverture: 'boutons'|'patte'|'glissiere-devant'|'glissiere-dos'|'fente'|null, col: string|null }}
 */
export function taillerHaut({ piece, trace, type, design, trims, maille, homme = false }) {
  const { devant, dos } = trace, regle = { maille, ourlet: maille ? 0.02 : 0.015 }, kind = COLS[type] ?? null, demi = encolureDe(trace), buttoned = Boolean(MODELS[type]?.buttons) && kind !== 'polo' && trims.fermeture !== 'devant';
  // Une robe dessinée, ou un haut sans épaules, ne s'enfile pas : il lui faut une glissière.
  const zipped = trims.fermeture ?? (isImported(type) && (trace.devant.bords.some((b) => b.role === 'taille') || !trace.devant.bords.some((b) => b.role === 'epaule')) ? 'dos' : null), pocket = type === 'chemise' && design.poche ? pocheDe(trace) : null, body = trace.devant.bords.some((b) => b.role === 'taille');
  const slit = !buttoned && kind !== 'polo' && !zipped && !maille && 2 * demi < LARGE_ASSEZ, top = (half) => half.bords.at(-1).points.at(-1)[1];
  const middle = (half, on) => (on ? [...half.bords, { role: 'milieu', points: auPli(half.bords).at(-1).points }] : auPli(half.bords)), low = body ? { ...regle, ourlet: 0.015 } : regle;
  const cut = (half, long, texte) => ({ genre: 'fente', texte, points: [[0, top(half)], [0, top(half) - long]] });
  const front = buttoned ? devants(trace, piece, low, { extra: pocket ? [pocket.trait] : [], homme }) : { boutons: kind === 'polo' && zipped !== 'devant' ? MODELS[type].buttons : 0, pieces: [pieceA('Devant', middle(devant, zipped === 'devant'), { regle: low, ...buste(devant, trace, false), ...(zipped === 'devant' && { quantite: 2, miroir: true }), traits: [...(kind === 'polo' && zipped !== 'devant' ? [cut(devant, PATTE, 'fendre pour la patte')] : []), ...(pocket ? [pocket.trait] : [])] })] };
  const yoke = type === 'chemise' ? trace.pose([0, EMPIECEMENT - HAUT])[1] : null, whole = middle(dos, zipped === 'dos'), back = { ...buste(dos, trace, true), ...(zipped === 'dos' && { quantite: 2, miroir: true }), traits: slit ? [cut(dos, FENTE, 'fendre, bride et bouton')] : [] };
  const backs = yoke ? [pieceA('Dos', tranche(whole, yoke, false), { regle: low, ...back }), pieceA('Empiècement dos', tranche(whole, yoke, true), { regle: low, quantite: 2, notes: ['un dessus, une doublure'] })] : [pieceA('Dos', whole, { regle: low, ...back })];
  const shirt = type === 'chemise' ? POIGNET : 0, wrist = trace.manche ? bordDe(trace.manche.bords, 'poignet') : 0, gathered = Boolean(MODELS[type]?.gathered);
  const sleeves = manches(trace, { regle: gathered ? { ...regle, ourlet: 0.015 } : regle, poignet: shirt, notes: gathered ? ['froncer le bas sur le poignet'] : shirt ? ['fendre le bas sur 10 cm, côté dos'] : [] });
  const cuffs = shirt ? [bande('Poignet', wrist + 0.02 + RENTRE, 2 * POIGNET + RENTRE, { quantite: 2, entoile: true, note: 'plié en deux dans la longueur' })] : [];
  const ribs = kind === 'cote' && !slit ? [bande('Bord-côte d’encolure', 2 * demi * TENDU + 0.02, 2 * COTE + 0.02, { tissu: 'bord-côte', note: 'plié en deux, étiré en cousant' })] : kind === 'polo' ? [bande('Col', 2 * demi * 0.97 + 0.02, 0.09, { tissu: 'bord-côte', note: 'ou un col tricoté tout fait' }), ...(zipped === 'devant' ? [] : [bande('Patte de boutonnage', PATTE + 0.03, 0.08, { quantite: 2, entoile: true })])] : kind === 'gansé' || slit || (!kind && !body) || (!kind && zipped) ? [bande('Biais d’encolure', 2 * demi + 0.06, 0.04, { note: 'coupé en biais' })] : [];
  const collar = ['rabattu', 'montant', 'officier'].includes(kind) ? col(kind, demi, { croisure: buttoned ? CROISURE : 0, decale: front.decale }) : [];
  const sleeveless = trace.manche ? [] : [bande('Biais d’emmanchure', bordDe(devant.bords, 'emmanchure') + bordDe(dos.bords, 'emmanchure') + 0.04, 0.04, { quantite: 2, note: 'coupé en biais' })];
  return {
    pieces: [...front.pieces, ...backs, ...sleeves, ...collar, ...(pocket ? [pocket.piece] : [])], bandes: [...cuffs, ...ribs, ...(devant.bords.some((b) => b.role === 'emmanchure') ? sleeveless : [])],
    boutons: front.boutons + (buttoned && ['rabattu', 'montant'].includes(kind) ? 1 : 0) + (shirt ? 2 : 0) + (slit ? 1 : 0), encolure: 2 * demi, ouverture: buttoned ? 'boutons' : zipped ? `glissiere-${zipped}` : kind === 'polo' ? 'patte' : slit ? 'fente' : null, col: slit ? 'gansé' : kind,
  };
}
