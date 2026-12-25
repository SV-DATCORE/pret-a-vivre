// Ajoute à une pièce tracée ce qu'il faut pour la couper et la monter : marges, coins d'ourlet, crans. Longueurs en mètres.
import { longueur, pointA } from './contours.js';

const MARGES = { couture: 0.015, maille: 0.01, courbe: 0.01, glissiere: 0.02 };
const COURBES = ['encolure', 'emmanchure', 'tete-devant', 'tete-dos', 'parementure', 'bout', 'bord', 'cran'];
const SANS = ['pli', 'arete']; // un bord au pli n'a pas de marge
const OURLET_LARGE = 0.012, POINTE = 2.4, CRAN = 0.006, LOIN = 0.12, BOUCLE = 0.08; // au-delà, un ourlet se replie sur la pièce ; longueur la plus grande d'une pointe, en marges ; longueur d'un cran ; jusqu'où une ligne se prolonge ; plus longue boucle qu'on retire

/** Marge d'un bord. @param {{ role: string, marge?: number }} bord @param {{ maille?: boolean, ourlet: number, couture?: number }} regle */
export const margeDe = ({ role, marge }, { maille = false, ourlet, couture = maille ? MARGES.maille : MARGES.couture }) => marge ?? (SANS.includes(role) ? 0 : role === 'ourlet' || role === 'poignet' ? ourlet : COURBES.includes(role) ? MARGES.courbe : role === 'milieu' ? MARGES.glissiere : couture);

const unit = ([x, y]) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; }, less = (a, b) => [a[0] - b[0], a[1] - b[1]], dot = (a, b) => a[0] * b[0] + a[1] * b[1], along = (p, d, t) => [p[0] + d[0] * t, p[1] + d[1] * t];
const clean = (path) => path.filter((p, i) => !i || Math.hypot(...less(p, path[i - 1])) > 1e-5).filter((p, i, all) => i < all.length - 1 || Math.hypot(...less(p, all[0])) > 1e-5);
/** Croisement de deux droites données par un point et une direction. */
function meet(p, d, q, e) { const k = d[0] * e[1] - d[1] * e[0]; return Math.abs(k) < 1e-6 ? null : along(p, d, ((q[0] - p[0]) * e[1] - (q[1] - p[1]) * e[0]) / k); }

/** Ligne parallèle, à l'extérieur d'un tour qui va dans le sens inverse des aiguilles d'une montre. @param {number[][]} raw @param {number} gap */
export function parallele(raw, gap) {
  const path = raw.filter((p, i) => !i || Math.hypot(...less(p, raw[i - 1])) > 1e-5), ways = path.slice(1).map((p, i) => unit(less(p, path[i])));
  return path.map((p, i) => {
    const a = ways[Math.max(0, i - 1)], b = ways[Math.min(ways.length - 1, i)], n = unit([a[1] + b[1], -a[0] - b[0]]);
    return along(p, n, gap / Math.max(0.5, dot(n, [b[1], -b[0]])));
  });
}
/** Deux lignes qui se croisent près de leur coin s'arrêtent à leur croisement. @returns {[number[][], number[][]]|null} */
function rognees(a, b) {
  for (let i = a.length - 1; i > 0; i--) for (let j = 1; j < b.length; j++) {
    const [p, q, r, s] = [a[i - 1], a[i], b[j - 1], b[j]], d = less(q, p), e = less(s, r), k = d[0] * e[1] - d[1] * e[0];
    if (Math.abs(k) < 1e-12) continue;
    const t = ((r[0] - p[0]) * e[1] - (r[1] - p[1]) * e[0]) / k, u = ((r[0] - p[0]) * d[1] - (r[1] - p[1]) * d[0]) / k;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) { const x = along(p, d, t); return [[...a.slice(0, i), x], [x, ...b.slice(j)]]; }
  }
  return null;
}
/** Une marge dans un creux serré se croise elle-même : on coupe la boucle à son croisement. @param {number[][]} path tour fermé */
function sansBoucles(path) {
  for (let i = 1; i < path.length; i++) {
    for (let j = i + 2, run = 0; j < path.length && run < BOUCLE; j++) { run += Math.hypot(...less(path[j - 1], path[j - 2])); const cut = rognees([path[i - 1], path[i]], [path[j - 1], path[j]]); if (cut) return sansBoucles([...path.slice(0, i), cut[1][0], ...path.slice(j)]); }
  }
  return path;
}
/** Prolonge ou raccourcit une ligne jusqu'à une droite. @param {number[][]} line qui finit près de la droite @param {number[]} p @param {number[]} d */
function jusquA(line, p, d) {
  const cut = rognees(line, [along(p, d, -LOIN), along(p, d, LOIN)]);
  if (cut) return cut[0];
  const at = meet(line.at(-1), unit(less(line.at(-1), line.at(-2))), p, d);
  return at && Math.hypot(...less(at, line.at(-1))) < LOIN ? [...line, at] : null;
}
/**
 * Coin d'un ourlet : sous la ligne de pli, la coupe est le reflet de celle du dessus. Replié, l'ourlet a juste la largeur de la pièce.
 * @param {number[][]} side coupe du côté, qui finit à l'ourlet @param {number[][]} hem coupe de l'ourlet, qui part du coin @param {number[]} tip le coin cousu @param {number} deep
 * @returns {[number[][], number[][]]|null} les deux lignes, raccordées
 */
