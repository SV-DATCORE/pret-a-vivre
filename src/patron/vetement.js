// D'une pièce portée à son patron : les pièces à couper, les bandes, les mesures finies, les fournitures et le montage.
import { isImported, layoutOf, MODELS, VESTES } from '../garment/models.js';
import { named } from '../garment/garnitures.js';
import { nameOf, SOUPLES } from '../garment/souples.js';
import { weaveOf } from '../garment/tailoring.js';
import { aPlat, basAPlat } from './aplat.js';
import { jupeDe, taillerBustier, taillerJupe, taillerPantalon } from './bas.js';
import { fournituresDe, monterBustier, monterHaut, monterJupe, monterPantalon, monterVeste, tissuDe } from './fiches.js';
import { tracerHaut } from './haut.js';
import { manches, taillerHaut } from './hauts.js';
import { tracerJupe } from './jupe.js';
import { auPli } from './ouvertures.js';
import { bande, bordDe, pieceA, RENTRE } from './piece.js';
import { boite } from './traits.js';
import { tracerVeste } from './veste.js';

const MAILLES = ['jersey', 'pique', 'mesh'], POUR_MAILLE = ['tee', 'polo', 'maillot', 'raglan'];
const VOLANT = { haut: 0.055, ampleur: 1.72, ourlet: 1, encolure: 0.82, poignets: 0.72 }; // mêmes nombres que tools/couture/passementerie.py et src/garment/garnitures.js
const NOEUDS = { encolure: { taille: 1, pan: 0.115 }, dos: { taille: 1.45, pan: 0.4 } };
const GLISSIERE = { taille: 0.18, corsage: 0.02 };

/** Perles et paillettes choisies, à acheter. @param {Record<string, string>} trims */
const brillants = (trims) => named(trims).filter((n) => /perles|paillettes/i.test(n));
/** Volants et nœuds, en bandes. @param {Record<string, string>} trims @param {{ ourlet?: number, encolure?: number, poignets?: number }} tours @param {boolean} [jambes] l'ourlet donné est celui d'une jambe : il en faut deux */
export function garnitures(trims, tours, jambes = false) {
  const rims = Object.entries({ ourlet: 'à l’ourlet', encolure: 'à l’encolure', poignets: 'aux poignets' }).filter(([at]) => trims[at] === 'volant' && tours[at]).map(([at, words]) => bande(`Volant ${words}`, tours[at] * VOLANT.ampleur + RENTRE, VOLANT.haut * VOLANT[at] + 0.02, { quantite: at === 'poignets' || (jambes && at === 'ourlet') ? 2 : 1, note: `froncé à ${Math.round(tours[at] * 100)} cm` }));
  const bow = NOEUDS[trims.noeud];
  return bow ? [...rims, bande('Coques du nœud', 0.272 * bow.taille + 0.02, 0.132 * bow.taille + 0.02, { note: 'plié en deux dans la longueur' }), bande('Pans du nœud', bow.pan + 0.02, 0.096 * bow.taille + 0.02, { quantite: 2, note: 'pliés en deux' }), bande('Passant du nœud', 0.09 * bow.taille, 0.06 * bow.taille + 0.02)] : rims;
}

const cent = (m) => Math.round(m * 1000) / 10;
/** Largeur d'une demi-pièce sous l'emmanchure. */
const poitrine = ({ devant, dos }) => 2 * [devant, dos].reduce((s, { bords }) => s + (bords.find((b) => b.role === 'cote')?.points.at(-1)[0] ?? 0), 0);
const tall = (bords) => { const [, y0, , y1] = boite(bords); return y1 - y0; };

