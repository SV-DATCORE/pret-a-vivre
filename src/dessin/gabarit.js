// Le gabarit : jusqu'où va le corps habillé de dessous, dans chaque direction et à chaque hauteur. Un vêtement retaillé ne doit jamais y entrer.
import { armReach } from '../body/surface.js';
import { clamp, lerp } from '../core/sdf.js';

const STEP = 0.012, SECTORS = 48, LOW = 0.02, HIGH = 1.5; // finesse en hauteur et en angle, hauteurs couvertes, en mètres
const ROWS = Math.round((HIGH - LOW) / STEP) + 1, TURN = 2 * Math.PI;

const angleOf = (x, z) => ((Math.atan2(x, z) + TURN) % TURN) / TURN * SECTORS;

/**
 * @param {Float32Array[]} layers points du corps, et du bas porté dessous s'il y en a un
 * @returns {{ axis: (y: number) => number, reach: (x: number, y: number, z: number) => number }} `axis` : profondeur du milieu du corps ;
 *   `reach` : distance du corps à cet axe, dans la direction du point
 */
export function gabarit(...layers) {
  const near = new Float32Array(ROWS).fill(Infinity), far = new Float32Array(ROWS).fill(-Infinity), kept = [];
  for (const points of layers) for (let i = 0; i < points.length; i += 3) {
    const p = [points[i], points[i + 1], points[i + 2]], row = Math.round((p[1] - LOW) / STEP);
    if (row < 0 || row >= ROWS || armReach(p) >= 0) continue;
    kept.push([...p, row]);
    // Les pieds avancent : ils ne disent rien du milieu du corps.
    if (p[1] > 0.14) { near[row] = Math.min(near[row], p[2]); far[row] = Math.max(far[row], p[2]); }
  }
  const middle = Float32Array.from(near, (v, r) => (v < Infinity ? (v + far[r]) / 2 : NaN)), first = middle.find((v) => !Number.isNaN(v)) ?? 0;
  for (let r = 0, last = first; r < ROWS; r++) if (Number.isNaN(middle[r])) middle[r] = last; else last = middle[r];
  const axis = (y) => { const at = clamp((y - LOW) / STEP, 0, ROWS - 1), r = Math.min(ROWS - 2, Math.floor(at)); return lerp(middle[r], middle[r + 1], at - r); };
  const table = new Float32Array(ROWS * SECTORS);
  for (const [x, , z, row] of kept) {
    const dz = z - middle[row], away = Math.hypot(x, dz), s = Math.floor(angleOf(x, dz));
    // Un point déborde un peu sur ses voisins : aucun secteur ne reste vide entre deux points du corps.
    for (const [dr, ds] of [[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0]]) { const r = row + dr; if (r < 0 || r >= ROWS) continue; const k = r * SECTORS + ((s + ds + SECTORS) % SECTORS); table[k] = Math.max(table[k], away); }
  }
  const at = (r, s) => table[r * SECTORS + ((s + SECTORS) % SECTORS)];
  return {
    axis,
    reach(x, y, z) {
      const row = clamp((y - LOW) / STEP, 0, ROWS - 1), r = Math.min(ROWS - 2, Math.floor(row)), turn = angleOf(x, z - axis(y)) - 0.5, s = Math.floor(turn), v = row - r, u = turn - s;
      return lerp(lerp(at(r, s), at(r, s + 1), u), lerp(at(r + 1, s), at(r + 1, s + 1), u), v);
    },
  };
}

const CELL = 0.03;
/**
 * Peau du corps, pour y rabattre un tissu qui en décolle.
 * @param {{ position: Float32Array, normal: Float32Array }} figure @param {(p: number[]) => boolean} [near] partie du corps utile
 * @returns {(p: number[]) => { away: number, normal: number[] } | null} distance à la peau, négative dedans, et direction vers le dehors ; `null` loin du corps
 */
export function skinOf({ position, normal }, near = () => true) {
  const cells = new Map(), key = (x, y, z) => (Math.floor(x / CELL) + 512) * 2 ** 20 + (Math.floor(y / CELL) + 512) * 2 ** 10 + Math.floor(z / CELL) + 512;
  for (let i = 0; i < position.length; i += 3) {
    if (!near([position[i], position[i + 1], position[i + 2]])) continue;
    const k = key(position[i], position[i + 1], position[i + 2]);
    if (cells.has(k)) cells.get(k).push(i); else cells.set(k, [i]);
  }
  return ([x, y, z]) => {
    let best = -1, least = CELL * CELL * 2.25;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) for (const i of cells.get(key(x + a * CELL, y + b * CELL, z + c * CELL)) ?? []) {
      const d = (position[i] - x) ** 2 + (position[i + 1] - y) ** 2 + (position[i + 2] - z) ** 2;
      if (d < least) { least = d; best = i; }
    }
    if (best < 0) return null;
    const n = [normal[best], normal[best + 1], normal[best + 2]], l = Math.hypot(...n) || 1;
    return { away: ((x - position[best]) * n[0] + (y - position[best + 1]) * n[1] + (z - position[best + 2]) * n[2]) / l, normal: n.map((v) => v / l) };
  };
}
