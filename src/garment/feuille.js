// Tissu d'une tenue importée : la feuille teinte d'après le dessin, et ses changements de couleur.
import { distance, hexToRgb } from '../core/color.js';

const REACH = 120, SURE = 45; // au-delà de cet écart, un point n'est plus de la teinte ; en deçà, il l'est tout à fait

/** À quel point une couleur appartient à une teinte, de 0 à 1, quand d'autres teintes la réclament aussi. */
function share(color, own, others) {
  const near = distance(color, own), away = Math.min(...others.map((o) => distance(color, o)), Infinity);
  return Math.min(1, Math.max(0, (REACH - near) / (REACH - SURE))) * (away === Infinity ? 1 : Math.min(1, (2 * away) / (near + away || 1)));
}

/**
 * Change la couleur d'un tissu en gardant ses ombres, ses motifs et ses traits.
 * @param {Uint8ClampedArray} data image RVBA @param {string[]} tones teintes du dessin @param {{ from: string, to: string }[]} changes
 * @returns {Uint8ClampedArray} une autre image
 */
export function redyed(data, tones, changes) {
  const out = new Uint8ClampedArray(data), all = tones.map(hexToRgb), swaps = changes.map(({ from, to }) => { const own = hexToRgb(from), next = hexToRgb(to); return { own, others: all.filter((t) => distance(t, own) > 1), way: next.map((v, k) => v - own[k]) }; });
  let last = -1, made = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) {
    const code = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    // Un aplat répète la même couleur : on ne la recalcule pas.
    if (code !== last) {
      last = code;
      const color = [data[i], data[i + 1], data[i + 2]];
      made = swaps.reduce((c, { own, others, way }) => { const w = share(color, own, others); return w ? c.map((v, k) => v + way[k] * w) : c; }, color);
    }
    out[i] = made[0]; out[i + 1] = made[1]; out[i + 2] = made[2];
  }
  return out;
}

/** Teintes que le visiteur a changées. @param {{ teintes: { hex: string }[] }} model @param {{ corps: string, second: string }} design couleurs réelles (design.js, `toneOf`) */
export const changesOf = ({ teintes }, { corps, second }) => teintes.slice(0, 2).map(({ hex }, i) => ({ from: hex, to: [corps, second][i] })).filter(({ from, to }) => to !== from);

const kept = new WeakMap(); // dernière teinture de chaque feuille
/** Feuille à peindre pour ces couleurs. @param {{ feuille: HTMLCanvasElement, teintes: object[] }} model @param {{ corps: string, second: string }} design couleurs réelles */
export function sheetFor(model, design) {
  const changes = changesOf(model, design), { feuille, teintes } = model;
  if (!changes.length) return feuille;
  const key = changes.map(({ from, to }) => from + to).join(), before = kept.get(feuille);
  if (before?.key === key) return before.canvas;
  const { width, height } = feuille, canvas = before?.canvas ?? Object.assign(document.createElement('canvas'), { width, height }), source = feuille.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, width, height);
  canvas.getContext('2d').putImageData(new ImageData(redyed(source.data, teintes.map((t) => t.hex), changes), width, height), 0, 0);
  kept.set(feuille, { key, canvas });
  return canvas;
}
