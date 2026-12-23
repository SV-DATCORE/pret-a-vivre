// Les ciseaux : coupe un vêtement cousu le long d'une ligne quelconque. Les triangles traversés sont recoupés, le bord est net.
const NEAR = 0.24; // un point à moins de cette part d'arête du trait de coupe est amené dessus : pas d'éclats de tissu
const HALVES = 9; // précision du croisement : l'arête est coupée en deux autant de fois

const keyOf = (a, b) => (a < b ? a * 2 ** 26 + b : b * 2 ** 26 + a);

/** Vêtement en cours de coupe, avec des listes que l'on peut allonger. */
export const opened = ({ position, pattern, piece, simIndex, index }) => ({ position: [...position], pattern: [...pattern], piece: [...piece], simIndex: [...simIndex], index: [...index] });

/** Rend un vêtement compact : seuls restent les points dont un triangle a besoin. */
export function closed({ position, pattern, piece, simIndex, index }) {
  const own = new Map(), sims = new Map(), at = (map, i) => { if (!map.has(i)) map.set(i, map.size); return map.get(i); };
  const tris = index.map((i) => at(own, i)), kept = [...own.keys()], seam = kept.map((i) => at(sims, simIndex[i])), used = [...sims.keys()];
  return {
    position: Float32Array.from(used.flatMap((s) => [position[3 * s], position[3 * s + 1], position[3 * s + 2]])), pattern: Float32Array.from(kept.flatMap((i) => [pattern[2 * i], pattern[2 * i + 1]])),
    piece: Uint8Array.from(kept, (i) => piece[i]), simIndex: Uint32Array.from(seam), index: Uint32Array.from(tris), simTris: Uint32Array.from(tris, (i) => seam[i]),
  };
}

/** Retire des pièces entières du patron. */
export const without = (cloth, dropped) => {
  const index = [];
  for (let t = 0; t < cloth.index.length; t += 3) if (!dropped(cloth.piece[cloth.index[t]])) index.push(cloth.index[t], cloth.index[t + 1], cloth.index[t + 2]);
  return { ...cloth, index };
};

/**
 * Coupe le tissu là où `line` est positive.
 * @param {ReturnType<typeof opened>} cloth
 * @param {(p: number[], uv: number[], piece: number) => number} line distance signée au trait : positive du côté qui tombe. De part et d'autre d'une couture,
 *   les deux pièces doivent rendre la même valeur
 * @param {(piece: number) => boolean} [on] pièces traversées par les ciseaux
 */
