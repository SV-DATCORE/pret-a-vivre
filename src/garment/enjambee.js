// L'enjambée : une jupe entoure les deux jambes à la fois. Quand elles s'écartent, le tissu se tend de l'une à l'autre au lieu de les laisser passer.
import { HITS } from '../body/skeleton.js';

const ANGLES = 48, STEP = 0.04; // directions autour du corps, et hauteur d'une rangée, en mètres
const HIGH = 0.99, FADE = 0.07; // au-dessus, le bassin tient la jupe ; juste dessous, la poussée des jambes naît peu à peu, et elle est entière au pli de l'aine
const SLICES = [-0.8, -0.4, 0, 0.4, 0.8]; // une jambe penchée se coupe en ellipse : on l'approche par plusieurs cercles
const OWN = 0.15; // la jupe ne compte que pour ce rayon : au-delà, une traîne étalée tendrait un contour bien trop large
const STRIDE = 0.04; // avancée d'une jambe à partir de laquelle plus aucun débord n'est toléré, en mètres
const [ALONE, HUNG, WRAPPED] = [0, 1, 2]; // ce qui tient un point : la jambe seule, le bord du bas dont il pend, ou le bas lui-même
const SLANT = 4; // rangées dont l'ourlet d'un short peut pencher quand la jambe avance
const NONE = -10; // rangée où le bas porté dessous ne descend pas
const GAP = 0.014; // épaisseur laissée entre la pièce et le pantalon qu'elle couvre, en mètres
const AHEAD = { from: -0.1, over: 0.12, less: 0.4 }; // un soulier pousse la jupe tant qu'il est derrière le corps, talon levé ; devant, sa portée s'annule : la pointe passe sous l'ourlet
const FOLD = 4; // un pli s'étend sur autant de directions de part et d'autre
const LEGS = HITS.cuisses | HITS.mollets | HITS.pieds, TURN = 2 * Math.PI;
const COS = Float64Array.from({ length: ANGLES }, (_, k) => Math.cos((TURN * k) / ANGLES)), SIN = Float64Array.from({ length: ANGLES }, (_, k) => Math.sin((TURN * k) / ANGLES));

/** Portée des jambes dans chaque direction, à la hauteur `y` : `reach[k]` grandit si une jambe va plus loin. */
function widen(reach, legs, y, back) {
  for (const c of legs) {
    const r = Math.max(c.ra, c.rb);
    for (const s of SLICES) {
      const t = Math.min(1, Math.max(0, (y + s * r - c.ay) / (c.by || -1e-6))), wide = c.ra + (c.rb - c.ra) * t, off = y - c.ay - c.by * t, left = wide * wide - off * off;
      if (left <= 0) continue;
      const x = c.ax + c.bx * t, z = c.az + c.bz * t - back, round = Math.sqrt(left) - (c.group === HITS.pieds ? AHEAD.less * Math.min(1, Math.max(0, (z - AHEAD.from) / AHEAD.over)) : 0);
      for (let k = 0; k < ANGLES; k++) reach[k] = Math.max(reach[k], x * COS[k] + z * SIN[k] + round);
    }
  }
}

/** Contour tendu autour de ce que `reach` décrit : distance à l'axe dans chaque direction. */
function taut(reach, out, row) {
  for (let k = 0; k < ANGLES; k++) {
    let least = reach[k];
    for (let d = 1; d < ANGLES / 4; d++) least = Math.min(least, reach[(k + d) % ANGLES] / COS[d], reach[(k - d + ANGLES) % ANGLES] / COS[d]);
    out[row * ANGLES + k] = least;
  }
}