function haut({ garment, design, silhouette, homme, trims }) {
  const { type } = design, cloth = weaveOf(design), maille = MAILLES.includes(cloth.weave), piece = aPlat({ source: garment, type, design, silhouette }), trace = tracerHaut(piece, { maille }), made = taillerHaut({ piece, trace, type, design, trims, maille, homme });
  const skirt = trace.devant.bords.some((b) => b.role === 'taille') ? 2 * (bordDe(trace.devant.bords, 'taille') + bordDe(trace.dos.bords, 'taille')) - 4 * [...trace.devant.pinces, ...trace.dos.pinces].reduce((s, d) => s + Math.abs(d.points[0][0] - d.points.at(-1)[0]), 0) / 2 : null, low = skirt ? tracerJupe(piece, skirt) : null;
  const hem = low ? low.bas : 2 * (bordDe(trace.devant.bords, 'ourlet') + bordDe(trace.dos.bords, 'ourlet')), wrist = trace.manche ? bordDe(trace.manche.bords, 'poignet') : 0, rims = garnitures(trims, { ourlet: hem, encolure: made.encolure, poignets: wrist });
  // Les poignets rapportés d'un chemisier sont déjà sur la feuille, en bandes droites.
  const cuffs = type === 'chemisier' ? poignetsDe(piece) : [], bandes = [...cuffs, ...made.bandes, ...rims], zip = made.ouverture?.startsWith('glissiere');
  return {
    pieces: [...made.pieces, ...(low ? jupeDe(low, { ourlet: 0.015 }) : [])], bandes, tissu: tissuDe(cloth, maille, POUR_MAILLE.includes(type)), motif: design.motif && design.motif !== 'uni',
    mesures: [['Tour de poitrine', cent(poitrine(trace))], ...(skirt ? [['Tour de taille', cent(skirt)]] : []), ['Tour du bas', cent(hem)], ['Longueur du dos', cent(tall(trace.dos.bords) + (low?.long ?? 0))], ...(trace.manche ? [['Longueur de manche', cent(tall(trace.manche.bords))]] : [])],
    fournitures: fournituresDe({ boutons: made.boutons + (cuffs.length ? 2 : 0), glissiere: zip ? (low ? 0.55 : tall(trace.dos.bords)) : null, entoile: made.pieces.some((p) => p.entoile) || bandes.some((b) => b.entoile) || made.ouverture === 'boutons', garnitures: brillants(trims) }),
    etapes: [...monterHaut({ made: { ...made, manche: Boolean(trace.manche), poignets: cuffs.length > 0 || made.bandes.some((b) => b.nom === 'Poignet') }, type, maille }), ...(low ? ['Assembler la jupe et la coudre à la taille du corsage.'] : [])],
    notes: isImported(type) ? ['Le dos d’un dessin est supposé : vérifiez-le sur une toile d’essai.'] : [],
  };
}
/** Les poignets froncés d'un chemisier, lus sur la feuille : une bande pour chaque. */
function poignetsDe({ panneaux, lu }) {
  const own = panneaux.filter((p) => p.haut - p.bas < 0.09), wide = own[0] ? own[0].points.map((i) => lu(i)[0]).reduce(([a, b], x) => [Math.min(a, x), Math.max(b, x)], [Infinity, -Infinity]) : null;
  return own.length ? [bande('Poignet', wide[1] - wide[0] + 0.02 + RENTRE, 2 * (own[0].haut - own[0].bas) + RENTRE, { quantite: 2, entoile: true, note: 'plié en deux dans la longueur' })] : [];
}

function corsage({ garment, design, silhouette, trims }) {
  const { type } = design, made = taillerBustier(aPlat({ source: garment, type, design, silhouette }), trims), cloth = weaveOf(design), jupe = made.taille !== null, long = jupe ? 0.4 : made.long + GLISSIERE.corsage;
  return {
    pieces: made.pieces, bandes: garnitures(trims, { ourlet: made.bas, encolure: made.buste }), tissu: `${tissuDe(cloth, false, false)}, et une doublure`, motif: design.motif && design.motif !== 'uni',
    mesures: [['Tour du haut', cent(made.buste)], ...(jupe ? [['Tour de taille', cent(made.taille)]] : []), ['Tour du bas', cent(made.bas)], ['Longueur', cent(made.long)]],
    fournitures: fournituresDe({ glissiere: long, baleines: made.baleines, entoile: true, garnitures: brillants(trims) }), etapes: monterBustier({ jupe, devant: trims.fermeture === 'devant' }), notes: ['Couper aussi le corsage dans la doublure.'],
  };
}

function bas({ garment, design, silhouette, trims, kind }) {
  const straight = kind === 'trousers' || kind === 'shorts', legs = straight || SOUPLES[kind].legs, piece = straight ? basAPlat({ part: garment, silhouette }) : aPlat({ source: garment, type: design.type, design, silhouette });
  const made = legs ? taillerPantalon(piece, { monte: straight, court: kind === 'shorts' }) : taillerJupe(piece, kind), cloth = weaveOf(straight ? { ...design, type: 'bas-large', tissu: design.toile } : design), belted = straight || kind === 'plissee';
  return {
    pieces: made.pieces, bandes: [...made.bandes, ...garnitures(trims, { ourlet: made.bas }, legs)], tissu: tissuDe(cloth, false, false), motif: false,
    mesures: [[kind === 'combinaison' ? 'Tour de taille' : 'Tour de ceinture (sur les hanches)', cent(made.taille)], [legs ? 'Bas de jambe' : 'Tour du bas', cent(made.bas)], ['Longueur', cent(made.long)]],
    fournitures: fournituresDe({ glissiere: GLISSIERE.taille, boutons: belted ? 1 : 0, taille: 15, entoile: belted, grosGrain: belted ? null : made.taille, garnitures: brillants(trims) }), etapes: legs ? monterPantalon({ monte: straight }) : monterJupe(kind),
    notes: kind === 'combinaison' ? ['Coudre la taille du pantalon à celle du haut, sous la ceinture.'] : legs ? ['Les poches ne sont pas tracées.'] : [],
  };
}

