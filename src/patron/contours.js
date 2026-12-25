// Les pièces à plat d'un vêtement cousu, relues sur son maillage : le tour de chacune, découpé en bords, et ce à quoi chaque bord est cousu.
import { panelsOf } from '../garment/recoupe.js';

const TURN = 0.7, REACH = 0.018; // un angle plus vif que quarante degrés, lu sur près de deux centimètres de part et d'autre, sépare deux bords
const far = ([a, b], [c, d]) => Math.hypot(a - c, b - d);
/** Longueur d'un tracé. @param {number[][]} path */
export const longueur = (path) => path.reduce((sum, p, i) => (i ? sum + far(path[i - 1], p) : 0), 0);
/** Point d'un tracé à la distance `at` de son début. @param {number[][]} path @param {number} at */
export function pointA(path, at) {
  let left = Math.max(0, at);
  for (let i = 1; i < path.length; i++) {
    const step = far(path[i - 1], path[i]);
    if (left <= step || i === path.length - 1) { const k = step ? Math.min(1, left / step) : 0; return path[i - 1].map((v, q) => v + (path[i][q] - v) * k); }
    left -= step;
  }
  return path[0];
}

/** Les arêtes du bord, mises bout à bout. S'il y a plusieurs tours, le plus long. */
function looped(rim) {
  const next = new Map(rim.map((e) => [e.a, e])), left = new Set(rim);
  let best = [];
  while (left.size) {
    const loop = []; let e = left.values().next().value;
    while (e && left.delete(e)) { loop.push(e); e = next.get(e.b); }
    if (loop.length > best.length) best = loop;
  }
  return best;
}

/** Rangs des angles vifs d'un tracé ouvert. @param {number[][]} path @returns {number[]} */
export function angles(path) {
  const run = path.reduce((list, p, i) => [...list, i ? list[i - 1] + far(path[i - 1], p) : 0], []), total = run.at(-1);
  const bend = path.map((p, i) => {
    if (!i || i === path.length - 1) return 0;
    const back = pointA(path, Math.max(0, run[i] - REACH)), ahead = pointA(path, Math.min(total, run[i] + REACH)), u = [p[0] - back[0], p[1] - back[1]], v = [ahead[0] - p[0], ahead[1] - p[1]];
    return Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]));
  });
  return bend.flatMap((b, i) => (b > TURN && bend.every((c, k) => k === i || Math.abs(run[k] - run[i]) > REACH || c < b || (c === b && k > i)) ? [i] : []));
}

const pieceOf = (path, cuts) => [0, ...cuts, path.length - 1].slice(1).map((end, k) => path.slice([0, ...cuts][k], end + 1));

/**
 * @param {{ uv: Float32Array, index: Uint32Array, simIndex: Uint32Array, simTris: Uint32Array }} part @param {{ size: number, find: Function }} layout
 * @param {(i: number, rang: number) => number[]} [place] où poser chaque point, en mètres ; sur la feuille, sinon
 * @returns {{ rang: number, id: unknown, bords: { cle: number, points: number[][], avec: number|null, paires: number[] }[] }[]}
 *   une fiche par pièce, tour dans l'ordre, en mètres sur la feuille ; `avec` : rang de la pièce cousue à ce bord, le sien si elle se referme sur elle-même, `null` si rien ; `paires` : clés des bords d'en face
 */
export function contoursOf(part, layout, place = null) {
  const { panels, size } = panelsOf(part, layout), { uv, simIndex } = part, owners = new Map();
  const edge = ({ a, b }) => { const [s, t] = [simIndex[a], simIndex[b]]; return s < t ? s * 1e6 + t : t * 1e6 + s; }, laid = place ?? ((i) => [uv[2 * i] * size, uv[2 * i + 1] * size]);
  panels.forEach((panel, n) => panel.rim.forEach((e) => owners.set(edge(e), [...(owners.get(edge(e)) ?? []), n])));
  let cle = 0;
  const made = panels.map((panel, n) => {
    const loop = looped(panel.rim), avec = (e) => (e.free ? null : owners.get(edge(e)).find((m) => m !== n) ?? n);
    const start = Math.max(0, loop.findIndex((e, i) => avec(e) !== avec(loop.at(i - 1)))), runs = [];
    for (let k = 0; k < loop.length; k++) { const e = loop[(start + k) % loop.length], to = avec(e); if (!runs.length || runs.at(-1).to !== to) runs.push({ to, ids: [e.a] }); runs.at(-1).ids.push(e.b); }
    const bords = runs.flatMap(({ to, ids }) => { const path = ids.map((i) => laid(i, n)), cuts = angles(path), sims = pieceOf(ids.map((i) => simIndex[i]), cuts); return pieceOf(path, cuts).map((points, k) => ({ cle: cle++, points, avec: to, sims: new Set(sims[k]) })); });
    return { rang: n, id: panel.id, bords };
  });
  const sewn = made.flatMap((piece) => piece.bords.filter((b) => b.avec !== null).map((b) => ({ ...b, rang: piece.rang })));
  const shared = (a, b) => { let n = 0; for (const s of a.sims) if (b.sims.has(s) && ++n > 2) return true; return false; };
  return made.map((piece) => ({ ...piece, bords: piece.bords.map(({ sims, ...b }) => ({ ...b, paires: b.avec === null ? [] : sewn.filter((o) => o.cle !== b.cle && o.rang === b.avec && o.avec === piece.rang && shared({ sims }, o)).map((o) => o.cle) })) }));
}