// Une jambe vue depuis le bassin au repos. `h` : matrice du bassin, colonnes à la suite, sans changement d'échelle.
const seen = (c, h) => {
  const x = c.ax - h[12], y = c.ay - h[13], z = c.az - h[14];
  return { group: c.group, ra: c.ra, rb: c.rb,
    ax: x * h[0] + y * h[1] + z * h[2], ay: x * h[4] + y * h[5] + z * h[6], az: x * h[8] + y * h[9] + z * h[10],
    bx: c.bx * h[0] + c.by * h[1] + c.bz * h[2], by: c.bx * h[4] + c.by * h[5] + c.bz * h[6], bz: c.bx * h[8] + c.by * h[9] + c.bz * h[10] };
};
const GRAIN = 0.028, SPARE = 0.08; // un point gardé tous les trois centimètres environ, et ce qu'on lit au-dessus et au-dessous de la pièce, en mètres
/**
 * Quelques points d'un bas cousu au corps, assez pour que la pièce portée dessus en fasse le tour.
 * @param {{ position: ArrayLike<number>, skinIndex: ArrayLike<number>, skinWeight: ArrayLike<number> }} part poids en parts de 1 ou de 255 @param {ArrayLike<number>} over la pièce du dessus, au repos
 * @returns {{ rest: Float32Array, skinIndex: Uint8Array, skinWeight: Float32Array, pos: Float32Array, hangs: boolean }} `pos` : leur place du moment, tenue par la pièce ; `hangs` : ce bas s'arrête plus haut qu'elle
 */
export function sampled({ position, skinIndex, skinWeight }, over) {
  const lowest = (list) => { let y = Infinity; for (let p = 1; p < list.length; p += 3) y = Math.min(y, list[p]); return y; }, low = lowest(over);
  const seen = new Set(), kept = [];
  for (let i = 0; i < position.length / 3; i++) {
    const [x, y, z] = [position[3 * i], position[3 * i + 1], position[3 * i + 2]], key = [x, y, z].map((v) => Math.round(v / GRAIN)).join();
    if (y < low - SPARE || y > HIGH + SPARE || seen.has(key)) continue;
    seen.add(key); kept.push(i);
  }
  const four = (list) => kept.flatMap((i) => [0, 1, 2, 3].map((k) => list[4 * i + k])), share = four(skinWeight), unit = Math.max(1, ...share.slice(0, 4)) > 1 ? 1 / 255 : 1;
  const rest = Float32Array.from(kept.flatMap((i) => [0, 1, 2].map((k) => position[3 * i + k])));
  return { rest, skinIndex: Uint8Array.from(four(skinIndex)), skinWeight: Float32Array.from(share, (v) => v * unit), pos: rest.slice(), hangs: lowest(position) > low };
}

/**
 * @param {Float32Array} position jupe au repos @param {object[]} bodies volumes du corps au repos (voir `resting`, body/volumes.js) @param {ArrayLike<number>|null} [groups] zones que chaque point heurte
 * @returns {{ out: Float32Array, clear: (goal: Float32Array, hips: ArrayLike<number>, colliders: object[], cloth?: { pos: Float32Array } | null) => void }}
 *   `room` : recul encore permis à chaque point dans ce sens, en mètres
 *   `out` : direction dans laquelle une jambe pousse chaque point, nulle s'il est libre ; le tissu ne revient pas en deçà de sa place dans ce sens
 */
