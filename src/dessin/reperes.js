// Propose les repères d'une tenue vue de face : épaules, encolure, taille, ourlet, poignets. La personne les corrige ensuite à la main.
import { axisOf, corners, evened, runAt, topOf, traced } from './contour.js';
import { pieces } from './grille.js';

const POINTS = 480; // finesse du contour
// Proportions du mannequin, en mètres : elles servent quand un repère ne se voit pas sur le dessin.
export const BODY = { shoulder: 1.505, armpit: 1.36, waist: 1.195, tip: 0.178, neck: 0.078, bust: 0.158, reach: 0.575 };
const HOLLOW = 222, DOWN = 0.3; // une emmanchure est un creux marqué, ouvert vers le bas
const BARE = 0.22; // part du buste laissée nue sous le cou, au-delà de laquelle la tenue est un bustier
const UNDER = 0.06; // plus petite distance de l'aisselle à la taille, en part de la hauteur de la tenue
const GLUED = 0.05; // écart de hauteur entre les deux aisselles, en part de la tenue, qui trahit un bras collé
const LONG = 0.92; // de l'encolure à la taille, en largeurs de taille : au-delà, la tenue couvre les épaules

const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const share = (from, to, t) => from + (to - from) * t;

/** Creux sous les bras, un par côté : là où la manche quitte le buste. */
function armpits(path, { axis, top, tall, wide }) {
  const found = corners(path, Math.round(POINTS * 0.025)).filter(({ at: [x, y], open, way }) => open > HOLLOW && way[1] > DOWN && y > top + tall * 0.06 && y < top + tall * 0.62 && Math.abs(x - axis) > wide * 0.07);
  const pick = (side) => found.filter((c) => Math.sign(c.at[0] - axis) === side).sort((a, b) => b.open - a.open)[0]?.at ?? null;
  return [pick(-1), pick(1)];
}

/** Ligne la plus étroite du buste, si elle est franchement plus étroite que ce qu'il y a au-dessus et au-dessous. */
function waistOf(mask, w, axis, from, to) {
  const rows = [];
  for (let y = Math.round(from); y <= to; y++) { const run = runAt(mask, w, y, axis, 3); if (run) rows.push({ y, run, width: run[1] - run[0] }); }
  if (rows.length < 8) return null;
  let best = null;
  rows.forEach((row, i) => {
    const above = Math.max(...rows.slice(0, i + 1).map((r) => r.width)), below = Math.max(...rows.slice(i).map((r) => r.width)), depth = Math.min(above, below) / row.width;
    if (depth > (best?.depth ?? 1.035) || (best && depth === best.depth && row.width < best.width)) best = { ...row, depth };
  });
  return best;
}

/** Largeur d'un bustier à son bord : d'un bout à l'autre, par-dessus le creux d'un cœur. */
function topEdge(mask, w, y0, tall) {
  const ends = Array.from({ length: Math.max(2, Math.round(tall * 0.06)) }, (_, k) => { const row = mask.subarray((y0 + k) * w, (y0 + k + 1) * w); return [row.indexOf(1), row.lastIndexOf(1)]; });
  return ends.reduce((best, run) => (run[1] - run[0] > best[1] - best[0] ? run : best));
}

/** Bout de l'épaule d'une tenue sans manches : en partant de l'encolure, là où le contour plonge. */
function shoulderTip(tops, from, side, tall) {
  const steep = Math.max(3, Math.round(tall * 0.03));
  let x = Math.round(from);
  while (tops[x + side] !== null && tops[x + side] !== undefined && (tops[x + side * 2] ?? Infinity) - tops[x] < steep) x += side;
  return [x, tops[x]];
}