export function cut(cloth, line, on = () => true) {
  const position = [...cloth.position], pattern = [...cloth.pattern], piece = [...cloth.piece], simIndex = [...cloth.simIndex], src = cloth.index, index = [];
  const place = (i) => { const s = simIndex[i] * 3; return [position[s], position[s + 1], position[s + 2]]; }, flat = (i) => [pattern[2 * i], pattern[2 * i + 1]];
  const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
  const side = new Map();
  for (const i of src) if (!side.has(i)) side.set(i, on(piece[i]) ? line(place(i), flat(i), piece[i]) : -1);
  // Croisement du trait et d'une arête, cherché de proche en proche : `line` n'a pas à être une vraie distance.
  const crossing = (a, b) => {
    const [pa, pb, ua, ub] = [place(a), place(b), flat(a), flat(b)], up = side.get(a) > 0;
    let [low, high] = [0, 1];
    for (let k = 0; k < HALVES; k++) { const t = (low + high) / 2; if (line(mix(pa, pb, t), mix(ua, ub, t), piece[a]) > 0 === up) low = t; else high = t; }
    return (low + high) / 2;
  };
  const split = (a, b) => (side.get(a) > 0) !== (side.get(b) > 0);
  // D'abord, les points tout proches du trait y sont amenés, chacun par son arête la plus courte à parcourir.
  const moves = new Map();
  for (let t = 0; t < src.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = src[t + k], b = src[t + ((k + 1) % 3)];
    if (!split(a, b)) continue;
    const s = crossing(a, b);
    for (const [i, j, r] of [[a, b, s], [b, a, 1 - s]]) { const sim = simIndex[i]; if (r < NEAR && r < (moves.get(sim)?.r ?? 1)) moves.set(sim, { i, j, r }); }
  }
  const from = position.slice(), before = pattern.slice(), was = (i) => [from[3 * simIndex[i]], from[3 * simIndex[i] + 1], from[3 * simIndex[i] + 2]];
  for (const [sim, { i, j, r }] of moves) {
    mix(was(i), was(j), r).forEach((v, k) => { position[3 * sim + k] = v; });
    mix([before[2 * i], before[2 * i + 1]], [before[2 * j], before[2 * j + 1]], r).forEach((v, k) => { pattern[2 * i + k] = v; });
  }
  const level = (i) => (moves.has(simIndex[i]) ? 0 : side.get(i));
  // Puis chaque arête encore traversée reçoit un point, partagé par les deux côtés d'une couture.
  const sims = new Map(), made = new Map();
  const middle = (a, b) => {
    const own = keyOf(a, b);
    if (made.has(own)) return made.get(own);
    const seam = keyOf(simIndex[a], simIndex[b]);
    if (!sims.has(seam)) {
      const [i, j] = simIndex[a] < simIndex[b] ? [a, b] : [b, a], t = crossing(i, j);
      position.push(...mix(place(i), place(j), t));
      sims.set(seam, { sim: position.length / 3 - 1, first: simIndex[i], t });
    }
    const { sim, first, t } = sims.get(seam), i = piece.length;
    pattern.push(...mix(flat(a), flat(b), simIndex[a] === first ? t : 1 - t)); piece.push(piece[a]); simIndex.push(sim);
    made.set(own, i);
    return i;
  };
  for (let t = 0; t < src.length; t += 3) {
    const tri = [src[t], src[t + 1], src[t + 2]], signs = tri.map(level), out = [];
    if (signs.every((v) => v >= 0)) continue;
    tri.forEach((a, k) => {
      const b = tri[(k + 1) % 3], [x, y] = [signs[k], signs[(k + 1) % 3]];
      if (x <= 0) out.push(a);
      if ((x > 0 && y < 0) || (x < 0 && y > 0)) out.push(middle(a, b));
    });
    // Un quadrilatère se coupe par sa plus courte diagonale.
    const far = (a, b) => Math.hypot(...place(a).map((v, k) => v - place(b)[k]));
    if (out.length === 4 && far(out[1], out[3]) < far(out[0], out[2])) out.push(out.shift());
    for (let k = 1; k + 1 < out.length; k++) if (new Set([out[0], out[k], out[k + 1]].map((i) => simIndex[i])).size === 3) index.push(out[0], out[k], out[k + 1]);
  }
  return { position, pattern, piece, simIndex, index };
}

/** Ne garde que le plus grand morceau d'un seul tenant : une chute de tissu ne flotte pas à côté du vêtement. */
export function largest(cloth) {
  const { simIndex, index } = cloth, up = new Map(), root = (i) => { let r = i; while (up.has(r) && up.get(r) !== r) r = up.get(r); up.set(i, r); return r; };
  for (let t = 0; t < index.length; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => root(simIndex[index[t + k]])); up.set(a, c); up.set(b, c); up.set(c, c); }
  const count = new Map();
  for (let t = 0; t < index.length; t += 3) { const r = root(simIndex[index[t]]); count.set(r, (count.get(r) ?? 0) + 1); }
  if (count.size < 2) return cloth;
  const [best] = [...count].sort((a, b) => b[1] - a[1])[0];
  return { ...cloth, index: index.filter((_, i) => root(simIndex[index[i - (i % 3)]]) === best) };
}