export function createStride(position, bodies, groups = null) {
  const n = position.length / 3;
  let low = Infinity, back = 0, count = 0;
  for (let i = 0; i < n; i++) { low = Math.min(low, position[3 * i + 1]); if (position[3 * i + 1] > HIGH) { back += position[3 * i + 2]; count++; } }
  back /= count || 1; // l'axe passe au milieu du bassin
  const rows = Math.max(2, Math.ceil((HIGH - low) / STEP) + 1), heightOf = (row) => low + row * STEP, moves = [];
  const inner = new Float64Array(rows * ANGLES).fill(Infinity), column = new Uint8Array(n), beside = new Float32Array(n), line = new Uint8Array(n), above = new Float32Array(n), cos = new Float32Array(n), sin = new Float32Array(n), far = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = position[3 * i], y = position[3 * i + 1], z = position[3 * i + 2] - back;
    if (y >= HIGH || (groups && !(groups[i] & LEGS))) continue; // une manche pend à côté des jambes, elle ne les entoure pas
    const a = (((Math.atan2(z, x) / TURN) * ANGLES) + ANGLES) % ANGLES, r = (y - low) / STEP;
    moves.push(i); far[i] = Math.hypot(x, z); cos[i] = x / far[i]; sin[i] = z / far[i];
    column[i] = Math.floor(a) % ANGLES; beside[i] = a % 1; line[i] = Math.min(rows - 2, Math.floor(r)); above[i] = Math.min(1, r - line[i]);
    const at = Math.min(rows - 1, Math.round(r)) * ANGLES + (Math.round(a) % ANGLES);
    inner[at] = Math.min(inner[at], far[i]);
  }
  // Portée de la jupe elle-même : le fond de ses plis, pour que la jambe les repousse aussi.
  const hollow = (row, k) => {
    let least = Infinity;
    for (let a = Math.max(0, row - 1); a <= Math.min(rows - 1, row + 1); a++) for (let b = k - FOLD; b <= k + FOLD; b++) least = Math.min(least, inner[a * ANGLES + ((b + ANGLES) % ANGLES)]);
    return Math.min(least, OWN);
  };
  const own = Float64Array.from({ length: rows * ANGLES }, (_, i) => {
    let most = 0;
    for (let j = 0; j < ANGLES; j++) { const r = hollow(Math.floor(i / ANGLES), j); if (r > 0) most = Math.max(most, r * COS[(j - (i % ANGLES) + ANGLES) % ANGLES]); }
    return most;
  });
  const reach = new Float64Array(ANGLES), around = new Float64Array(rows * ANGLES);
  const measure = (legs) => { for (let row = 0; row < rows; row++) { reach.set(own.subarray(row * ANGLES, (row + 1) * ANGLES)); widen(reach, legs, heightOf(row), back); taut(reach, around, row); } };
  const needed = (i) => {
    const a = line[i] * ANGLES, b = a + ANGLES, k = column[i], l = (k + 1) % ANGLES, u = beside[i], v = above[i];
    return (around[a + k] * (1 - u) + around[a + l] * u) * (1 - v) + (around[b + k] * (1 - u) + around[b + l] * u) * v;
  };
  const isLeg = bodies.map((c) => Boolean(c.group & LEGS));
  measure(bodies.filter((_, i) => isLeg[i]));
  // Au repos, les volumes débordent un peu du vrai corps : on tolère ce débord là où la jambe n'a pas bougé, et plus du tout quand elle avance.
  const still = new Float32Array(n);
  for (const i of moves) still[i] = needed(i);
  const allowed = (i, reached) => Math.max(0, still[i] - far[i]) * (1 - Math.min(1, Math.max(0, reached - still[i]) / STRIDE));

  const out = new Float32Array(position.length), room = new Float32Array(n), under = new Float64Array(rows * ANGLES);
  let hung = 0; // rangées, depuis le bas, où la jambe compte encore : l'ourlet d'un short y penche, ou n'y descend pas
  /** Contour tendu du bas porté dessous (`cloth`), rangée par rangée : sa portée dans chaque direction, vue du bassin au repos. */
  const outline = ({ pos, hangs = false }, h) => {
    under.fill(NONE); hung = 0;
    for (let p = 0; p < pos.length; p += 3) {
      const x = pos[p] - h[12], y = pos[p + 1] - h[13], z = pos[p + 2] - h[14], r = (x * h[4] + y * h[5] + z * h[6] - low) / STEP;
      if (r <= -1 || r >= rows) continue;
      const side = x * h[0] + y * h[1] + z * h[2], deep = x * h[8] + y * h[9] + z * h[10] - back, a = Math.max(0, Math.floor(r)) * ANGLES, b = Math.min(rows - 1, Math.ceil(r)) * ANGLES;
      for (let k = 0; k < ANGLES; k++) { const far = side * COS[k] + deep * SIN[k] + GAP; if (far > under[a + k]) under[a + k] = far; if (far > under[b + k]) under[b + k] = far; }
    }
    if (!hangs) return;
    // Sous l'ourlet d'un short, la pièce pend de là où il est le plus large : elle ne revient pas contre la jambe. L'ourlet penche avec elle : on part d'un peu plus haut.
    let last = 0; while (last < rows && under[last * ANGLES] === NONE) last++;
    if (last === rows) return;
    hung = Math.min(rows - 1, last + SLANT);
    for (let row = Math.min(rows - 2, last + SLANT); row >= 0; row--) for (let k = row * ANGLES; k < (row + 1) * ANGLES; k++) under[k] = Math.max(under[k], under[k + ANGLES]);
  };
  /** Pousse un point hors de ce contour en l'éloignant du bassin, sans quoi deux voisins sortiraient de part et d'autre du pas ; puis l'empêche d'y rentrer. Rend `ALONE` si le bas ne descend pas jusque-là, `HUNG` si la pièce en pend : la jambe, dessous, compte encore. */
  const wrap = (goal, i, h) => {
    const p = 3 * i, x = goal[p] - h[12], y = goal[p + 1] - h[13], z = goal[p + 2] - h[14];
    const r = Math.min(rows - 1.001, Math.max(0, (x * h[4] + y * h[5] + z * h[6] - low) / STEP)), a = Math.floor(r) * ANGLES, b = a + ANGLES, v = r % 1;
    if (under[a] === NONE || under[b] === NONE) return ALONE;
    const side = x * h[0] + y * h[1] + z * h[2], deep = x * h[8] + y * h[9] + z * h[10] - back;
    const far = Math.hypot(side, deep) || 1e-6, c = side / far, e = deep / far;
    let edge = Infinity, at = 0, lean = 1;
    for (let k = 0; k < ANGLES; k++) {
      const facing = c * COS[k] + e * SIN[k];
      if (facing < 0.05) continue;
      const until = (under[a + k] * (1 - v) + under[b + k] * v) / facing;
      if (until < edge) { edge = until; at = k; lean = facing; }
    }
    out[p] = COS[at] * h[0] + SIN[at] * h[8]; out[p + 1] = COS[at] * h[1] + SIN[at] * h[9]; out[p + 2] = COS[at] * h[2] + SIN[at] * h[10];
    room[i] = Math.max(0, far - edge) * lean;
    const push = Math.max(0, edge - far);
    goal[p] += (c * h[0] + e * h[8]) * push; goal[p + 1] += (c * h[1] + e * h[9]) * push; goal[p + 2] += (c * h[2] + e * h[10]) * push;
    return r >= hung ? WRAPPED : HUNG;
  };
  return {
    out, room,
    /** Écarte des jambes la place visée par chaque point. `hips` : matrice qui mène du corps au repos au bassin du moment ; `cloth` : bas souple porté dessous, que la pièce entoure à la place des jambes. */
    clear(goal, hips, colliders, cloth = null) {
      if (cloth) outline(cloth, hips);
      measure(colliders.filter((_, i) => isLeg[i]).map((c) => seen(c, hips)));
      const ox = hips[8] * back + hips[12], oy = hips[9] * back + hips[13], oz = hips[10] * back + hips[14];
      for (const i of moves) {
        const held = cloth ? wrap(goal, i, hips) : ALONE;
        if (held === WRAPPED) continue;
        if (held === ALONE) room[i] = 0;
        const p = 3 * i, dx = cos[i] * hips[0] + sin[i] * hips[8], dy = cos[i] * hips[1] + sin[i] * hips[9], dz = cos[i] * hips[2] + sin[i] * hips[10];
        const reached = needed(i);
        let short = reached - allowed(i, reached) - (goal[p] - ox) * dx - (goal[p + 1] - oy) * dy - (goal[p + 2] - oz) * dz;
        if (short > 0) {
          short *= Math.min(1, (HIGH - (low + (line[i] + above[i]) * STEP)) / FADE);
          goal[p] += dx * short; goal[p + 1] += dy * short; goal[p + 2] += dz * short;
          out[p] = dx; out[p + 1] = dy; out[p + 2] = dz; room[i] = 0;
        } else if (held === ALONE) out[p] = out[p + 1] = out[p + 2] = 0;
      }
    },
  };
}
