// Du dessin au vêtement porté : taille la toile, la pose à plat, règle sa souplesse et prépare sa teinture.
import { clamp, smoothstep } from '../core/sdf.js';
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

const LINING = 0.08; // le revers d'un ourlet, posé à plat, passe juste à l'intérieur du tissu
const EASE = 0.1; // sur cette longueur, une manche s'ajuste pour finir sur le trait de l'emmanchure, en mètres
/** À l'emmanchure, la manche et le buste posés à plat partagent le même trait. */
function joined({ position, simIndex, piece }, laid) {
  const trunk = new Map(), out = Float32Array.from(laid), at = (i) => position.subarray(3 * simIndex[i], 3 * simIndex[i] + 3);
  piece.forEach((p, i) => { if (!isSleeve(p)) trunk.set(simIndex[i], i); });
  const pull = piece.reduce((list, p, i) => { const j = isSleeve(p) ? trunk.get(simIndex[i]) : undefined; return j === undefined ? list : [...list, { p, at: at(i), by: [laid[2 * j] - laid[2 * i], laid[2 * j + 1] - laid[2 * i + 1]] }]; }, []);
  piece.forEach((p, i) => {
    if (!isSleeve(p)) return;
    let sum = 0, dx = 0, dy = 0, near = Infinity;
    for (const q of pull) { if (q.p !== p) continue; const a = at(i), d = Math.hypot(a[0] - q.at[0], a[1] - q.at[1], a[2] - q.at[2]), w = 1 / (d * d + 1e-8); near = Math.min(near, d); sum += w; dx += w * q.by[0]; dy += w * q.by[1]; }
    const share = sum ? 1 - smoothstep(0, EASE, near) : 0;
    if (share) { out[2 * i] += (share * dx) / sum; out[2 * i + 1] += (share * dy) / sum; }
  });
  return out;
}
/**
 * La tenue posée à plat sur le dessin. Le revers d'un ourlet se range sous le point du tissu qu'il double.
 * @returns {{ at: Float32Array, dessous: Uint8Array, relief: Float32Array }} place de chaque point de la feuille, en pixels du dessin ; `dessous` : 1 pour le dos, caché par le devant ; `relief` : de 0, tout au dos, à 1, tout devant : vus de face, les plis se cachent comme sur la tenue portée
 */
function aPlat({ position, simIndex, uv }, { laid, turned }) {
  const count = turned.length, key = (i) => `${simIndex[i]} ${uv[2 * i]} ${uv[2 * i + 1]}`, first = new Map(Array.from(turned, (_, i) => [key(i), i])), like = Array.from(simIndex, (_, i) => (i < count ? i : first.get(key(i)) ?? 0));
  const depth = Array.from(simIndex, (s) => position[3 * s + 2]), [low, high] = depth.reduce(([a, b], z) => [Math.min(a, z), Math.max(b, z)], [Infinity, -Infinity]), dessous = Uint8Array.from(like, (i) => (turned[i] > 0 ? 1 : 0));
  return { at: Float32Array.from(like.flatMap((i) => [laid[2 * i], laid[2 * i + 1]])), dessous, relief: Float32Array.from(depth, (z, i) => clamp((z - low) / Math.max(1e-6, high - low) + (i < count ? 0 : dessous[i] ? LINING : -LINING))) };
}

/**
 * @param {object} fiche fiche de coupe @param {{ toiles: Record<string, object>, body: ReturnType<typeof moule>, behind?: object, choice?: object }} atelier `behind` : fiche du dessin de dos
 * @returns {{ geo: object, spots: object, plat: object, patron: object, toile: string, tombe: string }} `geo` : pièce prête pour `createGarment` ; `plat` : la même, posée sur le dessin
 */
export function coudre(fiche, { toiles, body, behind = null, choice }) {
  const { toile, tombe, ...part } = coupe(fiche, toiles, body, choice), patron = PATRONS[toile], spots = spotsOf(part, fiche, behind);
  const geo = finished(part, { uv: patron.laid(part), slack: slackOf(part, fiche), weights: wornWeights(part) });
  return { geo, spots, plat: aPlat(geo, { ...spots, laid: joined(part, spots.laid) }), patron, toile, tombe, faces: part.index.length };
}
