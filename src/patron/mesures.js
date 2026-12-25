// Ce que le tissu porté mesure vraiment, rang par rang : la feuille garde le patron d'origine, alors que la coupe, l'ampleur, la main du dessin et la silhouette ne changent que la pièce cousue.
const PAS = 0.01, DOUX = 0.022; // hauteur d'un rang, et distance sur laquelle on l'adoucit, en mètres
const MAIGRE = 0.12; // un rang qui porte moins que cette part du tissu des autres est au bout d'une pièce : il ne dit rien de sûr

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** Longueur, sur le tissu, d'un pas de travers et d'un pas de haut en bas de la feuille. @param {number[][]} flat @param {number[][]} cloth trois coins */
function pasDe(flat, cloth) {
  const [u1, v1, u2, v2] = [flat[1][0] - flat[0][0], flat[1][1] - flat[0][1], flat[2][0] - flat[0][0], flat[2][1] - flat[0][1]], det = u1 * v2 - u2 * v1, e = sub(cloth[1], cloth[0]), f = sub(cloth[2], cloth[0]);
  return Math.abs(det) < 1e-10 ? null : { aire: Math.abs(det) / 2, travers: Math.hypot(...e.map((v, k) => v * v2 - f[k] * v1)) / Math.abs(det), droit: Math.hypot(...e.map((v, k) => f[k] * u1 - v * u2)) / Math.abs(det) };
}

/**
 * Relève les étirements d'une pièce, rangés par hauteur.
 * @param {{ index: Uint32Array, simIndex: Uint32Array }} part @param {number[]} faces premiers sommets des triangles mesurés
 * @param {(i: number) => number[]} lu place d'un point sur la feuille : `[travers, hauteur]`, en mètres @param {Float32Array} cible tissu porté
 * @param {Float32Array|null} [temoin] le même tissu dans la forme que la feuille dessine ; sans lui, la feuille fait foi
 * @returns {Map<number, { aire: number, large: number, haut: number, large0: number, haut0: number }>} par rang
 */
export function releve({ index, simIndex }, faces, lu, cible, temoin = null) {
  const out = new Map(), at = (list, i) => { const s = 3 * simIndex[i]; return [list[s], list[s + 1], list[s + 2]]; };
  for (const t of faces) {
    const corners = [index[t], index[t + 1], index[t + 2]], flat = corners.map(lu), now = pasDe(flat, corners.map((i) => at(cible, i))), before = temoin ? pasDe(flat, corners.map((i) => at(temoin, i))) : { travers: 1, droit: 1 };
    if (!now || !before) continue;
    const rank = Math.round((flat[0][1] + flat[1][1] + flat[2][1]) / 3 / PAS), row = out.get(rank) ?? { aire: 0, large: 0, haut: 0, large0: 0, haut0: 0 }, a = now.aire;
    out.set(rank, { aire: row.aire + a, large: row.large + now.travers * a, haut: row.haut + now.droit * a, large0: row.large0 + before.travers * a, haut0: row.haut0 + before.droit * a });
  }
  return out;
}
/** Plusieurs relevés n'en font qu'un : le devant et le dos s'élargissent ensemble. @param {ReturnType<typeof releve>[]} list */
export const reunis = (list) => list.reduce((all, one) => { one.forEach((row, k) => { const own = all.get(k); all.set(k, own ? Object.fromEntries(Object.entries(own).map(([name, v]) => [name, v + row[name]])) : row); }); return all; }, new Map());

/** Une suite de mesures, lue entre ses points et tenue à ses bouts. @param {{ h: number, v: number }[]} list @returns {(h: number) => number} */
export function courbe(list) {
  return (h) => {
    if (!list.length) return 1;
    const k = list.findIndex((p) => p.h >= h);
    if (k <= 0) return (k ? list.at(-1) : list[0]).v;
    const [a, b] = [list[k - 1], list[k]]; return a.v + ((b.v - a.v) * (h - a.h)) / (b.h - a.h || 1);
  };
}
/** @param {{ h: number, v: number, w: number }[]} list */
const lissee = (list) => list.map(({ h }) => { let sum = 0, all = 0; for (const p of list) { const w = p.w * Math.exp(-(((p.h - h) / DOUX) ** 2)); sum += p.v * w; all += w; } return { h, v: sum / all }; });

/**
 * De combien le tissu porté est plus large et plus long que la feuille, à chaque hauteur.
 * @param {ReturnType<typeof releve>} rows @returns {{ large: (h: number) => number, haut: (h: number) => number }} 1 : autant
 */
export function facteurs(rows) {
  const list = [...rows].map(([k, row]) => ({ h: k * PAS, ...row })).sort((a, b) => a.h - b.h), usual = list.map((r) => r.aire).sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0, sure = list.filter((r) => r.aire > MAIGRE * usual);
  const of = (now, before) => courbe(lissee(sure.map((r) => ({ h: r.h, v: r[now] / r[before], w: r.aire }))));
  return { large: of('large', 'large0'), haut: of('haut', 'haut0') };
}

/**
 * Nouvelles hauteurs, quand chaque rang s'allonge de son facteur. La hauteur `fixe` ne bouge pas.
 * @param {(h: number) => number} haut @param {[number, number]} span @param {number} fixe @returns {(h: number) => number}
 */
export function hauteurs(haut, [low, high], fixe) {
  const n = Math.max(2, Math.ceil((high - low) / PAS)), step = (high - low) / n, list = [{ h: low, v: 0 }];
  for (let k = 0; k < n; k++) list.push({ h: low + (k + 1) * step, v: list[k].v + haut(low + (k + 0.5) * step) * step });
  const read = courbe(list), shift = fixe - read(fixe);
  return (h) => shift + (h < low ? (h - low) * haut(low) : h > high ? read(high) + (h - high) * haut(high) : read(h));
}
