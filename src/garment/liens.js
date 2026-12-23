// Liens d'un tissu : ses arêtes, qui gardent leur longueur, et ses charnières, qui tiennent l'angle entre deux triangles voisins.

export function buildConstraints(position, tris) {
  const seen = new Map(), edges = [], bends = [];
  for (let t = 0; t < tris.length; t += 3) for (let i = 0; i < 3; i++) {
    const a = tris[t + i], b = tris[t + ((i + 1) % 3)], c = tris[t + ((i + 2) % 3)];
    const key = a < b ? `${a}_${b}` : `${b}_${a}`;
    if (seen.has(key)) bends.push(seen.get(key), c); else { seen.set(key, c); edges.push(a, b); }
  }
  const length = (list) => Float32Array.from({ length: list.length / 2 }, (_, i) => {
    const a = list[2 * i] * 3, b = list[2 * i + 1] * 3;
    return Math.hypot(position[a] - position[b], position[a + 1] - position[b + 1], position[a + 2] - position[b + 2]);
  });
  return { edges: Uint32Array.from(edges), edgeLen: length(edges), bends: Uint32Array.from(bends), bendLen: length(bends) };
}

const BATCHES = 31;
/**
 * Range les liens par lots où aucun point ne revient deux fois : le processeur en règle alors plusieurs de front, au lieu d'attendre le précédent.
 * Deux points épinglés ne bougent ni l'un ni l'autre : leur lien est retiré.
 * @param {Uint32Array} list paires de points @param {Float32Array} rest longueurs au repos @param {Float32Array} invMass
 * @returns {{ at: Uint32Array, rest: Float32Array, share: Float32Array }} `at` : place des deux points dans `pos` ; `share` : part de la correction de chacun
 */
export function batched(list, rest, invMass) {
  const taken = new Int32Array(invMass.length), batches = Array.from({ length: BATCHES + 1 }, () => []);
  rest.forEach((_, i) => {
    const a = list[2 * i], b = list[2 * i + 1];
    if (!(invMass[a] + invMass[b])) return;
    const free = ~(taken[a] | taken[b]) & 0x7fffffff, lot = free ? 31 - Math.clz32(free & -free) : BATCHES;
    taken[a] |= 1 << lot; taken[b] |= 1 << lot;
    batches[lot].push(i);
  });
  const order = Uint32Array.from(batches.flat());
  return {
    at: Uint32Array.from({ length: 2 * order.length }, (_, k) => 3 * list[2 * order[k >> 1] + (k & 1)]),
    rest: Float32Array.from(order, (i) => rest[i]),
    share: Float32Array.from({ length: 2 * order.length }, (_, k) => { const i = order[k >> 1], w = [invMass[list[2 * i]], invMass[list[2 * i + 1]]]; return w[k & 1] / (w[0] + w[1]); }),
  };
}

/** Ramène chaque lien vers sa longueur. @param {number} stretch part corrigée s'il est trop long @param {number} squash part corrigée s'il est trop court */
export function relax(pos, { at, rest, share }, stretch, squash) {
  for (let i = 0, k = 0; i < rest.length; i++, k += 2) {
    const a = at[k], b = at[k + 1], dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1], dz = pos[b + 2] - pos[a + 2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-9, free = d - rest[i], by = (free > 0 ? stretch : squash) * free / d, wa = by * share[k], wb = by * share[k + 1];
    pos[a] += dx * wa; pos[a + 1] += dy * wa; pos[a + 2] += dz * wa;
    pos[b] -= dx * wb; pos[b + 1] -= dy * wb; pos[b + 2] -= dz * wb;
  }
}

/** Comme `relax`, mais deux points plus proches que `least` fois leur écart au repos sont écartés d'autorité : le tissu plisse sans se retourner. */
export function unfold(pos, { at, rest, share }, strength, least) {
  for (let i = 0, k = 0; i < rest.length; i++, k += 2) {
    const a = at[k], b = at[k + 1], dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1], dz = pos[b + 2] - pos[a + 2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-9, free = (d - rest[i]) * strength, short = d - rest[i] * least, by = (free > 0 || free < short ? free : short) / d, wa = by * share[k], wb = by * share[k + 1];
    pos[a] += dx * wa; pos[a + 1] += dy * wa; pos[a + 2] += dz * wa;
    pos[b] -= dx * wb; pos[b + 1] -= dy * wb; pos[b + 2] -= dz * wb;
  }
}