function veste({ garment, design, silhouette, trims, kind }) {
  const piece = aPlat({ source: garment, type: design.type, design, silhouette }), trace = tracerHaut(piece, { maille: false }), { devant, parementure, col, poche, bouton } = tracerVeste(kind, trace), regle = { ourlet: 0.04 }, small = { ourlet: 0.01 }, sheet = VESTES[kind];
  const waist = trace.taille, side = [{ role: 'emmanchure', at: 0.075 }], line = [{ genre: 'repere', points: poche, texte: 'poche' }, { genre: 'bouton', points: [bouton] }], fil = [[0.12, 0.95 * poche[0][1] - 0.1], [0.12, poche[0][1] + 0.25]];
  const pieces = [
    pieceA('Devant', devant, { regle, quantite: 2, miroir: true, crans: side, traits: line, pinces: trace.devant.pinces, fil, entoile: true }), pieceA('Dos', auPli(trace.dos.bords), { regle, pinces: trace.dos.pinces, crans: [{ role: 'emmanchure', at: 0.075, n: 2 }] }),
    ...manches(trace, { regle }), pieceA('Parementure', parementure, { regle: { ...regle }, quantite: 2, miroir: true, entoile: true, fil: null }), ...(col ? [pieceA('Col', auPli(col), { regle: small, quantite: 2, entoile: true })] : []),
  ];
  const hem = 2 * (bordDe(devant, 'ourlet') + bordDe(trace.dos.bords, 'ourlet')), wrist = bordDe(trace.manche.bords, 'poignet');
  return {
    pieces, bandes: [bande('Rabat de poche', sheet.pockets.width + 0.02, 0.055 + 0.02, { quantite: 4, entoile: true, note: 'deux dessus, deux dessous' }), ...garnitures(trims, { poignets: wrist })], tissu: `${tissuDe(weaveOf(design), false, false)}, et une doublure`, motif: false,
    mesures: [['Tour de poitrine', cent(poitrine(trace))], ['Tour du bas', cent(hem)], ['Longueur du dos', cent(tall(trace.dos.bords))], ['Longueur de manche', cent(tall(trace.manche.bords))]], taille: waist,
    fournitures: fournituresDe({ boutons: 1, taille: kind === 'manteau' ? 28 : 23, entoile: true, epaulettes: true, garnitures: brillants(trims) }), etapes: monterVeste(kind), notes: ['Doublure : couper le devant sans la parementure, le dos et les manches, avec 2 cm d’ourlet.'],
  };
}

/**
 * Le patron d'une pièce portée.
 * @param {{ role: 'haut'|'bas'|'veste', garment: object, design: object, kind?: string, trims?: Record<string, string> }} worn `garment` : la pièce telle qu'elle est cousue ; `design` : la pièce vue seule ; `kind` : identifiant du bas ou de la veste
 * @param {{ silhouette: object, homme?: boolean }} corps
 * @returns {{ role: string, nom: string, pieces: object[], bandes: object[], tissu: string, motif: boolean, mesures: [string, number][], fournitures: string[], etapes: string[], notes: string[] }}
 */
export function tailler({ role, garment, design, kind = null, trims = {} }, { silhouette, homme = false }) {
  const given = { garment, design, silhouette, homme, trims, kind }, moulded = role === 'haut' && ['robe', 'bustier'].includes(layoutOf(design.type).name);
  const nom = role === 'veste' ? VESTES[kind].label : role === 'bas' ? (kind === 'trousers' ? 'Pantalon' : kind === 'shorts' ? 'Short' : kind === 'combinaison' ? 'Pantalon de la combinaison' : nameOf(kind)) : MODELS[design.type].label;
  return { role, nom, ...(role === 'veste' ? veste(given) : role === 'bas' ? bas(given) : moulded ? corsage(given) : haut(given)) };
}
