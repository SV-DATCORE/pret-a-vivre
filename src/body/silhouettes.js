// Les silhouettes du mannequin. Le corps de base est celui sur lequel tout est cousu ; les autres le déplacent point par point
// (tools/mannequin/silhouettes.py) et tout ce qui est porté suit ce déplacement.
import measures from '../assets/silhouettes/mesures.json';
import { WAIST } from '../garment/models.js';
import { smoothstep } from '../core/sdf.js';
import { attached, cleared, createField, eased, girdle, gridOf, meshNormals, relaxed, soleShare, welded } from './deplacement.js';
import { BONES, BONE_INDEX, HITS, restPos } from './skeleton.js';

const FINE = 1e-5; // pas des déplacements, en mètres : même valeur dans tools/mannequin/silhouettes.py
const BAND = 0.05, TRUNK = 0.26, BELT = 0.045, RIM = 0.02; // ligne de taille tenue à plat sur cette hauteur, demi-largeur du buste, demi-hauteur d'une ceinture avec sa boucle, puis de son cuir
const TIPS = 0.1, FOLDS = 30; // les pointes d'un col descendent d'autant sous l'encolure ; passes de lissage de ses plis
const SMOOTH = 8, EASE = 120, NECK = [1.38, 1.44]; // passes de lissage du déplacement sur un vêtement, puis le long du tissu d'un haut ; au-dessus, il reste raccordé au col

/** Du plus proche du corps de base au plus éloigné, femmes puis hommes. `measures` en centimètres. */
export const SILHOUETTES = [
  { id: 'elancee', label: 'Élancée', kind: 'femme' }, { id: 'naturelle', label: 'Naturelle', kind: 'femme' }, { id: 'sablier', label: 'Sablier', kind: 'femme' },
  { id: 'ronde', label: 'Ronde', kind: 'femme' }, { id: 'athletique', label: 'Athlétique', kind: 'femme' },
  { id: 'elance', label: 'Élancé', kind: 'homme' }, { id: 'classique', label: 'Classique', kind: 'homme' }, { id: 'muscle', label: 'Musclé', kind: 'homme' }, { id: 'costaud', label: 'Costaud', kind: 'homme' },
].map((s) => ({ ...s, measures: measures[s.id] }));
export const BASE = SILHOUETTES[0].id;

const same = (v) => v;
/** Le corps de base : rien ne bouge. */
export const PLAIN = { id: BASE, open: 0, apart: 0, hand: 1, joint: restPos, sole: same, near: same, geo: same, worn: same, fitted: () => null, clothe: ({ position }) => position, volumes: same };

const add = (position, shift) => position.map((v, i) => v + shift[i]);
const sub = (a, b) => a.map((v, k) => v - b[k]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const at = (array, i) => [array[3 * i], array[3 * i + 1], array[3 * i + 2]];

/** Normales d'une pièce déplacée : la forme tourne, le relief déjà présent dans les normales reste. */
function turned({ position, normal, index }, moved) {
  const before = meshNormals(position, index), after = meshNormals(moved, index), out = normal.map((v, i) => v + after[i] - before[i]);
  for (let i = 0; i < out.length; i += 3) { const l = Math.hypot(out[i], out[i + 1], out[i + 2]) || 1; for (let k = 0; k < 3; k++) out[i + k] /= l; }
  return out;
}

/** Résout A·x = b, A symétrique positive. */
function solve(A, b) {
  const m = A.map((row, i) => [...row, b[i]]), n = b.length;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const f = m[j][i] / m[i][i]; for (let k = i; k <= n; k++) m[j][k] -= f * m[i][k]; }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) x[i] = (m[i][n] - m[i].reduce((s, v, k) => (k > i && k < n ? s + v * x[k] : s), 0)) / m[i][i];
  return x;
}

const SLICE = 0.022, AROUND = 0.045, FIRM = 0.2;
/**
 * Bout d'une capsule sur le nouveau corps : de combien il se déplace, et de combien son rayon grandit.
 * On cherche le cercle qui suit le mieux la peau de cette tranche.
 */
function refit({ position, normal }, shift, center, axis, radius) {
  const seen = [];
  for (let i = 0; i < position.length / 3; i++) {
    const v = sub(at(position, i), center), t = dot(v, axis);
    if (Math.abs(t) > SLICE) continue;
    const out = v.map((c, k) => c - axis[k] * t), l = Math.hypot(...out);
    if (l < 1e-4 || l > radius + AROUND) continue;
    const u = out.map((c) => c / l);
    if (dot(u, at(normal, i)) > 0.3) seen.push({ u, d: at(shift, i) });
  }
  if (seen.length < 8) return null;
  const mean = [0, 1, 2].map((k) => seen.reduce((s, { d }) => s + d[k], 0) / seen.length), A = Array.from({ length: 4 }, (_, i) => Array.from({ length: 4 }, (_, j) => (i === j && i < 3 ? FIRM * seen.length : 0))), b = [0, 0, 0, 0];
  for (const { u, d } of seen) { const row = [...u, 1], v = dot(u, sub(d, mean)); for (let i = 0; i < 4; i++) { b[i] += row[i] * v; for (let j = 0; j < 4; j++) A[i][j] += row[i] * row[j]; } }
  const [x, y, z, grow] = solve(A, b), bulges = seen.map(({ u, d }) => dot(u, sub(d, mean)) - dot(u, [x, y, z])).sort((p, q) => p - q);
  // `bulge` : la même croissance, mesurée au muscle le plus saillant.
  return { move: [mean[0] + x, mean[1] + y, mean[2] + z], grow, bulge: bulges.at(-1) };
}

