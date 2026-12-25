// Taille ce qui part de la taille : pantalons, jupes en panneaux, en bandes ou en cercle, et le corsage baleiné qui porte une jupe.
import { lerp } from '../core/sdf.js';
import { longueur } from './contours.js';
import { quartier, tracerJupe } from './jupe.js';
import { auPli, pinceSous, tranche } from './ouvertures.js';
import { estCorsage, tracerBandes, tracerPanneaux } from './panneaux.js';
import { tracerPantalon } from './pantalon.js';
import { bande, bordDe, cranA, pieceA, RENTRE } from './piece.js';
import { boite, moitie } from './traits.js';

const CEINTURE = 0.035, CROISE = 0.03, GENOU = 0.42; // hauteur finie d'une ceinture montée, ce qu'elle croise, et place du genou sous l'entrejambe, en part de l'intérieur de la jambe
const OURLETS = { crayon: 0.03, traine: 0.02 }, ROULE = 0.015; // un ourlet évasé se roulotte

/** Jambe droite, avec une ceinture montée si le bas en a une. @param {object} piece mise à plat @param {{ monte: boolean, court?: boolean }} style */
export function taillerPantalon(piece, { monte, court = false }) {
  const trace = tracerPantalon(piece), regle = { ourlet: court ? 0.03 : 0.04 }, low = -CEINTURE;
  const leg = (nom, { bords, pinces }) => {
    const cut = monte ? tranche(bords, low, false, 'taille') : bords, inseam = bordDe(bords, 'entrejambe'), knee = boite(bords)[1] + inseam * (1 - GENOU);
    return pieceA(nom, cut, { regle, quantite: 2, miroir: true, pinces: monte ? pinces.map((d) => pinceSous(d, low)) : pinces, fil: [[0, boite(cut)[1] + 0.06], [0, boite(cut)[3] - 0.1]], crans: court ? [] : [...cranA(cut, 'cote', knee), ...cranA(cut, 'entrejambe', knee)] });
  };
  return {
    pieces: [leg('Devant de jambe', trace.devant), leg('Dos de jambe', trace.dos)], taille: trace.taille, bas: trace.bas, long: -boite(trace.devant.bords)[1],
    bandes: monte ? [bande('Ceinture', trace.taille + CROISE + RENTRE, 2 * CEINTURE + RENTRE, { entoile: true, note: 'pliée en deux dans la longueur' })] : [],
  };
}

const panneaux = (made, regle, more = {}) => made.pieces.map((p) => pieceA(p.nom, p.bords, { regle, quantite: p.quantite, miroir: p.miroir, crans: [{ role: 'couture', part: 0.5 }], notes: p.bords.some((b) => b.couture) ? ['assembler les coutures de même numéro'] : [], ...more }));
/** Moitié droite d'un quart de cercle ou d'un arc : devant au pli, dos en deux. */
const arcs = (nom, bords, regle, { devant = false } = {}) => {
  const open = [...bords.slice(0, -1), { ...bords.at(-1), role: 'pli' }], seam = bords.map((b) => (b.role === 'milieu' ? { ...b } : b)), crans = [{ role: 'cote', part: 0.5 }];
  const whole = { regle, crans, fil: [0.8, 0.2].map((t) => [0.03, lerp(...bords.at(-1).points.map((p) => p[1]), t)]) }, half = { ...whole, quantite: 2, miroir: true };
  return devant ? [pieceA(`${nom} devant`, seam, half), pieceA(`${nom} dos`, open, whole)] : [pieceA(`${nom} devant`, open, whole), pieceA(`${nom} dos`, seam, half)];
};

