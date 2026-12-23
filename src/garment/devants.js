// Ce qui se peint sur une veste à plat : bord croisé, pinces, poches et couture du dos. Le tissu n'est qu'un seul morceau devant, ces lignes en font deux.
import { REGION, SIZE } from './atlas.js';
import { vesteUV } from './vestes.js';

const PLAIN = 110, LAP = .016, BLEED = .30; // niveau à plat du relief ; largeur du croisement, en mètres ; force des ombres peintes
const at = (piece, u, h) => { const [x, y] = vesteUV(piece, u, h); return [x * SIZE, (1 - y) * SIZE]; };
const grey = (level, alpha = 1) => `rgba(${level},${level},${level},${alpha})`;

/** Chemin fait d'un point de départ, puis de courbes (six nombres) ou de droites (deux), en mètres sur la pièce. */
function drawn(piece, start, ...steps) {
  const path = new Path2D();
  path.moveTo(...at(piece, ...start));
  for (const [a, b, c, d, e, f] of steps) {
    if (c === undefined) path.lineTo(...at(piece, a, b)); else path.bezierCurveTo(...at(piece, a, b), ...at(piece, c, d), ...at(piece, e, f));
  }
  return path;
}

/** Rabat de poche, coins du bas arrondis. */
function flap(u, h, width, height, slope = 0) {
  const w = width / 2, r = .012, top = (x) => h + slope * x / w;
  return drawn(REGION.front, [u - w, top(-w)], [u + w, top(w)], [u + w, top(w) - height + r], [u + w, top(w) - height + r / 2, u + w - r / 2, top(w) - height, u + w - r, top(w) - height],
    [u - w + r, top(-w) - height], [u - w + r / 2, top(-w) - height, u - w, top(-w) - height + r / 2, u - w, top(-w) - height + r], [u - w, top(-w)]);
}

/**
 * Lignes d'une veste. `edges` : bords posés sur le tissu ; `seams` : coutures rentrées ; `flaps` : rabats, plus épais que le reste.
 * @param {{ closed: number[], pockets: { at: number, off: number, width: number }, chest?: boolean, hem: number }} sheet
 */
function lines({ closed: [low, high], pockets, chest, hem }) {
  const sides = [-1, 1];
  return {
    edges: [drawn(REGION.front, [0, high], [LAP, high - .018, LAP, low + .018, 0, low])],
    seams: [drawn(REGION.back, [0, 1.47], [.004, 1.30, .010, 1.16, .006, 1.08], [.002, .98, 0, .90, 0, hem]),
      ...sides.map((s) => drawn(REGION.front, [s * .104, 1.215], [s * .112, 1.14, s * .110, 1.04, s * (pockets.off - .022), pockets.at + .004]))],
    flaps: [...sides.map((s) => flap(s * pockets.off, pockets.at, pockets.width, .050)), ...(chest ? [flap(.128, 1.262, .088, .021, .006)] : [])],
  };
}

const stroke = (ctx, path, cm, style) => { ctx.lineWidth = cm / 100 * SIZE / 2; ctx.strokeStyle = style; ctx.stroke(path); };

/** Ombres des bords, sur le tissu déjà teint. @param {CanvasRenderingContext2D} ctx @param {object} sheet fiche de la veste */
export function shadeVeste(ctx, sheet) {
  const { edges, seams, flaps } = lines(sheet);
  ctx.save(); ctx.lineCap = ctx.lineJoin = 'round';
  for (const path of [...edges, ...flaps]) { stroke(ctx, path, .9, grey(0, BLEED / 3)); stroke(ctx, path, .30, grey(0, BLEED)); }
  seams.forEach((path) => stroke(ctx, path, .30, grey(0, BLEED * .8)));
  ctx.restore();
}

/** Relief des mêmes lignes. @param {CanvasRenderingContext2D} ctx image de relief, en gris */
export function carveVeste(ctx, sheet) {
  const { edges, seams, flaps } = lines(sheet);
  ctx.save(); ctx.lineCap = ctx.lineJoin = 'round';
  for (const path of edges) { stroke(ctx, path, 1.5, grey(150)); stroke(ctx, path, .5, grey(58)); }
  for (const path of seams) { stroke(ctx, path, .9, grey(124)); stroke(ctx, path, .35, grey(70)); }
  for (const path of flaps) { stroke(ctx, path, .8, grey(64)); ctx.fillStyle = grey(PLAIN + 42); ctx.fill(path); }
  ctx.restore();
}
