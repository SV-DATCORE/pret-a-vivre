// La page qu'on tourne. Le geste vient de Blender (tools/outils/carnet.py) : à chaque image, les bords de la feuille vus d'en haut, sa clarté et l'ombre qu'elle porte.
// Ici, on le relit : la feuille est découpée en bandes, et chaque bande de la page affichée est posée sur la sienne.

const mix = (a, b, k) => a + (b - a) * k;
const at = ([ax, ay], [bx, by], k) => [mix(ax, bx, k), mix(ay, by, k)];

/** Le relevé, prêt à rejouer : la page part exactement de sa place et arrive exactement à l'autre, sans perdre une ligne dans le pli. @param {{ duree: number, bandes: number, images: object[] }} raw @param {number} [every] une bande pour tant de bandes relevées : les téléphones en portent moins */
export function readTurn({ duree, bandes: count, images: taken }, every = 1) {
  const bandes = count / every, edges = (line) => line.filter((_, k) => k % every === 0), mean = (list) => edges(list).map((_, k) => list.slice(k * every, (k + 1) * every).reduce((a, b) => a + b) / every);
  const images = taken.map((f) => ({ bas: edges(f.bas), haut: edges(f.haut), clair: mean(f.clair), sol: f.sol }));
  const first = images[0], last = images.at(-1), flat = Array.from({ length: bandes + 1 }, (_, k) => k / bandes);
  // Couché, le papier plonge un peu dans la couture : on lui rend la largeur que l'image du carnet lui donne.
  const eased = (line, rest) => line.map(([x, y], k) => [k ? x + (flat[k] - rest[k][0]) * Math.max(-1, Math.min(1, x / flat[k])) : 0, y]);
  const lit = (light, still) => light.map((v, k) => Math.min(1.12, v / still[k]));
  return {
    seconds: duree, strips: bandes,
    // `tot` et `tard` : la clarté des deux faces, comparée à celle de la page couchée où elles commencent et finissent.
    frames: images.map((f) => ({ low: eased(f.bas, first.bas), high: eased(f.haut, first.haut), tot: lit(f.clair, first.clair), tard: lit(f.clair, last.clair), floor: f.sol })),
  };
}

/**
 * La page à cet instant. Les mesures sont en largeurs et hauteurs de page, depuis le milieu du pli, y vers le haut.
 * @param {object} turn voir `readTurn` @param {number} seconds @param {boolean} [back] on revient en arrière : le même geste, de l'autre main
 * @returns {{ strips: { right: boolean, corners: number[][], light: number }[], floor: number[] }} `right` : la bande montre une page de droite ; `corners` : haut gauche, haut droit, bas droit, bas gauche
 */
export function poseAt({ seconds: whole, strips, frames }, seconds, back = false) {
  const t = Math.max(0, Math.min(1, seconds / whole)) * (frames.length - 1), i = Math.min(frames.length - 2, Math.floor(t)), k = t - i, a = frames[i], b = frames[i + 1], side = back ? -1 : 1;
  const edge = (key, n) => { const [x, y] = at(a[key][n], b[key][n], k); return [x * side, y]; };
  const made = Array.from({ length: strips }, (_, n) => {
    const low = [edge('low', n), edge('low', n + 1)], high = [edge('high', n), edge('high', n + 1)], right = low[1][0] + high[1][0] >= low[0][0] + high[0][0];
    const [l, r] = right ? [0, 1] : [1, 0], face = right !== back ? 'tot' : 'tard'; // la face qu'on quitte, ou celle qui arrive
    return { right, corners: [high[l], high[r], low[r], low[l]], light: mix(a[face][n], b[face][n], k) };
  });
  const floor = a.floor.map((v, n) => mix(v, b.floor[n], k));
  return { strips: made, floor: back ? floor.reverse() : floor };
}

/**
 * Pose une bande sur ses quatre coins. Le papier tenu par un coin se tord : chaque bande est faite de deux triangles, qui se raccordent point par point avec leurs voisins.
 * @param {number} w @param {number} h @param {number[][]} corners haut gauche, haut droit, bas droit, bas gauche, en pixels
 * @returns {[number[], number[]]} les six nombres de `matrix`, pour le triangle du haut (côté gauche) puis celui du bas (côté droit)
 */
export function onto(w, h, [[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  return [
    [(x1 - x0) / w, (y1 - y0) / w, (x3 - x0) / h, (y3 - y0) / h, x0, y0],
    [(x2 - x3) / w, (y2 - y3) / w, (x2 - x1) / h, (y2 - y1) / h, x1 + x3 - x2, y1 + y3 - y2],
  ];
}