/** @param {object} piece mise à plat @param {string} kind identifiant du bas @returns {{ pieces: object[], bandes: object[], taille: number, bas: number, long: number }} */
export function taillerJupe(piece, kind) {
  if (kind === 'plissee' || kind === 'etages') {
    const [first, ...tiers] = tracerBandes(piece);
    if (kind === 'plissee') return { pieces: [], taille: first.haut, bas: tiers[0].large, long: first.long + tiers[0].long, bandes: [bande('Ceinture', first.haut + CROISE + RENTRE, 2 * first.long + RENTRE, { entoile: true, note: 'pliée en deux dans la longueur' }), bande('Jupe à plisser', tiers[0].large + RENTRE, tiers[0].long + 0.015 + 0.03, { note: `36 plis, un tous les ${((tiers[0].large / 36) * 100).toFixed(1).replace('.', ',')} cm` })] };
    const open = (first.large - first.haut) / first.long;
    return {
      pieces: arcs('Empiècement', quartier(first.haut, open, first.long).map((b) => (b.role === 'ourlet' ? { ...b, role: 'assemblage' } : b)), { ourlet: 0.015 }), taille: first.haut, bas: tiers.at(-1).large, long: first.long + tiers.reduce((s, t) => s + t.long, 0),
      bandes: tiers.map((t, i) => bande(`Volant ${i + 1}`, t.large + RENTRE, t.long + 0.015 + (i === tiers.length - 1 ? 0.03 : 0.015), { note: `froncé à ${Math.round((i ? tiers[i - 1].large : first.large) * 100)} cm` })),
    };
  }
  const made = tracerPanneaux(piece, { profond: true }), hem = made.pieces.reduce((s, p) => s + p.quantite * bordDe(p.bords, 'ourlet'), 0), tall = Math.max(...made.pieces.map((p) => boite(p.bords)[3] - boite(p.bords)[1]));
  return { pieces: panneaux(made, { ourlet: OURLETS[kind] ?? ROULE }), bandes: [], taille: made.tour, bas: hem, long: tall, ordre: made };
}

/** Coupe en deux le panneau du milieu devant, pour une fermeture devant. */
const enDeux = (p) => { const [x0, , x1] = boite(p.bords), half = moitie(p.bords, (x0 + x1) / 2); return { ...p, quantite: 2, miroir: true, bords: [...half, { role: 'milieu', points: [half.at(-1).points.at(-1), half[0].points[0]] }] }; };
/** Le corsage baleiné d'une robe et sa jupe, ou un bustier seul. @param {object} piece @param {{ fermeture?: string }} trims */
export function taillerBustier(piece, { fermeture = 'dos' }) {
  const front = fermeture === 'devant', made = tracerPanneaux(piece, { panneaux: piece.panneaux.filter(estCorsage), nom: 'Corsage' }), sewn = made.pieces.some((p) => p.bords.some((b) => b.cousu)), waist = made.pieces.reduce((s, p) => s + p.quantite * bordDe(p.bords, 'ourlet'), 0);
  const named = { ...made, pieces: made.pieces.map((p) => (front && p.nom.endsWith('milieu devant') ? enDeux(p) : p)) }, body = panneaux(named, { ourlet: 0.015 }, { notes: ['tissu et doublure', 'assembler les coutures de même numéro'] }), tall = Math.max(...made.pieces.map((p) => boite(p.bords)[3] - boite(p.bords)[1]));
  const bones = made.pieces.reduce((s, p) => s + p.quantite, 0);
  if (!sewn) return { pieces: body, bandes: [], buste: made.tour, taille: null, bas: waist, long: tall, baleines: bones };
  const skirt = tracerJupe(piece, waist), regle = { ourlet: ROULE };
  return { pieces: [...body, ...jupeDe(skirt, regle, front)], bandes: [], buste: made.tour, taille: waist, bas: skirt.bas, long: tall + skirt.long, baleines: bones };
}
/** Les pièces d'une jupe en cercle ou en panneaux, cousue à un corsage. */
export const jupeDe = (skirt, regle, devant = false) => (skirt.genre === 'cercle' ? arcs('Jupe', skirt.pieces[0].bords, regle, { devant }) : skirt.pieces.map((p) => pieceA(p.nom, p.bords, { regle, quantite: p.quantite, crans: [{ role: 'couture', part: 0.5 }] })));
/** Une bande froncée ou plate ? */
export { auPli, longueur };