/** Le buste seul quand un bras est collé au corps : de ce côté, il s'arrête aussi loin du milieu que de l'autre. */
function trunkOf(mask, w, h, axis, glued) {
  if (!glued) return mask;
  const out = mask.slice();
  for (let y = 0; y < h; y++) {
    const run = runAt(mask, w, y, axis, 8);
    if (run) for (let x = run[0]; x <= run[1]; x++) if ((x - axis) * glued > (glued < 0 ? run[1] - axis : axis - run[0]) + 1) out[y * w + x] = 0;
  }
  return out;
}

/** Bout d'une manche collée au corps : la dernière ligne, sous l'aisselle, où la tenue dépasse du buste de ce côté. */
function hangingCuff(mask, trunk, w, h, axis, pit, side) {
  let end = null;
  for (let y = Math.round(pit[1]); y < h; y++) {
    const whole = runAt(mask, w, y, axis, 8), body = runAt(trunk, w, y, axis, 8), k = side < 0 ? 0 : 1;
    if (!whole || !body || Math.abs(whole[k] - body[k]) < 3) { if (end) break; continue; }
    end = [(whole[k] + body[k]) / 2, y];
  }
  return end;
}

const nearest = (path, at) => path.reduce((best, p, i) => (far(p, at) < far(path[best], at) ? i : best), 0);
/** Le morceau de contour qui va de l'épaule au creux du bras sans passer par l'ourlet : le tour de la manche. */
function sleeveOf(path, tip, pit) {
  const [a, b] = [nearest(path, tip), nearest(path, pit)], ways = [[a, b], [b, a]].map(([from, to]) => Array.from({ length: ((to - from + path.length) % path.length) + 1 }, (_, k) => path[(from + k) % path.length]));
  return ways[0].length < ways[1].length ? ways[0] : ways[1];
}
/** Bout de manche : ce qui est le plus loin de l'épaule, ramené au milieu du poignet. */
function cuffOf(path, tip, pit) {
  const around = sleeveOf(path, tip, pit), root = [(tip[0] + pit[0]) / 2, (tip[1] + pit[1]) / 2], away = Math.max(...around.map((p) => far(p, root))), end = around.filter((p) => far(p, root) > away * 0.92);
  return [0, 1].map((k) => (Math.min(...end.map((p) => p[k])) + Math.max(...end.map((p) => p[k]))) / 2);
}

/** Coin bas de la tenue, d'un côté. */
const hemCorner = (path, side, { axis, top, tall, wide }) => path.reduce((best, p) => { const score = (p[1] - top) / tall + (0.5 * (p[0] - axis) * side) / wide; return score > best.score ? { score, at: p } : best; }, { score: -Infinity, at: path[0] }).at;

/**
 * Repères proposés, en pixels du masque. Chaque paire va de la gauche à la droite de l'image.
 * @param {Uint8Array} mask la tenue seule @param {number|null} [neck] hauteur du cou de la figurine, s'il y en a une
 * @returns {{ type: 'robe'|'haut', bustier: boolean, manches: boolean, pins: Record<string, number[]> } | null}
 */
