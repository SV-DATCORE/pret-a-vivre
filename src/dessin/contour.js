// Le contour d'une tenue, et ce qu'on lit dessus : largeurs, coins, creux.

const AROUND = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

/** Contour extérieur d'un masque d'un seul morceau, dans le sens des aiguilles d'une montre à l'écran. */
export function traced(mask, w, h) {
  const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] === 1, start = mask.indexOf(1);
  if (start < 0) return [];
  const first = [start % w, Math.floor(start / w)], out = [first];
  let [x, y] = first, from = 4;
  for (let guard = 0; guard < mask.length * 4; guard++) {
    let turn = -1;
    for (let k = 1; k <= 8; k++) { const d = (from + k) % 8; if (on(x + AROUND[d][0], y + AROUND[d][1])) { turn = d; break; } }
    if (turn < 0) return out;
    x += AROUND[turn][0]; y += AROUND[turn][1];
    from = (turn + 4) % 8;
    if (x === first[0] && y === first[1]) return out;
    out.push([x, y]);
  }
  return out;
}

/** Le même contour en `count` points à pas égaux, débarrassé de l'escalier des pixels. */
export function evened(path, count, soft = 2) {
  const run = [0];
  for (let i = 0; i < path.length; i++) { const a = path[i], b = path[(i + 1) % path.length]; run.push(run[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const total = run.at(-1);
  let k = 0, points = Array.from({ length: count }, (_, i) => {
    const at = (i / count) * total;
    while (run[k + 1] < at) k++;
    const a = path[k], b = path[(k + 1) % path.length], t = (at - run[k]) / (run[k + 1] - run[k] || 1);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  });
  for (let s = 0; s < soft; s++) points = points.map((p, i) => { const a = points[(i + count - 1) % count], b = points[(i + 1) % count]; return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]; });
  return points;
}

/**
 * Coins d'un contour parcouru dans le sens des aiguilles d'une montre.
 * @returns {{ i: number, at: number[], open: number, way: number[] }[]} `open` : angle de la tenue à cet endroit, en degrés (plus de 180 : un creux) ;
 *   `way` : direction, vers l'extérieur, dans laquelle ce coin est ouvert
 */
export function corners(path, reach) {
  const n = path.length;
  return path.map((p, i) => {
    const a = path[(i + n - reach) % n], b = path[(i + reach) % n], u = [a[0] - p[0], a[1] - p[1]], v = [b[0] - p[0], b[1] - p[1]];
    const inside = (Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]) * -180) / Math.PI, open = inside < 0 ? inside + 360 : inside;
    const lu = Math.hypot(...u) || 1, lv = Math.hypot(...v) || 1, half = [u[0] / lu + v[0] / lv, u[1] / lu + v[1] / lv], l = Math.hypot(...half) || 1, sign = open > 180 ? 1 : -1;
    return { i, at: p, open, way: [(sign * half[0]) / l, (sign * half[1]) / l] };
  });
}

/** Le tronçon d'une ligne du masque qui passe par `x`, ou le plus proche à moins de `slack` pixels : `[gauche, droite]`, sinon `null`. */
export function runAt(mask, w, y, x, slack = 0) {
  const row = Math.round(y) * w, on = (i) => i >= 0 && i < w && mask[row + i] === 1;
  let start = Math.round(x);
  for (let d = 0; d <= slack && !on(start); d++) start = on(Math.round(x) - d) ? Math.round(x) - d : Math.round(x) + d;
  if (!on(start)) return null;
  let a = start, b = start;
  while (on(a - 1)) a--;
  while (on(b + 1)) b++;
  return [a, b];
}

/** Première case pleine de chaque colonne en partant du haut, `null` si la colonne est vide. */
export const topOf = (mask, w, h) => Array.from({ length: w }, (_, x) => { for (let y = 0; y < h; y++) if (mask[y * w + x]) return y; return null; });

/** Axe vertical autour duquel la tenue se replie le mieux sur elle-même, cherché au milieu de sa largeur. */
export function axisOf(mask, w, h, [x0, y0, x1, y1]) {
  const middle = (x0 + x1) / 2, span = (x1 - x0) * 0.16, low = y0 + (y1 - y0) * 0.75;
  let best = middle, score = -1;
  for (let a = middle - span; a <= middle + span; a += 0.5) {
    let same = 0;
    for (let y = y0; y <= low; y += 2) for (let x = x0; x <= x1; x += 2) { const m = Math.round(2 * a - x); if (mask[y * w + x] && m >= 0 && m < w && mask[y * w + m]) same++; }
    if (same > score * 1.002) { score = same; best = a; }
  }
  return best;
}
