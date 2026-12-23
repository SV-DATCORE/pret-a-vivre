// Les zones du dessin : un morceau de couleur entouré de traits. Une zone touchée du doigt entre dans la tenue ou en sort.
import { distance, hexToRgb } from '../core/color.js';
import { flooded, pieces } from './grille.js';

const KIN = 45; // deux teintes plus proches que cela sont le même tissu, à l'ombre ou au soleil
const FEET = 0.94, HEAD = 0.5, SLIM = 0.55; // une figurine sans couleur : ses pieds, sa tête, et la largeur de ses jambes, en parts de la tenue
const EDGE = 0.22, ARM = 0.14; // bande latérale du corps où se tient un bras, et sa plus petite longueur
const inky = ({ kind }) => kind === 'trait' || kind === 'flou';

/** Pixels de la même zone que `(x, y)`. `null` sur un trait ou en dehors du dessin. */
export function zoneAt(labels, swatches, w, h, x, y) {
  const at = nearest(labels, swatches, w, h, Math.round(x), Math.round(y));
  if (at === null) return null;
  const hue = hexToRgb(swatches[labels[at] - 1].hex), kin = swatches.map((s) => !inky(s) && distance(hexToRgb(s.hex), hue) < KIN);
  return flooded(Uint8Array.from(labels, (l) => (l && kin[l - 1] ? 0 : 1)), w, h, [at]);
}

// Un doigt tombe souvent sur le trait : on prend la zone la plus proche.
function nearest(labels, swatches, w, h, x, y) {
  const reach = Math.max(2, Math.round(w / 60));
  let best = null, least = Infinity;
  for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
    const px = x + dx, py = y + dy, away = dx * dx + dy * dy, i = py * w + px;
    if (px < 0 || py < 0 || px >= w || py >= h || away >= least || !labels[i] || inky(swatches[labels[i] - 1])) continue;
    least = away; best = i;
  }
  return best;
}

/**
 * Zones à laisser de côté dans un dessin au trait, sans couleur : le visage, le cou, les bras nus et les jambes d'une figurine.
 * @param {number|null} neck hauteur du cou @returns {number[][]} un point de chaque zone, `[x, y]`
 */
export function bareZones(labels, swatches, w, h, neck) {
  if (neck === null || swatches.some((s) => s.on && s.kind === 'tissu')) return [];
  const all = pieces(Uint8Array.from(labels, (l) => (l && !inky(swatches[l - 1]) ? 1 : 0)), w, h);
  if (all.length < 2) return [];
  const top = Math.min(...all.map((p) => p.box[1])), low = Math.max(...all.map((p) => p.box[3])), foot = top + (low - top) * FEET, [body] = all.filter((p) => p.box[1] > neck * HEAD + top * (1 - HEAD)), wide = body ? body.box[2] - body.box[0] : 0;
  if (!body) return [];
  const middle = ({ box }) => (box[0] + box[2]) / 2, aside = (p) => middle(p) < body.box[0] + wide * EDGE || middle(p) > body.box[2] - wide * EDGE;
  // Un bras d'un seul tenant jusqu'à la main est nu ; une manche s'arrête à un trait, et la main vient après.
  const hand = (arm) => all.some((p) => p !== arm && p.area > w * h * 1e-4 && p.box[1] > arm.box[1] + (arm.box[3] - arm.box[1]) * 0.6 && p.box[1] < arm.box[3] + (low - top) * 0.03 && p.box[3] >= arm.box[3] && middle(p) > arm.box[0] - wide * 0.2 && middle(p) < arm.box[2] + wide * 0.2 && p.area < arm.area);
  const bare = (p) => p.box[1] < neck || (p.box[3] > foot && p.area < body.area && p.box[2] - p.box[0] < wide * SLIM) || (aside(p) && p.box[3] - p.box[1] > (low - top) * ARM && !hand(p));
  return all.filter((p) => p !== body && p.area > w * h * 2e-4 && bare(p)).map(({ mask }) => { const i = mask.indexOf(1); return [i % w, Math.floor(i / w)]; });
}

/**
 * Applique les choix faits au doigt, dans l'ordre.
 * @param {Uint8Array} on pixels de la tenue @param {{ x: number, y: number, on: boolean }[]} touches
 */
export function touched(on, touches, labels, swatches, w, h) {
  return touches.reduce((mask, { x, y, on: wanted }) => { const zone = zoneAt(labels, swatches, w, h, x, y); return zone ? mask.map((v, i) => (zone[i] ? Number(wanted) : v)) : mask; }, on);
}
