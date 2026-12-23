// Du dessin au vêtement porté : taille la toile, la pose à plat, règle sa souplesse et prépare sa teinture.
import { smoothstep } from '../core/sdf.js';
import { finished, wornWeights } from '../forge/garment.js';
import { coupe, PIECE } from './coupe.js';
import { gabarit, skinOf } from './gabarit.js';
import { PATRONS } from './patron.js';
import { spotsOf } from './teinture.js';

const FIRM = 0.0015, SWING = { torse: 0.012, bas: 0.15, manche: 0.025 }; // liberté du tissu, en mètres : tenu aux épaules, libre à l'ourlet
const isSleeve = (piece) => piece === PIECE.sleeveL || piece === PIECE.sleeveR;

/** Liberté de chaque point : nulle aux épaules et au bord d'un bustier, croissante vers l'ourlet et les poignets. */
function slackOf({ position, simIndex, piece, pattern }, { taille, ourlet, manches, bustier }) {
  const slack = new Float32Array(position.length / 3).fill(1), fall = Math.max(0.2, taille - ourlet);
  simIndex.forEach((s, i) => {
    const y = position[3 * s + 1];
    const free = isSleeve(piece[i]) ? smoothstep(0, manches?.longueur ?? 0.5, pattern[2 * i + 1]) * SWING.manche
      : (bustier ? 0 : smoothstep(1.42, taille, y) * SWING.torse) + smoothstep(0, 1.1, (taille - y) / 0.66) * SWING.bas * Math.min(1, fall / 0.5);
    slack[s] = Math.min(slack[s], FIRM + free);
  });
  return slack;
}

/**
 * Corps sur lequel on coupe.
 * @param {{ position: Float32Array, normal: Float32Array }} figure @param {Float32Array} [below] bas porté sous un haut
 */
export function moule(figure, below) {
  return { ...gabarit(...[figure.position, below].filter(Boolean)), skin: skinOf(figure, ([x, y]) => y > 1.18 && y < 1.62 && Math.abs(x) < 0.45) };
}

/**
 * @param {object} fiche fiche de coupe @param {{ toiles: Record<string, object>, body: ReturnType<typeof moule>, behind?: object, choice?: object }} atelier `behind` : fiche du dessin de dos
 * @returns {{ geo: object, spots: object, patron: object, toile: string, tombe: string }} `geo` : pièce prête pour `createGarment`
 */
export function coudre(fiche, { toiles, body, behind = null, choice }) {
  const { toile, tombe, ...part } = coupe(fiche, toiles, body, choice), patron = PATRONS[toile], spots = spotsOf(part, fiche, behind);
  const geo = finished(part, { uv: patron.laid(part), slack: slackOf(part, fiche), weights: wornWeights(part) });
  return { geo, spots, patron, toile, tombe, faces: part.index.length };
}
