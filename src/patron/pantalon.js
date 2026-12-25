// Trace un pantalon ou un short : un devant et un dos, chacun coupé deux fois en miroir, avec leur fourche et la pince du dos.
import { contoursOf, longueur } from './contours.js';
import { hauteurs } from './mesures.js';
import { boite, decale, pincee } from './traits.js';

/** Rôle des bords d'une jambe. @param {object[]} bords @param {{ jumeau: number, autre: (rang: number) => boolean, rang: number }} partners */
function nommes(bords, { jumeau, rang }) {
  const top = boite(bords)[3], n = bords.length, first = bords.map((b) => (b.avec === null ? (Math.max(...b.points.map((p) => p[1])) > top - 0.05 ? 'taille' : 'ourlet') : b.avec === rang ? 'pince' : b.avec === jumeau ? 'fourche' : 'jambe'));
  // Des deux longues coutures, l'entrejambe est celle qui touche la fourche.
  return bords.map((b, i) => ({ ...b, role: first[i] !== 'jambe' ? first[i] : first[(i + 1) % n] === 'fourche' || first.at(i - 1) === 'fourche' ? 'entrejambe' : 'cote' }));
}
/**
 * @param {ReturnType<import('./aplat.js').aPlat>} piece
 * @returns {{ devant: object, dos: object, taille: number, bas: number }} jambe gauche, milieu de la jambe en x = 0, taille en y = 0 ; `taille` : tour fini, pinces fermées
 */
export function tracerPantalon(piece) {
  const { part, layout, panneaux, lu, mesure } = piece, repere = ([x, y], p) => [x, y - p.haut], { large, haut } = mesure(panneaux, { repere }), low = Math.min(...panneaux.map((p) => p.bas - p.haut)), Y = hauteurs(haut, [low, 0], 0), flat = contoursOf(part, layout, lu);
  const leg = (ahead) => {
    const pair = panneaux.filter((p) => p.place[2] > middle === ahead), own = pair.reduce((a, b) => (a.place[0] > b.place[0] ? a : b)), other = pair.find((p) => p !== own);
    const named = nommes(flat[own.rang].bords, { jumeau: other.rang, rang: own.rang }).map((b) => ({ ...b, points: b.points.map(([x, y]) => [(x - own.axe) * large(y - own.haut), Y(y - own.haut)]) })), hem = boite(named.filter((b) => b.role === 'ourlet')), shift = -(hem[0] + hem[2]) / 2, made = pincee(named, 'pince');
    // Le droit-fil passe au milieu du bas de la jambe : c'est aussi la place du pli.
    return { bords: made.bords.map(({ role, points }) => ({ role, points: decale(points, shift, 0) })), pinces: made.pinces.map((d) => ({ ...d, points: decale(d.points, shift, 0) })) };
  };
  const middle = panneaux.reduce((s, p) => s + p.place[2], 0) / panneaux.length, devant = leg(true), dos = leg(false), edge = ({ bords, pinces }) => bords.filter((b) => b.role === 'taille').reduce((s, b) => s + longueur(b.points), 0) - pinces.reduce((s, { points }) => s + Math.hypot(points[0][0] - points.at(-1)[0], points[0][1] - points.at(-1)[1]), 0);
  return { devant, dos, taille: 2 * (edge(devant) + edge(dos)), bas: 2 * longueur(devant.bords.find((b) => b.role === 'ourlet').points) };
}