/**
 * Une silhouette, prête à habiller.
 * @param {string} id
 * @param {{ body: { figure: object, hands: object }, bottoms: Record<string, object>, garments?: Record<string, object> }} geo contenu de geometrie.bin. Une pièce chargée plus tard s'y range avant d'être portée, et garde son tableau `position`.
 * @param {{ shift: Int16Array, joints: Record<string, number[]>, foot: number, hand: number, open: number, apart: number, points: number }} file fichier de la silhouette, lu par `parseGeometry`
 */
export function createSilhouette(id, geo, file) {
  const { figure, hands, ...others } = geo.body, count = figure.position.length / 3;
  if (file.points !== count || file.shift.length !== 3 * count) throw new Error(`La silhouette « ${id} » ne correspond plus au mannequin : relancer « npm run silhouettes ».`);
  // `parseGeometry` rend les petites listes comme des objets.
  const joints = Object.fromEntries(Object.entries(file.joints).map(([name, p]) => [name, Object.values(p)]));
  const shift = Float32Array.from(file.shift, (v) => v * FINE), joint = (name) => joints[name], move = (name) => sub(joint(name), restPos(name));
  const field = createField(figure, shift), wornFigure = { ...figure, position: add(figure.position, shift) };
  wornFigure.normal = turned(figure, wornFigure.position);
  const before = { ...figure, grid: gridOf(figure.position) }, after = { ...wornFigure, grid: gridOf(wornFigure.position) };

  // Pieds et mains gardent leur forme : ils grandissent d'un bloc, autour de la cheville au sol et du poignet.
  const ankle = restPos('footL'), wrist = restPos('handL'), foot = move('footL'), palm = move('handL');
  const soleMove = ([x, y, z]) => { const side = x < 0 ? -1 : 1, k = file.foot - 1; return [side * ((side * x - ankle[0]) * k + foot[0]), y * k, (z - ankle[2]) * k + foot[2]]; };
  const handShift = hands.position.map((v, i) => { const k = i % 3, side = hands.position[i - k] < 0 && k === 0 ? -1 : 1; return side * ((side * v - wrist[k]) * (file.hand - 1) + palm[k]); });

  // Hauteur dont monte la taille, en moyenne sur tout le tour : une ceinture et un ourlet rentré restent horizontaux.
  const waist = Float32Array.from({ length: 3 * 32 }, (_, i) => { const a = (Math.floor(i / 3) / 32) * 2 * Math.PI; return [Math.sin(a) * 0.14, WAIST, Math.cos(a) * 0.11][i % 3]; }), outward = waist.map((v, i) => (i % 3 === 1 ? 0 : v / Math.hypot(waist[i - (i % 3)], waist[i - (i % 3) + 2])));
  const lift = field(waist, outward).reduce((s, v, i) => (i % 3 === 1 ? s + v / 32 : s), 0);

  /** Déplacement de points portés, du sol à la tête. */
  const shiftOf = (position, normal) => {
    const out = field(position, normal, (i) => position[3 * i + 1] > 0.1);
    for (let i = 0; i < position.length; i += 3) {
      if (Math.abs(position[i]) < TRUNK) { const flat = Math.exp(-(((position[i + 1] - WAIST) / BAND) ** 2)); out[i + 1] += (lift - out[i + 1]) * flat; }
      const share = soleShare(position[i + 1]);
      if (share > 0) soleMove([position[i], position[i + 1], position[i + 2]]).forEach((v, k) => { out[i + k] = out[i + k] * (1 - share) + v * share; });
    }
    return out;
  };
  // Un vêtement : même suivi, lissé sur sa surface coutures fermées, puis tenu hors du nouveau corps.
  const tailored = (position, index, ease = 0) => {
    const own = welded(position), sewn = index.map((i) => own[i]), normal = meshNormals(position, sewn);
    const near = relaxed(shiftOf(position, normal), sewn, SMOOTH), share = (i) => 1 - smoothstep(...NECK, position[3 * i + 1]);
    const moves = cleared(position, normal, ease ? eased(near, normal, sewn, ease, share) : near, before, after);
    return moves.map((_, i) => moves[3 * own[Math.floor(i / 3)] + (i % 3)]);
  };

  const known = new WeakMap(), once = (key, make) => { if (!known.has(key)) known.set(key, make()); return known.get(key); };
  known.set(figure.position, shift); known.set(hands.position, handShift);
  // Chaque bas est ajusté à sa première demande : `geo.bottoms` et `geo.garments` peuvent recevoir des pièces après le démarrage.
  const fittedBottom = (part) => ({ ...part, shift: once(part.position, () => tailored(part.position, part.index)) });
  const bottoms = () => Object.fromEntries(Object.entries(geo.bottoms).map(([name, part]) => [name, fittedBottom(part)]));
  // Encolure d'un haut, une fois cousu.
  const neckline = ({ position, simTris }) => {
    const moves = once(position, () => tailored(position, simTris, EASE)), high = Array.from({ length: position.length / 3 }, (_, i) => i).filter((i) => position[3 * i + 1] > NECK[0] - TIPS);
    const pick = (array) => Float32Array.from(high.flatMap((i) => [array[3 * i], array[3 * i + 1], array[3 * i + 2]]));
    return { position: pick(position), shift: pick(moves) };
  };
  const partShift = (part) => {
    if (part.shift) return part.shift;
    const bottom = Object.values(geo.bottoms).find(({ position }) => position === part.position);
    if (bottom) return fittedBottom(bottom).shift;
    const top = Object.values(geo.garments ?? {}).find((g) => g.collar?.position === part.position);
    if (top) return once(part.position, () => {
      const { position, index, normal = meshNormals(position, index) } = part, own = welded(position);
      const moves = attached(position, relaxed(shiftOf(position, normal), index.map((i) => own[i]), FOLDS), neckline(top));
      return moves.map((_, i) => moves[3 * own[Math.floor(i / 3)] + (i % 3)]);
    });
    // Ce qui tient tout entier à la taille est une ceinture : elle bouge comme un anneau.
    const belt = part.position.every((v, i) => i % 3 !== 1 || Math.abs(v - WAIST) < BELT);
    return once(part.position, () => (belt ? once(girdle, () => girdle(fittedBottom(geo.bottoms.trousers), WAIST, RIM))(part.position) : shiftOf(part.position, part.normal ?? meshNormals(part.position, part.index))));
  };

  return {
    id, open: file.open, apart: file.apart, hand: file.hand, joint,
    /** Un point du pied ou de la chaussure. @param {number[]} p */
    sole: (p) => p.map((v, k) => v + soleMove(p)[k]),
    /** Un point de la peau. @param {number[]} p @param {number[]} normal */
    near: (p, normal) => { const d = shiftOf(p, normal); return p.map((v, k) => v + d[k]); },
    /** Le corps et les bas, chacun avec son déplacement (`shift`) : il suit les triangles qu'on en garde. */
    geo: (source) => (source === geo ? { ...geo, body: { ...others, figure: { ...figure, shift }, hands: { ...hands, shift: handShift } }, bottoms: bottoms() } : source),
    /** Une pièce à sa place sur ce corps. */
    worn(part) {
      if (part.position === figure.position) return wornFigure;
      const moves = partShift(part), { shift: _, ...rest } = part, position = add(part.position, moves);
      return { ...rest, position, ...(part.normal && { normal: turned(part, position) }) };
    },
    /** Déplacement d'un haut cousu, point simulé par point simulé. @param {{ position: Float32Array, simTris: Uint32Array }} sewn */
    fitted: ({ position, simTris }) => once(position, () => tailored(position, simTris, EASE)),
    clothe({ position, simTris }) { return add(position, this.fitted({ position, simTris })); },
    /** Volumes contre lesquels le tissu bute, ajustés à ce corps. */
    volumes: (list) => list.map((c) => {
      const names = [c.a, c.b].map((b) => BONES[b].name), ends = [c.la, c.lb].map((l, k) => l.toArray().map((v, i) => v + restPos(names[k])[i])), along = sub(ends[1], ends[0]), long = Math.hypot(...along), axis = along.map((v) => v / long);
      const arm = c.group === HITS.brasG || c.group === HITS.brasD;
      // Un bras tourne autour de ses articulations : seul son rayon change, lu un peu à l'intérieur pour ne pas toucher le buste.
      const [first, last] = ends.map((p, k) => refit(figure, shift, arm ? p.map((v, i) => v + (k ? -0.2 : 0.3) * along[i]) : p, axis, k ? c.rb : c.ra) ?? { move: move(names[k]), grow: 0, bulge: 0 });
      const wide = ({ grow, bulge }) => (arm ? Math.max(grow, bulge) : grow);
      const local = (l, k, { move: m }) => (arm ? l.clone() : l.clone().set(...ends[k].map((v, i) => v + m[i] - joint(names[k])[i])));
      return { ...c, ra: Math.max(0.02, c.ra + wide(first)), rb: Math.max(0.02, c.rb + wide(last)), la: local(c.la, 0, first), lb: local(c.lb, 1, last) };
    }),
  };
}

/** Os dont la rotation change avec la silhouette : bras plus ouverts, cuisses plus écartées. */
export const LIMBS = { arms: [[BONE_INDEX.armL, 1], [BONE_INDEX.armR, -1]], legs: [['L', 1], ['R', -1]].map(([s, side]) => [BONE_INDEX[`thigh${s}`], BONE_INDEX[`shin${s}`], BONE_INDEX[`foot${s}`], side]) };
