// Dessins d'essai, tracés à la main en unités de papier (100 de large, 140 de haut) puis peints pixel par pixel.
const mirror = (half) => [...half, ...half.slice().reverse().map(([x, y]) => [100 - x, y])];

/** Contours fermés ; la moitié gauche suffit, l'autre est son reflet. */
export const SHAPES = {
  // Robe à épaules, encolure en V, taille marquée, jupe trapèze.
  epaules: mirror([[50, 34], [43, 20], [34, 23], [37, 34], [35, 42], [39.5, 56], [24, 118]]),
  // Bustier à décolleté en cœur, jupe large.
  bustier: mirror([[50, 28], [44, 24], [34, 27], [37.5, 44], [12, 104], [30, 108]]),
  // T-shirt posé à plat, manches courtes écartées.
  tshirt: mirror([[50, 27], [42, 22], [32, 25], [12, 42], [19, 51], [32, 42], [32.5, 88]]),
  // Robe à manches longues, bras le long du corps, taille à peine marquée.
  manches: mirror([[50, 25], [44, 20], [35, 23], [24, 70], [29, 72], [36.5, 40], [38.5, 54], [30, 122]]),
};
/** Repères attendus, à la même échelle. */
export const EXPECTED = {
  epaules: { type: 'robe', bustier: false, manches: false, pins: { encolureG: [43, 20], epauleG: [34, 23], tailleG: [39.5, 56], basG: [24, 118], creux: [50, 34] } },
  bustier: { type: 'robe', bustier: true, manches: false, pins: { tailleG: [37.5, 44], basG: [12, 104], creux: [50, 28] } },
  tshirt: { type: 'haut', bustier: false, manches: true, pins: { encolureG: [42, 22], aisselleG: [32, 42], poignetG: [15.5, 46.5], basG: [32.5, 88] } },
  manches: { type: 'robe', bustier: false, manches: true, pins: { encolureG: [44, 20], aisselleG: [36.5, 40], poignetG: [26.5, 71], tailleG: [38.5, 54], basG: [30, 122] } },
};

export const STROKE = 0.7, SCALE = 3, WIDE = 100 * SCALE, HIGH = 140 * SCALE;
// Ligne par ligne : entre deux croisements du contour, on est dedans.
function filled(shape, stroke) {
  const mask = new Uint8Array(WIDE * HIGH), edges = shape.map((a, i) => [a, shape[(i + 1) % shape.length]]), middle = (i) => (i + 0.5) / SCALE;
  for (let r = 0; r < HIGH; r++) {
    const y = middle(r), cuts = edges.filter(([a, b]) => (a[1] > y) !== (b[1] > y)).map(([a, b]) => ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]).sort((p, q) => p - q);
    for (let k = 0; k + 1 < cuts.length; k += 2) for (let c = Math.max(0, Math.ceil(cuts[k] * SCALE - 0.5)); c < WIDE && middle(c) < cuts[k + 1]; c++) mask[r * WIDE + c] = 1;
  }
  const line = new Uint8Array(WIDE * HIGH);
  if (stroke) for (const [[ax, ay], [bx, by]] of edges) {
    const [x0, x1, y0, y1] = [Math.min(ax, bx) - stroke, Math.max(ax, bx) + stroke, Math.min(ay, by) - stroke, Math.max(ay, by) + stroke].map((v) => Math.round(v * SCALE)), long = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
    for (let r = Math.max(0, y0); r <= Math.min(HIGH - 1, y1); r++) for (let c = Math.max(0, x0); c <= Math.min(WIDE - 1, x1); c++) {
      const x = middle(c), y = middle(r), t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long));
      if (Math.hypot(ax + (bx - ax) * t - x, ay + (by - ay) * t - y) < stroke) line[r * WIDE + c] = 1;
    }
  }
  return { mask, line };
}

/** Masque exact d'une forme ; `stroke` : demi-largeur du trait qui en fait le tour, et qui déborde. */
export const maskOf = (shape, stroke = 0) => { const { mask, line } = filled(shape, stroke); return mask.map((v, i) => v | line[i]); };

/**
 * Image RVBA d'un dessin. `fill` : couleur du tissu, `null` pour un dessin au trait ; `ink` : trait, `null` sans trait ;
 * `paper(x, y)` : couleur du papier ; `gap(x, y)` : endroits où le trait s'interrompt.
 */
export function drawn(shape, { fill = [180, 30, 45], ink = [25, 22, 30], paper = () => [250, 249, 246], gap = () => false, stroke = STROKE } = {}) {
  const data = new Uint8ClampedArray(WIDE * HIGH * 4), { mask, line: edge } = filled(shape, ink ? stroke : 0);
  for (let i = 0; i < WIDE * HIGH; i++) {
    const x = ((i % WIDE) + 0.5) / SCALE, y = (Math.floor(i / WIDE) + 0.5) / SCALE, line = edge[i] && !gap(x, y);
    data.set([...(line ? ink : fill && mask[i] ? fill : paper(x, y)), 255], i * 4);
  }
  return data;
}
