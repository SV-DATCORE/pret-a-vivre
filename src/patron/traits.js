// Gestes de tracé, à plat : retourner, plier au milieu, partager une ligne. Les tours des pièces vont dans le sens inverse des aiguilles d'une montre, endroit du tissu vers soi.
import { longueur, pointA } from './contours.js';

const PRES = 3e-4; // un point à moins de ça du milieu y est posé
/** @param {number[][]} path @param {number} [axe] */
export const miroir = (path, axe = 0) => path.map(([x, y]) => [2 * axe - x, y]).reverse();
/** Là où un tour est plein, le long d'une droite : `axis` 1 à cette hauteur, 0 à cette abscisse. @param {number[][]} path tour fermé @param {number} at @param {0|1} axis @returns {number[][]} intervalles */
export function traverses(path, at, axis) {
  const cuts = path.flatMap((p, i) => { const q = path[(i + 1) % path.length]; return (p[axis] > at) !== (q[axis] > at) ? [p[1 - axis] + ((q[1 - axis] - p[1 - axis]) * (at - p[axis])) / (q[axis] - p[axis])] : []; }).sort((a, b) => a - b);
  return Array.from({ length: cuts.length >> 1 }, (_, i) => [cuts[2 * i], cuts[2 * i + 1]]);
}
export const decale = (path, dx, dy) => path.map(([x, y]) => [x + dx, y + dy]);
/** Une ligne parcourue en `n` pas égaux. @param {number[][]} path @param {number} n */
export const reparti = (path, n) => { const long = longueur(path); return Array.from({ length: n + 1 }, (_, k) => (k === n ? path.at(-1) : pointA(path, (long * k) / n))); };
/** Morceau d'une ligne entre deux distances de son début. @param {number[][]} path @param {number} from @param {number} to */
export function troncon(path, from, to) {
  const inner = []; let run = 0;
  for (let i = 1; i < path.length - 1; i++) { run += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]); if (run > from + 1e-6 && run < to - 1e-6) inner.push(path[i]); }
  return [pointA(path, from), ...inner, pointA(path, to)];
}
/** Abscisse d'une ligne à une hauteur ; tenue à ses bouts. @param {number[][]} path @param {number} y */
export function xA(path, y) {
  for (let i = 1; i < path.length; i++) { const [a, b] = [path[i - 1], path[i]]; if ((a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1]) return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]); }
  return path.reduce((best, p) => (Math.abs(p[1] - y) < Math.abs(best[1] - y) ? p : best))[0];
}
/** @param {{ points: number[][] }[]} bords @returns {[number, number, number, number]} gauche, bas, droite, haut */
export const boite = (bords) => bords.flatMap((b) => b.points).reduce(([x0, y0, x1, y1], [x, y]) => [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)], [Infinity, Infinity, -Infinity, -Infinity]);
/** Aire d'un tour, positive dans le sens inverse des aiguilles d'une montre. @param {number[][]} path */
export const aire = (path) => path.reduce((s, [x, y], i) => { const [u, v] = path[(i + 1) % path.length]; return s + (x * v - u * y) / 2; }, 0);
/** Le tour d'une pièce, sans point répété. @param {{ points: number[][] }[]} bords */
export const tour = (bords) => bords.flatMap((b) => b.points.slice(0, -1));

/** Moitié d'une pièce à droite de son milieu. @param {object[]} bords @param {number} axe @returns {object[]} ses bords, du milieu en bas au milieu en haut */
export function moitie(bords, axe) {
  const all = bords.flatMap((b, k) => b.points.slice(0, -1).map(([x, y]) => ({ p: [Math.abs(x - axe) < PRES ? axe : x, y], k }))), n = all.length, chains = [];
  const cross = ([a, b], [c, d]) => [axe, b + ((d - b) * (axe - a)) / (c - a)];
  for (let i = 0; i < n; i++) {
    const a = all[i], b = all[(i + 1) % n];
    if (a.p[0] > axe || b.p[0] <= axe) continue;
    const chain = [{ k: a.k, points: [cross(a.p, b.p), b.p] }];
    for (let j = 1; j < n; j++) {
      const from = all[(i + j) % n], to = all[(i + j + 1) % n], over = to.p[0] <= axe, end = over ? cross(from.p, to.p) : to.p;
      if (from.k !== chain.at(-1).k) chain.push({ k: from.k, points: [from.p] });
      chain.at(-1).points.push(end);
      if (over) break;
    }
    chains.push(chain);
  }
  const long = (chain) => chain.reduce((s, c) => s + longueur(c.points), 0);
  return chains.reduce((best, c) => (long(c) > long(best) ? c : best)).map(({ k, points }) => ({ ...bords[k], points }));
}
/** Milieu entre deux tracés de même nature, pris au même pas. @param {number[][]} a @param {number[][]} b @param {number} [n] */
export const entre = (a, b, n = Math.max(4, Math.round(longueur(a) / 0.008))) => { const q = reparti(b, n); return reparti(a, n).map(([x, y], i) => [(x + q[i][0]) / 2, (y + q[i][1]) / 2]); };

