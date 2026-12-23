// Deux tissus l'un sur l'autre : ce que celui du dessus cache de l'autre, et le point sur lequel chaque point du dessus s'appuie.
import { clamp, smoothstep } from '../core/sdf.js';

const CELL = 0.03, REACH = 0.06; // le dessus se cherche jusqu'à six centimètres
const FACES = 0.5; // cosinus entre deux tissus éloignés, en deçà duquel ils ne se recouvrent pas
const BESIDE = 0.02, BELOW = -0.015; // écart de côté toléré, et profondeur dont le dessus peut passer sous l'autre avant d'être repoussé
const FAR = 0.12; // au-delà, un point est loin de tout bord

/** Normales d'un tissu, de longueur 1. @param {ArrayLike<number>} position @param {ArrayLike<number>} tris @returns {Float32Array} */
export function normalsOf(position, tris) {
  const normal = new Float32Array(position.length);
  for (let t = 0; t < tris.length; t += 3) {
    const [a, b, c] = [3 * tris[t], 3 * tris[t + 1], 3 * tris[t + 2]];
    const ux = position[b] - position[a], uy = position[b + 1] - position[a + 1], uz = position[b + 2] - position[a + 2];
    const vx = position[c] - position[a], vy = position[c + 1] - position[a + 1], vz = position[c + 2] - position[a + 2];
    const face = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const i of [a, b, c]) for (let k = 0; k < 3; k++) normal[i + k] += face[k];
  }
  for (let i = 0; i < normal.length; i += 3) {
    const l = Math.hypot(normal[i], normal[i + 1], normal[i + 2]) || 1;
    for (let k = 0; k < 3; k++) normal[i + k] /= l;
  }
  return normal;
}

/** Bords libres d'une pièce cousue, chacun dans l'ordre. @param {Uint32Array} tris @returns {number[][]} */
export function loopsOf(tris) {
  const next = new Map(), seen = new Set();
  for (let t = 0; t < tris.length; t += 3) for (let k = 0; k < 3; k++) seen.add(tris[t + k] * 1e6 + tris[t + ((k + 1) % 3)]);
  for (const key of seen) { const a = Math.floor(key / 1e6), b = key % 1e6; if (!seen.has(b * 1e6 + a)) next.set(a, b); }
  const out = [];
  while (next.size) {
    const loop = []; let at = next.keys().next().value;
    while (next.has(at)) { loop.push(at); const to = next.get(at); next.delete(at); at = to; }
    if (loop.length > 5) out.push(loop);
  }
  return out;
}

/** Distance de chaque point au bord libre le plus proche, le long du tissu, bornée à `FAR`. @returns {Float32Array} */
export function edgeDistance(position, tris) {
  const n = position.length / 3, count = new Map(), near = Array.from({ length: n }, () => []);
  for (let t = 0; t < tris.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = tris[t + k], b = tris[t + ((k + 1) % 3)], key = a < b ? a * n + b : b * n + a, seen = count.get(key) ?? 0;
    count.set(key, seen + 1);
    if (!seen) { near[a].push(b); near[b].push(a); }
  }
  const away = new Float32Array(n).fill(FAR);
  let front = [];
  for (const [key, times] of count) if (times === 1) for (const i of [Math.floor(key / n), key % n]) if (away[i]) { away[i] = 0; front.push(i); }
  while (front.length) {
    const next = [];
    for (const i of front) for (const j of near[i]) {
      const d = away[i] + Math.hypot(position[3 * i] - position[3 * j], position[3 * i + 1] - position[3 * j + 1], position[3 * i + 2] - position[3 * j + 2]);
      if (d < away[j] - 1e-6) { away[j] = d; next.push(j); }
    }
    front = next;
  }
  return away;
}

const cell = (x, y, z) => (Math.floor(x / CELL) + 512) * 1048576 + (Math.floor(y / CELL) + 512) * 1024 + Math.floor(z / CELL) + 512;
function gridOf(position) {
  const grid = new Map();
  for (let i = 0; i < position.length; i += 3) {
    const key = cell(position[i], position[i + 1], position[i + 2]), list = grid.get(key);
    if (list) list.push(i / 3); else grid.set(key, [i / 3]);
  }
  return grid;
}

