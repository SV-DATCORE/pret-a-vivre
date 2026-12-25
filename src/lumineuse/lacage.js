// Les coutures de la tenue, pour le fil qui les lace : quels points de deux pièces sont le même point du tissu, et dans quel ordre le fil les prend.
const STITCH = 0.016; // un point de laçage, en mètres

/**
 * Coutures d'une tenue, chacune comme une suite de paires de points de la feuille à réunir.
 * @param {{ simIndex: ArrayLike<number>, index: ArrayLike<number>, uv: ArrayLike<number>, offset: ArrayLike<number> }} geo @param {Uint8Array} parts pièce de chaque point
 * @returns {number[][][]}
 */
export function coutures({ simIndex, index, uv, offset }, parts) {
  const same = new Map(), edges = new Set(), key = (a, b) => (a < b ? `${a} ${b}` : `${b} ${a}`);
  // Le revers d'un ourlet double le même point du tissu, mais n'est pas une couture.
  Array.from(simIndex).forEach((s, i) => { if (!offset[i]) same.set(s, [...(same.get(s) ?? []), i]); });
  for (let t = 0; t < index.length; t += 3) for (let k = 0; k < 3; k++) edges.add(key(index[t + k], index[t + ((k + 1) % 3)]));
  const groups = new Map();
  for (const own of same.values()) for (let a = 0; a < own.length; a++) for (let b = a + 1; b < own.length; b++) {
    const [i, j] = parts[own[a]] - parts[own[b]] || uv[2 * own[a]] - uv[2 * own[b]] ? [own[a], own[b]].sort((p, q) => parts[p] - parts[q] || uv[2 * p] - uv[2 * q]) : [own[a], own[b]], id = `${parts[i]} ${parts[j]}`;
    groups.set(id, [...(groups.get(id) ?? []), [i, j]]);
  }
  return [...groups.values()].flatMap((pairs) => chained(pairs, ([a, b], [c, d]) => edges.has(key(a, c)) && edges.has(key(b, d))));
}
/** Range des paires voisines bout à bout. */
function chained(pairs, touch) {
  const near = pairs.map((p, i) => pairs.flatMap((q, j) => (i !== j && touch(p, q) ? [j] : []))), left = new Set(pairs.keys()), chains = [];
  while (left.size) {
    // On part d'un bout ; une couture fermée, comme une emmanchure, part de n'importe où.
    let at = [...left].find((i) => near[i].filter((j) => left.has(j)).length < 2) ?? [...left][0];
    const chain = [];
    while (at !== undefined) { left.delete(at); chain.push(pairs[at]); at = near[at].find((j) => left.has(j)); }
    if (chain.length > 2) chains.push(chain);
  }
  return chains;
}

/**
 * Points où passe le fil : d'un bord à l'autre, en avançant.
 * @param {number[][]} chain paires d'une couture @param {ArrayLike<number>} position tenue portée
 * @returns {{ k: number, f: number, side: 0|1 }[]} `k`, `f` : entre quelle paire et la suivante, et à quelle part ; `side` : sur quel bord
 */
export function lacet(chain, position) {
  const far = (a, b) => Math.hypot(...[0, 1, 2].map((c) => position[3 * a + c] - position[3 * b + c])), reach = [0];
  for (let i = 1; i < chain.length; i++) reach.push(reach[i - 1] + far(chain[i - 1][0], chain[i][0]));
  const long = reach.at(-1), count = Math.max(2, Math.round(long / STITCH));
  let k = 0;
  return Array.from({ length: count + 1 }, (_, n) => {
    const at = (long * n) / count;
    while (k < chain.length - 2 && reach[k + 1] < at) k++;
    return { k, f: Math.min(1, Math.max(0, (at - reach[k]) / (reach[k + 1] - reach[k] || 1))), side: n % 2 };
  });
}