function reflet(side, hem, tip, deep) {
  const way = unit(less(hem[1], hem[0])), n = unit(less(hem[0], tip)), upper = jusquA(side, tip, way);
  if (!upper) return null;
  const foot = upper.at(-1), up = unit(less(upper.at(-2), foot)), back = along(up, n, -2 * dot(up, n)), rise = dot(back, n);
  if (rise < 0.35) return null;
  const cut = rognees([foot, along(foot, back, (1.8 * deep) / rise)], hem);
  return cut ? [[...upper, cut[1][0]], cut[1]] : [[...upper, along(foot, back, deep / rise)], hem];
}

/**
 * Ligne de coupe d'une pièce.
 * @param {{ role: string, points: number[][], marge?: number }[]} bords son tour fermé, dans le sens inverse des aiguilles d'une montre @param {{ maille?: boolean, ourlet: number }} regle
 * @returns {number[][]}
 */
export function coupeDe(bords, regle) {
  const gaps = bords.map((b) => margeDe(b, regle)), lines = bords.map((b, i) => parallele(b.points, gaps[i])), corners = bords.map(() => []), n = bords.length, hem = ({ role }) => role === 'ourlet' || role === 'poignet', flip = (path) => path.toReversed();
  bords.forEach((b, i) => {
    const j = (i + 1) % n, c = bords[j], tip = b.points.at(-1);
    // Au pli, la marge de l'autre bord s'arrête juste sur la pliure.
    if (b.role === 'pli') { const met = jusquA(flip(lines[j]), tip, unit(less(tip, b.points[0]))); if (met) { lines[j] = flip(met); lines[i] = [lines[i][0], met.at(-1)]; } return; }
    if (c.role === 'pli') { const met = jusquA(lines[i], tip, unit(less(c.points.at(-1), tip))); if (met) { lines[i] = met; lines[j] = [met.at(-1), lines[j].at(-1)]; } return; }
    if (hem(b) !== hem(c) && Math.max(gaps[i], gaps[j]) > OURLET_LARGE && ![...SANS, 'bord'].includes(hem(b) ? c.role : b.role)) {
      const made = hem(b) ? reflet(flip(lines[j]), flip(lines[i]), tip, gaps[i]) : reflet(lines[i], lines[j], tip, gaps[j]);
      if (made) { [lines[i], lines[j]] = hem(b) ? [flip(made[1]), flip(made[0])] : made; return; }
    }
    const cut = rognees(lines[i], lines[j]);
    if (cut) { [lines[i], lines[j]] = cut; return; }
    const one = lines[i], two = lines[j], d = unit(less(one.at(-1), one.at(-2))), e = unit(less(two[1], two[0])), at = meet(one.at(-1), d, two[0], e), far = Math.max(gaps[i], gaps[j]) * POINTE;
    // Deux bords dans le même prolongement, de marges différentes : la coupe passe de l'une à l'autre d'un trait.
    if (at && dot(d, e) < 0.9) corners[i] = Math.hypot(...less(at, tip)) <= far ? [at] : [along(one.at(-1), d, far / 3), along(two[0], e, -far / 3)];
  });
  return sansBoucles(clean(lines.flatMap((line, i) => [...line, ...corners[i]])));
}

/** Traits des crans d'une pièce, du bord de couture vers la coupe. @param {{ bords: object[], crans?: { role: string, at?: number, part?: number, n?: number, fin?: boolean }[] }} piece `at` : distance du début du bord, ou de sa fin ; `part` : sa place en part de la longueur @param {object} regle @returns {number[][][]} */
export function cransDe({ bords, crans = [] }, regle) {
  return crans.flatMap(({ role, part = null, at = 0, n = 1, fin = false }) => bords.filter((b) => b.role === role).flatMap((b) => {
    const long = longueur(b.points), gap = margeDe(b, regle);
    return Array.from({ length: n }, (_, k) => {
      const s = Math.min(long, Math.max(0, (part !== null ? long * part : fin ? long - at : at) + 0.01 * k)), p = pointA(b.points, s), q = pointA(b.points, Math.min(long, s + 0.004)), o = pointA(b.points, Math.max(0, s - 0.004)), d = unit(less(q, o)), out = [d[1], -d[0]];
      return [along(p, out, Math.max(0, gap - CRAN)), along(p, out, gap)];
    });
  }));
}
