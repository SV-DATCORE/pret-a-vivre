// Le déroulé de la table lumineuse : à chaque seconde, où en sont la table, le papier, le fil, les ciseaux et les pièces. Les gestes viennent de Blender (tools/outils/gestes.py).
import { clamp, smoothstep } from '../core/sdf.js';
import { REGION } from '../garment/atlas.js';

const RATE = 60; // images par seconde des gestes
/** Débuts et durées, en secondes. */
export const TEMPS = {
  monte: 0, penche: 0.7, lampe: 1.05, papier: 1.15, plombs: 2.35, trace: [2.85, 1.8], coupe: [4.25, 3.4], etoffe: [7.65, 0.8],
  envol: 8.35, eteint: 9.2, descend: 9.45, lace: [11.1, 0.7], serre: 11.8, fil: [12.7, 0.35], fin: 13.05,
};
/** Départ de chaque pièce après l'envol : les manches d'abord, le dos en dernier, il fait le tour du mannequin. */
export const DEPART = { [REGION.sleeveL]: 0, [REGION.sleeveR]: 0.14, [REGION.front]: 0.3, [REGION.skirt]: 0.45, [REGION.back]: 0.6 };
const OPEN = [0.85, 0.6], CLOSE = [1.3, 1.0]; // après son départ, une pièce se déroule, puis s'enroule
const GAP = 0.013, LIFT = 0.35; // jour entre les pièces avant que le fil serre, en mètres ; envol déjà pris quand la pièce décolle du verre
/** Ce que l'on dit au visiteur, et quand. */
export const MOTS = [
  { at: 0, id: 'pose', mot: 'Votre dessin se pose sur la table lumineuse.' }, { at: TEMPS.trace[0], id: 'trace', mot: 'Le fil trace les coutures.' }, { at: TEMPS.coupe[0], id: 'coupe', mot: 'Les ciseaux suivent le trait.' },
  { at: TEMPS.etoffe[0], id: 'etoffe', mot: 'Le papier devient étoffe.' }, { at: TEMPS.envol + 0.4, id: 'envol', mot: 'Les pièces s’envolent vers le mannequin.' }, { at: TEMPS.lace[0], id: 'couture', mot: 'Le fil les coud.' },
];
/** Sons, une fois chacun. */
export const SONS = [[0.1, 'table'], [TEMPS.lampe, 'lampe'], [TEMPS.papier + 0.7, 'papier'], ...[0, 1, 2, 3].map((k) => [TEMPS.plombs + 0.18 + k * 0.09, 'plomb']), [TEMPS.trace[0], 'trace'], [TEMPS.etoffe[0], 'etoffe'], [TEMPS.envol, 'envol'], [TEMPS.lace[0], 'couture'], [TEMPS.fil[0], 'fin']];

/** Valeur d'un geste, `t` secondes après son début. @param {number[]} track */
export function geste(track, t) {
  const s = clamp(t * RATE, 0, track.length - 1), i = Math.min(track.length - 2, Math.floor(s));
  return track[i] + (track[i + 1] - track[i]) * (s - i);
}
/** Le même, joué en boucle. */
export const boucle = (track, t) => geste(track, t % ((track.length - 1) / RATE));
const part = (t, [from, long]) => clamp((t - from) / long);
const eased = (t, span) => smoothstep(0, 1, part(t, span));

/**
 * L'état de la scène à un instant.
 * @param {Record<string, number[]>} gestes courbes de Blender @param {number} t secondes depuis le début @param {number[]} pieces pièces de la tenue (`REGION`)
 */
export function moment(gestes, t, pieces) {
  const down = eased(t, [TEMPS.descend, 1.1]), coupe = part(t, TEMPS.coupe), cutting = t - TEMPS.coupe[0], since = (from) => t - from;
  const flights = Object.fromEntries(pieces.map((p) => { const s = since(TEMPS.envol + DEPART[p]); return [p, { vole: geste(gestes.piece_vole, s), ouvre: eased(s, OPEN), ferme: eased(s, CLOSE) }]; }));
  const lit = geste(gestes.lampe, since(TEMPS.lampe)) * (1 - eased(t, [TEMPS.eteint, 0.9]));
  return {
    table: { monte: geste(gestes.table_monte, since(TEMPS.monte)) * (1 - down), penche: geste(gestes.table_penche, since(TEMPS.penche)) }, lampe: lit,
    salle: eased(t, [0.2, 1.4]) * (1 - eased(t, [TEMPS.eteint, 1.4])),
    papier: { la: t >= TEMPS.papier, haut: geste(gestes.feuille_haut, since(TEMPS.papier)), pente: geste(gestes.feuille_pente, since(TEMPS.papier)), courbe: geste(gestes.feuille_courbe, since(TEMPS.papier)) },
    plombs: [0, 1, 2, 3].map((k) => part(t, [TEMPS.plombs + k * 0.09, 0.24])),
    trace: eased(t, TEMPS.trace), coupe: coupe * coupe * (3 - 2 * coupe) * 0.35 + coupe * 0.65,
    ciseaux: { la: eased(t, [TEMPS.coupe[0] - 0.45, 0.42]) * (1 - eased(t, [TEMPS.coupe[0] + TEMPS.coupe[1], 0.4])), ouvre: boucle(gestes.ciseaux_ouvre, Math.max(0, cutting)), avance: boucle(gestes.ciseaux_avance, Math.max(0, cutting)) * (coupe > 0 && coupe < 1 ? 1 : 0), leve: boucle(gestes.ciseaux_leve, Math.max(0, cutting)), roule: boucle(gestes.ciseaux_roule, Math.max(0, cutting)) },
    etoffe: part(t, TEMPS.etoffe), pieces: flights, parti: Math.max(...pieces.map((p) => flights[p].vole)) > LIFT, porte: pieces.every((p) => flights[p].ferme >= 0.97),
    lace: part(t, TEMPS.lace), jour: GAP * (1 - geste(gestes.fil_serre, since(TEMPS.serre))) * eased(t, [TEMPS.envol, 1]), fil: 1 - part(t, TEMPS.fil),
    plan: t < 0.9 ? 'large' : t < TEMPS.envol + 0.25 ? 'table' : t < TEMPS.envol + 1.9 ? 'envol' : t < TEMPS.fil[0] ? 'couture' : 'tenue',
  };
}