/** Pour chaque point de `from`, le point de `to` qui lui fait face le long de sa normale, -1 s'il n'y en a pas. `along` borne l'écart dans ce sens. */
function facing(from, normal, to, grid, along, turned, side) {
  const REACH = Math.ceil(Math.max(-along[0], along[1]) / CELL - 1e-9);
  return Int32Array.from({ length: from.length / 3 }, (_, i) => {
    const [x, y, z] = from.subarray(3 * i, 3 * i + 3), [nx, ny, nz] = normal.subarray(3 * i, 3 * i + 3);
    let best = -1, least = Infinity;
    for (let a = -REACH; a <= REACH; a++) for (let b = -REACH; b <= REACH; b++) for (let c = -REACH; c <= REACH; c++) {
      for (const j of grid.get(cell(x + a * CELL, y + b * CELL, z + c * CELL)) ?? []) {
        const dx = to[3 * j] - x, dy = to[3 * j + 1] - y, dz = to[3 * j + 2] - z, d = dx * nx + dy * ny + dz * nz;
        if (d < along[0] || d > along[1]) continue;
        // Loin du mauvais côté, seul un tissu qui regarde du même côté est bien le voisin : sous l'aisselle, ce serait la face intérieure d'une manche.
        if (-side * d > -BELOW && nx * turned[3 * j] + ny * turned[3 * j + 1] + nz * turned[3 * j + 2] < FACES) continue;
        const beside = Math.hypot(dx - nx * d, dy - ny * d, dz - nz * d), cost = beside + Math.abs(d) * 0.3;
        if (beside < BESIDE && cost < least) { least = cost; best = j; }
      }
    }
    return best;
  });
}

/** Point du bord libre de l'autre tissu le plus proche, et sa distance s'il est à moins d'une case ; `FAR` sinon. */
function besideEdge(position, outer, edge) {
  const rims = [...edge].flatMap((d, j) => (d ? [] : [j])), rim = Float32Array.from(rims.flatMap((j) => [...outer.subarray(3 * j, 3 * j + 3)])), grid = gridOf(rim);
  return (i) => {
    const [x, y, z] = position.subarray(3 * i, 3 * i + 3);
    let least = CELL, at = -1;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      for (const j of grid.get(cell(x + a * CELL, y + b * CELL, z + c * CELL)) ?? []) { const d = Math.hypot(rim[3 * j] - x, rim[3 * j + 1] - y, rim[3 * j + 2] - z); if (d < least) { least = d; at = rims[j]; } }
    }
    return at < 0 ? { away: FAR, at } : { away: least, at };
  };
}

const MOST = 0.7; // part des voisins couverts à partir de laquelle un point l'est aussi
/**
 * L'arête d'un pli regarde de côté : rien ne lui fait face, même au milieu d'un tissu couvert. Elle suit alors ses voisins, sans quoi elle traverserait l'ourlet.
 * @param {Float32Array} hidden voir `layered` @param {ArrayLike<number>} tris @returns {Float32Array}
 */
export function mended(hidden, tris) {
  const near = Array.from(hidden, () => new Set());
  for (let t = 0; t < tris.length; t += 3) for (let k = 0; k < 3; k++) [1, 2].forEach((s) => near[tris[t + k]].add(tris[t + ((k + s) % 3)]));
  return hidden.map((d, i) => {
    if (d >= 0) return d;
    const covered = [...near[i]].filter((j) => hidden[j] > 0);
    return covered.length && covered.length >= near[i].size * MOST ? covered.reduce((s, j) => s + hidden[j], 0) / covered.length : d;
  });
}

