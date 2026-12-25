// Trace les cols et les pieds de col à la mesure de l'encolure. Demi-pièces, milieu du dos en x = 0, au pli.
import { longueur } from './contours.js';
import { troncon } from './traits.js';

export const PIED = 0.03, OFFICIER = 0.034, MONTANT = 0.044; // hauteurs finies
const CHUTE = 0.046, POINTE = 0.034; // hauteur du tombant au milieu du dos, puis ce que ses pointes ajoutent
const MONTEE = 0.016, PAS = 40; // ce que le bas d'un pied remonte vers le devant, pour serrer le cou

/** Ligne qui monte doucement, de la longueur demandée. @param {number} long @param {number} rise */
function montante(long, rise) {
  const draw = (x) => Array.from({ length: PAS + 1 }, (_, k) => [(x * k) / PAS, rise * (k / PAS) ** 2.2]);
  let low = 0, high = long;
  for (let k = 0; k < 40; k++) { const x = (low + high) / 2; if (longueur(draw(x)) < long) low = x; else high = x; }
  return draw(high);
}
const shifted = (path, h) => path.map((p, i) => { const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [p[0] - ((b[1] - a[1]) / l) * h, p[1] + ((b[0] - a[0]) / l) * h]; });

/** Demi-pied de col. @param {number} demi demi-encolure @param {number} croisure ce qui dépasse du milieu devant @param {number} haut @returns {object[]} du milieu en bas au milieu en haut */
export function piedDeCol(demi, croisure, haut) {
  const low = montante(demi + croisure, MONTEE), up = shifted(low, haut), round = Math.min(haut * 0.6, croisure || 0.001), [a, b] = [troncon(low, 0, longueur(low) - round), troncon(up, 0, longueur(up) - round)], corner = (from, tip, to) => Array.from({ length: 9 }, (_, k) => { const t = k / 8, u = 1 - t; return [0, 1].map((i) => u * u * from[i] + 2 * u * t * tip[i] + t * t * to[i]); });
  const side = [low.at(-1), up.at(-1)], mid = [0, 1].map((i) => (side[0][i] + side[1][i]) / 2);
  // Seul le coin du haut s'arrondit : celui du bas prolonge l'encolure.
  return [{ role: 'encolure', points: [...a, low.at(-1)] }, { role: 'bout', points: [low.at(-1), mid, ...corner(mid, up.at(-1), b.at(-1)).slice(1)] }, { role: 'couture', points: b.toReversed() }];
}
/** Demi-tombant d'un col de chemise, à coudre sur son pied. @param {number} demi */
export function tombantDeCol(demi) {
  const base = montante(demi, 0.012), low = base.map(([x, y]) => [x, 0.012 - y]), end = low.at(-1), tip = [end[0] + 0.022, end[1] + CHUTE + POINTE], back = [0, low[0][1] + CHUTE];
  const outer = Array.from({ length: 17 }, (_, k) => { const t = k / 16; return [tip[0] * (1 - t), back[1] + (tip[1] - back[1]) * (1 - t) ** 2.2]; });
  return [{ role: 'couture', points: low }, { role: 'bout', points: [end, tip] }, { role: 'bout', points: outer }];
}
/** Demi-col de tailleur : son bord extérieur est plus long que l'encolure, pour se rabattre. @param {number} long de l'entaille au milieu du dos @param {(s: number) => number} haut hauteur à cette distance du milieu du dos @param {number} tour angle dont le col tourne */
export function colTailleur(long, haut, tour) {
  const r = long / tour, at = (s, h) => [(r + h) * Math.sin(s / r), (r + h) * Math.cos(s / r) - r], run = Array.from({ length: PAS + 1 }, (_, k) => (long * k) / PAS);
  return [{ role: 'encolure', points: run.map((s) => at(s, 0)) }, { role: 'cran', points: [at(long, 0), at(long, haut(long))] }, { role: 'bout', points: run.toReversed().map((s) => at(s, haut(s))) }];
}
