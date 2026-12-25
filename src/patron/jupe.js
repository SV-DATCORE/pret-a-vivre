// La jupe d'une robe, coupée d'un seul cercle : on la rend en quartiers si elle s'évase tout droit, en panneaux si le dessin lui donne une autre ligne.
import { DRESS, REGION } from '../garment/atlas.js';
import { clamp, smoothstep } from '../core/sdf.js';
import { contoursOf } from './contours.js';
import { courbe, hauteurs } from './mesures.js';

const PAS = 0.01, ARC = Math.PI / 90; // finesse d'une ligne et d'un arc
const DROITE = 0.055, OUVERTE = 0.5; // écart à une ligne droite au-delà duquel un cercle ne suffit plus, en part du tour ; ouverture la plus étroite qu'on trace en cercle, en radians
const LARGE = 0.5, PANNEAUX = [5, 7, 9, 11]; // largeur d'ourlet d'un panneau ; un nombre impair laisse une couture au milieu du dos
const RACCORD = 0.12; // sous la taille, longueur où la jupe rejoint le tour du corsage

const tipOf = ({ layout }) => (layout.name === 'robe' ? DRESS.skirt.at : [1.35, 1.34]);

/** Tour de la jupe à chaque distance de la taille. @param {ReturnType<import('./aplat.js').aPlat>} piece @param {number} taille tour du corsage, en mètres @returns {{ tour: (d: number) => number, long: number }} */
function toursDe(piece, taille) {
  const { part, layout, panneaux, lu, mesure, dessin } = piece, skirt = panneaux.find((p) => p.id === REGION.skirt), [cx, cy] = tipOf(piece), polar = ([x, y]) => [Math.atan2(x - cx, cy - y), Math.hypot(x - cx, y - cy)];
  const all = skirt.points.map((i) => polar(lu(i))), turn = all.reduce(([a, b], [t]) => [Math.min(a, t), Math.max(b, t)], [Infinity, -Infinity]), inner = all.reduce((least, [, r]) => Math.min(least, r), Infinity);
  const rim = contoursOf(part, layout, lu)[skirt.rang].bords.filter((b) => b.avec === null).flatMap((b) => b.points.map((p) => polar(p)[1])), outer = rim.reduce((s, r) => s + r, 0) / rim.length;
  // Un pas de travers vaut ici un radian : la mesure donne la longueur d'arc d'un dessin, ou ce que la coupe ajoute à celle de la feuille.
  const { large, haut } = mesure([skirt], { repere: (p) => { const [t, r] = polar(p); return [t, -r]; } }), Y = hauteurs(haut, [-outer, -inner], -inner), long = Y(-inner) - Y(-outer), rows = [];
  for (let r = inner; r <= outer + 1e-6; r += PAS) rows.push({ h: Y(-inner) - Y(-r), v: (turn[1] - turn[0]) * large(-r) * (dessin ? 1 : r) });
  const read = courbe(rows), gap = taille - read(0);
  return { long, tour: (d) => read(d) + gap * (1 - smoothstep(0, RACCORD, d)) };
}

/** Un quart de jupe en cercle, pli ou couture du milieu en x = 0. @param {number} taille @param {number} ouverture @param {number} long */
export function quartier(taille, ouverture, long) {
  const r = taille / ouverture, angle = ouverture / 4, n = Math.max(6, Math.ceil(angle / ARC)), arc = (radius) => Array.from({ length: n + 1 }, (_, k) => [Math.sin((angle * k) / n) * radius, -Math.cos((angle * k) / n) * radius]);
  const top = arc(r), low = arc(r + long);
  return [{ role: 'ourlet', points: low }, { role: 'cote', points: [low.at(-1), top.at(-1)] }, { role: 'taille', points: top.toReversed() }, { role: 'milieu', points: [top[0], low[0]] }];
}
/** Un panneau d'une jupe en `n` panneaux : ses côtés suivent la ligne, et mesurent la même longueur que son milieu. @param {(d: number) => number} tour @param {number} long @param {number} n */
export function panneau(tour, long, n) {
  // `tour` compte le long de l'arc ; la largeur du panneau est la corde de cet arc, qui penche comme ses côtés.
  const wide = (d) => { const [p, q] = [Math.max(0, d - PAS), Math.min(long, d + PAS)], lean = Math.atan((tour(q) - tour(p)) / (q - p) / 2 / n) || 1e-9; return { x: ((tour(d) / n / 2) * Math.sin(lean)) / lean, dip: Math.max(0, (tour(d) / n / 4) * lean) }; };
  const steps = Math.ceil(long / PAS), side = [[wide(0).x, 0]];
  for (let k = 1; k <= steps; k++) { const { x } = wide((long * k) / steps), [px, py] = side.at(-1), step = long / steps; side.push([x, py - Math.sqrt(Math.max(1e-6, step ** 2 - (x - px) ** 2))]); }
  const bow = ([x0, y0], dip) => Array.from({ length: 17 }, (_, k) => { const t = k / 8 - 1; return [x0 * t, y0 - dip * (1 - t * t)]; });
  return [{ role: 'ourlet', points: bow(side.at(-1), wide(long).dip) }, { role: 'couture', couture: 1, points: side.toReversed() }, { role: 'taille', points: bow(side[0], wide(0).dip).toReversed() }, { role: 'couture', couture: 1, points: side.map(([x, y]) => [-x, y]) }];
}

/**
 * @param {ReturnType<import('./aplat.js').aPlat>} piece @param {number} taille tour cousu au corsage
 * @returns {{ genre: 'cercle'|'panneaux', ouverture?: number, pieces: object[], long: number, bas: number }}
 */
export function tracerJupe(piece, taille) {
  const { tour, long } = toursDe(piece, taille), bas = tour(long), open = (bas - taille) / long, bends = Array.from({ length: 12 }, (_, k) => (long * (k + 1)) / 12).map((d) => Math.abs(tour(d) - taille - open * d) / tour(d));
  if (open > OUVERTE && Math.max(...bends) < DROITE) {
    const bords = quartier(taille, open, long);
    return { genre: 'cercle', ouverture: open, long, bas, pieces: [{ nom: 'Jupe devant', quantite: 1, pli: true, bords }, { nom: 'Jupe dos', quantite: 2, miroir: true, bords }] };
  }
  const n = PANNEAUX.find((k) => bas / k <= LARGE) ?? PANNEAUX.at(-1);
  return { genre: 'panneaux', ouverture: open, long, bas, pieces: [{ nom: 'Panneau de jupe', quantite: n, bords: panneau(tour, long, n) }] };
}