const SQUEEZE = { reach: 0.075, clear: 0.005, beside: -0.03 }; // ce qu'un haut ample peut dépasser d'une veste, le jour qu'elle garde, et jusqu'où elle le plaque hors de son bord, en mètres
const FLAT = { from: -0.02, passes: 3 }; // près de l'ouverture, le tissu s'aligne sur ses voisins les plus plaqués : une bosse y ressortirait dès que le pan passe dessus
/** Recul dont chaque point peut répondre : le plus faible autour de lui. Une veste qui se fierait au sien entrerait dans le triangle d'à côté. @param {Float32Array} press @param {ArrayLike<number>} tris */
function sure(press, tris) {
  const out = press.slice();
  for (let t = 0; t < tris.length; t += 3) { const least = Math.min(press[tris[t]], press[tris[t + 1]], press[tris[t + 2]]); for (let k = 0; k < 3; k++) out[tris[t + k]] = Math.min(out[tris[t + k]], least); }
  return out;
}

/** Étale un recul sur ses voisins, pour qu'il ne fasse pas de marche : d'abord au plus fort, puis en moyenne. @param {Float32Array} hidden voir `layered` */
function eased(press, hidden, tris) {
  const near = Array.from(press, () => new Set()); for (let t = 0; t < tris.length; t += 3) for (let k = 0; k < 3; k++) [1, 2].forEach((s) => near[tris[t + k]].add(tris[t + ((k + s) % 3)]));
  let out = press;
  for (let pass = 0; pass < FLAT.passes; pass++) { const now = out; out = now.map((v, i) => { let m = v; near[i].forEach((j) => { m = Math.max(m, now[j]); }); return pass ? v + (m - v) * smoothstep(FLAT.from, 0, hidden[i]) : m; }); }
  for (let pass = 0; pass < 3; pass++) { const now = out; out = now.map((v, i) => { let s = v; near[i].forEach((j) => { s += now[j]; }); return s / (near[i].size + 1); }); }
  return out;
}

/**
 * @param {{ position: Float32Array, tris: Uint32Array }} inner tissu du dessous, à sa place au repos
 * @param {{ position: Float32Array, tris: Uint32Array }} outer tissu du dessus
 * @param {{ tight?: boolean }} [how] `tight` : le dessus est une veste, qui plaque un haut plus ample qu'elle
 * @returns {{ hidden: Float32Array, bind: Int32Array, press: Float32Array|null, give: Float32Array|null }} `press` : recul qu'une veste impose à chaque point du dessous, en mètres, et `give` ce sur quoi elle peut compter pour s'approcher ; `hidden` : de combien chaque point du dessous est rentré sous le dessus, en mètres ; s'il se voit, son écart au bord, en négatif ;
 *   `bind` : point du dessous sur lequel chaque point du dessus s'appuie, -1 s'il n'y en a pas
 */
export function layered(inner, outer, { tight = false } = {}) {
  const reach = REACH, below = tight ? -SQUEEZE.reach : BELOW, under = normalsOf(inner.position, inner.tris), over = normalsOf(outer.position, outer.tris), edge = edgeDistance(outer.position, outer.tris);
  const away = besideEdge(inner.position, outer.position, edge);
  const above = facing(inner.position, under, outer.position, gridOf(outer.position), [below, reach], over, 1), beside = Array.from(above, (j, i) => (j < 0 ? away(i) : null));
  const hidden = mended(Float32Array.from(above, (j, i) => (j < 0 ? -beside[i].away : edge[j])), inner.tris);
  // Le jour entre les deux se mesure jusqu'au plan du dessus, et non jusqu'à son point le plus proche, qui est de biais.
  const room = (i, j) => { const [a, b] = [3 * i, 3 * j], P = inner.position, Q = outer.position, dot = (u, p, v, q) => u[p] * v[q] + u[p + 1] * v[q + 1] + u[p + 2] * v[q + 2], turn = dot(under, a, over, b), d = [Q[b] - P[a], Q[b + 1] - P[a + 1], Q[b + 2] - P[a + 2]]; return turn > 0.5 ? dot(d, 0, over, b) / turn : dot(d, 0, under, a); };
  const press = tight ? eased(Float32Array.from(above, (j, i) => { const at = j < 0 ? beside[i].at : j; return at < 0 ? 0 : clamp(SQUEEZE.clear - room(i, at), 0, SQUEEZE.reach) * smoothstep(SQUEEZE.beside, 0, hidden[i]); }), hidden, inner.tris) : null;
  return { hidden, press, give: press && sure(press, inner.tris), bind: facing(outer.position, over, inner.position, gridOf(inner.position), [-reach, -below], under, -1) };
}

