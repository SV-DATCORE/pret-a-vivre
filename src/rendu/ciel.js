// Carte de tirage du panorama : les rayons visent d'abord les fenêtres et les lampes, là où la lumière se trouve.
export const CELLS = [128, 64];

const luminance = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/**
 * Table d'alias (méthode de Vose) : un tirage de case en une seule lecture.
 * @param {{ width: number, height: number, pixel: (i: number) => number }} sky `pixel` lit le i-ème nombre RVBA
 * @returns {Float32Array} par case : seuil, case de rechange, densité, densité de la rechange. Densités par rapport à un tirage uniforme en uv.
 */
export function chart({ width, height, pixel }, [w, h] = CELLS) {
  const share = new Float64Array(w * h);
  for (let y = 0; y < height; y++) {
    const row = Math.min(h - 1, Math.floor((y / height) * h)) * w, area = Math.cos(((y + 0.5) / height - 0.5) * Math.PI);
    for (let x = 0; x < width; x++) { const o = 4 * (y * width + x); share[row + Math.min(w - 1, Math.floor((x / width) * w))] += luminance(pixel(o), pixel(o + 1), pixel(o + 2)) * area; }
  }
  // Un fond de tirage uniforme : aucune direction n'est oubliée, même noire dans la carte.
  const total = share.reduce((a, b) => a + b, 0) || 1, floor = 0.08, density = share.map((s) => (1 - floor) * (s / total) * w * h + floor);
  const left = Float64Array.from(density), out = new Float32Array(4 * w * h), low = [], high = [];
  left.forEach((d, i) => (d < 1 ? low : high).push(i));
  const put = (i, q, other) => out.set([q, other, density[i], density[other]], 4 * i);
  while (low.length && high.length) {
    const i = low.pop(), j = high[high.length - 1];
    put(i, left[i], j);
    left[j] -= 1 - left[i];
    if (left[j] < 1) { high.pop(); low.push(j); }
  }
  [...low, ...high].forEach((i) => put(i, 1, i));
  return out;
}