/** Bords voisins de même rôle, mis bout à bout. @param {{ role: string, points: number[][] }[]} bords */
export const joints = (bords) => bords.reduce((list, b) => { const last = list.at(-1); return last?.role === b.role ? [...list.slice(0, -1), { ...last, points: [...last.points, ...b.points.slice(1)] }] : [...list, b]; }, []);
/** Une pince qui s'ouvre sur un bord se referme : le bord passe dessus, elle se dessine à l'intérieur. @param {object[]} bords tour fermé @param {string} role @returns {{ bords: object[], pinces: object[] }} */
export function pincee(bords, role) {
  const k = bords.findIndex((b, i) => b.role === role && bords.at(i - 1).role !== role);
  if (k < 0) return { bords: joints(bords), pinces: [] };
  const list = [...bords.slice(k), ...bords.slice(0, k)], legs = list.filter((b) => b.role === role), rest = list.filter((b) => b.role !== role), before = rest.at(-1), after = rest[0];
  return { bords: joints([{ ...before, points: [...before.points, ...after.points] }, ...rest.slice(1, -1)]), pinces: [{ role: 'pince', ouverte: true, points: legs.flatMap((b, i) => (i ? b.points.slice(1) : b.points)) }] };
}
/** Ouverture d'une pince à son bord. */
export const ouvertureDe = ({ points }) => Math.hypot(points[0][0] - points.at(-1)[0], points[0][1] - points.at(-1)[1]);

const PAS_LISSE = 0.005, FENETRE = 0.03, COIN = 0.6; // pas d'une ligne redessinée, longueur sur laquelle on l'adoucit, et tournant au-delà duquel c'est un vrai angle, en radians
/** Redessine une ligne lue sur un dessin : ses petites dents s'effacent, ses bouts et ses vrais angles restent. @param {number[][]} path @returns {number[][]} */
export function lisse(path) {
  const long = longueur(path), n = Math.round(long / PAS_LISSE), reach = Math.round(FENETRE / PAS_LISSE);
  if (n < 3) return path;
  const line = Array.from({ length: n + 1 }, (_, i) => pointA(path, (long * i) / n)), way = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]), near = (i) => Math.min(reach, i, n - i);
  const turn = line.map((p, i) => { const r = near(i); if (r < reach) return 0; const d = Math.abs(way(line[i - r], p) - way(p, line[i + r])); return Math.min(d, 2 * Math.PI - d); }), sharp = line.map((_, i) => turn[i] > COIN && turn.slice(Math.max(0, i - reach), i + reach + 1).every((t) => t <= turn[i]));
  const free = (i) => { let r = near(i); for (let k = 0; k <= r; k++) if (sharp[i - k] || sharp[i + k]) r = k; return r; };
  return line.map((p, i) => { const r = free(i); let sum = [0, 0], whole = 0; for (let k = -r; k <= r; k++) { const w = r + 1 - Math.abs(k); sum = [sum[0] + w * line[i + k][0], sum[1] + w * line[i + k][1]]; whole += w; } return r ? [sum[0] / whole, sum[1] / whole] : p; });
}
/** Un trait passe-t-il dans une boîte ? */
function traverseBoite([ax, ay], [bx, by], [x0, y0, x1, y1]) {
  const [dx, dy] = [bx - ax, by - ay]; let [from, to] = [0, 1];
  for (const [d, room] of [[-dx, ax - x0], [dx, x1 - ax], [-dy, ay - y0], [dy, y1 - ay]]) { if (d === 0) { if (room < 0) return false; } else if (d < 0) from = Math.max(from, room / d); else to = Math.min(to, room / d); }
  return from <= to;
}
/** Un tour plein touche-t-il une boîte ? @param {number[][]} path tour fermé @param {[number, number, number, number]} box */
export const touche = (path, box) => path.some((p, i) => traverseBoite(p, path[(i + 1) % path.length], box)) || traverses(path, (box[1] + box[3]) / 2, 1).some(([a, b]) => a < box[2] && b > box[0]);