const SINK = { full: 0.03, by: 0.014 }; // un tissu couvert recule vers le corps : de 14 mm, une fois rentré de 3 cm
const CHEST = { from: 1.05, to: 1.15, share: 0.35 }; // au-dessus de la taille, le haut touche presque la peau : il ne recule que de cette part
const PARTS = 0.06; // sous la taille, une veste s'ouvre en marchant : ce qui n'est rentré que de cela peut se voir
const chest = (y) => smoothstep(CHEST.from, CHEST.to, y);
/** De combien un point couvert recule vers le corps, en mètres. @param {number} depth rentré de combien, voir `layered` @param {number} y sa hauteur au repos */
export const sinkAt = (depth, y) => smoothstep(0, SINK.full, depth) * SINK.by * (1 - (1 - CHEST.share) * chest(y));
const TUCK = { full: 0.012, by: 0.006 }; // sous son propre col, une veste s'efface : l'épaule la soulève, et un coin de tissu passerait par-dessus
/** De combien une veste s'efface sous son revers, au plus à douze millimètres du bord. @param {Float32Array} hidden voir `layered` */
export const underLapel = (hidden) => hidden.map((d) => smoothstep(0, TUCK.full, d) * TUCK.by);
/** Ce qu'une veste cache encore d'un haut quand elle s'ouvre. @param {Float32Array} hidden voir `layered` @param {ArrayLike<number>} position le haut au repos @returns {Float32Array} */
export const lasting = (hidden, position) => hidden.map((d, i) => d - PARTS * (1 - chest(position[3 * i + 1])));

const BUTTON = 0.0015; // rentré de plus que cela sous un autre tissu, un bouton ne se voit plus, en mètres
/** Boutons qui restent visibles. @param {ArrayLike<number>} buttons trois points par bouton @param {ArrayLike<number>|null} hidden de combien chaque point est rentré, voir `layered` */
export const openButtons = (buttons, hidden) => (hidden ? buttons.filter((_, k) => { const b = k - (k % 3); return Math.max(hidden[buttons[b]], hidden[buttons[b + 1]], hidden[buttons[b + 2]]) <= BUTTON; }) : buttons);

// Sous une veste, le col d'un haut est plaqué contre la nuque : sinon il traverserait celui de la veste. Jamais au-delà : un col montant, déjà tout contre, s'enfoncerait dans le cou.
const NAPE = { push: 0.011, from: -0.012, full: -0.045, clear: 0.005 };
const NECK = { at: 1.575, back: -0.040, lean: [0.335, 0.27], round: 6, slim: 200 }; // nuque du corps de base : son recul à cette hauteur, sa pente dessous puis dessus, sa rondeur et ce qu'elle gagne en montant
/** Recul de la nuque derrière l'axe, à la hauteur `y` et à `x` du milieu. */
const nape = (x, y) => { const up = y - NECK.at; return NECK.back + up * NECK.lean[up > 0 ? 1 : 0] + (NECK.round + NECK.slim * up) * x * x; };
const pressed = new WeakMap();
/**
 * Le col d'un haut, serré dans le dos. La poussée se lit sur le corps de base, dont on connaît la nuque, puis s'ajoute au col à sa place sur la silhouette.
 * @template {{ position: Float32Array }} T @param {T} collar col au repos, sur le corps de base @param {T} [worn] le même sur sa silhouette @returns {T}
 */
export function pressCollar(collar, worn = collar) {
  const push = pressed.get(collar.position) ?? collar.position.map((v, k, p) => (k % 3 === 2 ? Math.min(NAPE.push * smoothstep(NAPE.from, NAPE.full, v) * smoothstep(1.44, 1.47, p[k - 1]), Math.max(0, nape(p[k - 2], p[k - 1]) - NAPE.clear - v)) : 0));
  pressed.set(collar.position, push);
  return { ...worn, position: worn.position.map((v, k) => v + push[k]) };
}