export function propose(mask, w, h, neck = null) {
  const [whole] = pieces(mask, w, h);
  if (!whole) return null;
  const own = whole.mask, [x0, y0, x1, y1] = whole.box, axis = axisOf(own, w, h, whole.box), path = evened(traced(own, w, h), POINTS), tops = topOf(own, w, h);
  const frame = { axis, top: y0, tall: y1 - y0, wide: x1 - x0 }, { tall } = frame, pits = armpits(path, frame), manches = pits.some(Boolean);
  // Une seule manche vue : l'autre est supposée pareille.
  const mirror = ([x, y]) => [2 * axis - x, y], [left, right] = manches ? [pits[0] ?? mirror(pits[1]), pits[1] ?? mirror(pits[0])] : [null, null];
  // Un creux absent, ou bien plus bas que l'autre, est le bout d'une manche collée au corps : l'autre bras dit où est l'aisselle.
  const gluedTo = () => { if (!pits[0] !== !pits[1]) return pits[0] ? 1 : -1; return Math.abs(left[1] - right[1]) > tall * GLUED ? (left[1] > right[1] ? -1 : 1) : 0; }, glued = manches ? gluedTo() : 0, pitL = glued < 0 ? mirror(right) : left, pitR = glued > 0 ? mirror(left) : right, trunk = trunkOf(own, w, h, axis, glued);
  const from = manches ? Math.max(pitL[1], pitR[1]) : y0 + tall * 0.07, narrow = waistOf(trunk, w, axis, from, y0 + tall * 0.72);
  // Une figurine montre si le haut de la tenue part du cou ou de la poitrine ; seule, sa hauteur au-dessus de la taille le dit.
  const bustier = !manches && Boolean(narrow) && (neck === null ? (narrow.y - y0) / narrow.width < LONG : (y0 - neck) / (narrow.y - neck) > BARE);

  const peak = (side) => { let best = null; for (let x = Math.round(axis); x >= x0 && x <= x1; x += side) if (tops[x] !== null && (best === null || tops[x] < tops[best] - 0.5)) best = x; return best ?? Math.round(axis); };
  const necks = [-1, 1].map((side) => { const x = peak(side); return [x, tops[x] ?? y0]; });
  const tips = [-1, 1].map((side, k) => {
    if (!manches) return shoulderTip(tops, necks[k][0], side, tall);
    const pit = [pitL, pitR][k], x = Math.round(Math.min(x1, Math.max(x0, axis + (pit[0] - axis) * 1.05)));
    return [x, tops[x] ?? necks[k][1]];
  });
  const shoulders = (tips[0][1] + tips[1][1]) / 2, across = tips[1][0] - tips[0][0];
  // Une taille qui ne se voit pas est déduite de la carrure, et toujours sous les bras : plus haut, on mesurerait aussi les manches.
  const waistY = narrow?.y ?? Math.min(y1, Math.max(shoulders + (across * (BODY.shoulder - BODY.waist)) / (2 * BODY.tip), manches ? from + tall * UNDER : 0)), sides = (y) => runAt(trunk, w, Math.min(y1, y), axis, 8) ?? [axis - across / 2, axis + across / 2];
  const pitY = bustier ? y0 + tall * 0.02 : share(shoulders, waistY, (BODY.shoulder - BODY.armpit) / (BODY.shoulder - BODY.waist));
  const under = manches ? [pitL, pitR] : (() => { const run = bustier ? topEdge(own, w, y0, tall) : sides(pitY); return [[run[0], pitY], [run[1], pitY]]; })();
  const run = narrow?.run ?? sides(waistY), low = [-1, 1].map((side) => hemCorner(path, side, frame));
  const valley = (() => { let y = -1; for (let x = necks[0][0]; x <= necks[1][0]; x++) y = Math.max(y, tops[x] ?? -1); return y; })();
  // Un creux trop faible est souvent l'encolure du dos, dessinée derrière : le devant descend alors un peu plus bas.
  const dip = valley - Math.min(necks[0][1], necks[1][1]), hollow = bustier ? valley : dip > (waistY - y0) * 0.1 ? valley : y0 + (waistY - y0) * 0.2;
  const pins = {
    encolureG: necks[0], encolureD: necks[1], epauleG: tips[0], epauleD: tips[1], creux: [axis, hollow],
    aisselleG: under[0], aisselleD: under[1], tailleG: [run[0], waistY], tailleD: [run[1], waistY], basG: low[0], basD: low[1],
    ...(manches && { poignetG: (glued < 0 && hangingCuff(own, trunk, w, h, axis, pitL, -1)) || cuffOf(path, tips[0], left), poignetD: (glued > 0 && hangingCuff(own, trunk, w, h, axis, pitR, 1)) || cuffOf(path, tips[1], right) }),
  };
  // Sous la taille, une robe descend au moins aussi loin que la taille est haute.
  const type = y1 - waistY > (waistY - y0) * (bustier ? 1.6 : 1.05) ? 'robe' : 'haut';
  return { type, bustier, manches, pins };
}
