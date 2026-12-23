// Le revers d'une veste est posé sur le devant, pas simulé : il tombe avec le tissu qui le porte, sans quoi celui-ci s'en décolle ou le traverse à chaque pas.
import { BufferAttribute, DynamicDrawUsage, Matrix4 } from 'three';
import { smoothstep } from '../core/sdf.js';
import { blendBones } from './recoupe.js';

const HOLDERS = 4, SOFT = 1e-5; // points du tissu qui portent un point du revers ; évite qu'un seul l'emporte quand il est tout contre (m²)
const LIFT = 0.002; // jour laissé sous le revers là où rien d'autre ne le garde devant (fichier 3D, rendu réaliste), en mètres

/**
 * Les points du tissu qui portent chaque point d'une pièce posée dessus : les plus proches au repos, pesés par leur distance.
 * @param {Float32Array} part @param {Float32Array} cloth trois nombres par point, au repos sur le même corps
 * @returns {{ at: Uint32Array, share: Float32Array }} quatre porteurs par point
 */
export function heldBy(part, cloth) {
  const count = part.length / 3, at = new Uint32Array(count * HOLDERS), share = new Float32Array(count * HOLDERS);
  for (let i = 0; i < count; i++) {
    const [x, y, z] = part.subarray(3 * i, 3 * i + 3), near = Array.from({ length: HOLDERS }, () => [Infinity, 0]);
    for (let c = 0; c < cloth.length; c += 3) {
      const d = (cloth[c] - x) ** 2 + (cloth[c + 1] - y) ** 2 + (cloth[c + 2] - z) ** 2;
      if (d >= near[HOLDERS - 1][0]) continue;
      near[HOLDERS - 1] = [d, c / 3]; near.sort((a, b) => a[0] - b[0]);
    }
    const weights = near.map(([d]) => 1 / (d + SOFT)), total = weights.reduce((s, w) => s + w, 0);
    near.forEach(([, c], k) => { at[HOLDERS * i + k] = c; share[HOLDERS * i + k] = weights[k] / total; });
  }
  return { at, share };
}

/** Écart de chaque point porté, d'après ceux de ses porteurs : `move(p)` donne le nombre rangé à la place `p` du tissu. @param {Float32Array} [out] où l'écrire */
export function follow({ at, share }, move, out = new Float32Array((3 * at.length) / HOLDERS)) {
  for (let i = 0; i < out.length; i += 3) {
    let x = 0, y = 0, z = 0;
    for (let k = (i / 3) * HOLDERS, end = k + HOLDERS; k < end; k++) { const p = 3 * at[k], w = share[k]; x += move(p) * w; y += move(p + 1) * w; z += move(p + 2) * w; }
    out[i] = x; out[i + 1] = y; out[i + 2] = z;
  }
  return out;
}

/** Une pièce posée sur le tissu, quand il change de place au repos. @param {Float32Array} part @param {Float32Array} cloth le tissu d'avant @param {Float32Array} moved celui d'après */
export function carriedBy(part, cloth, moved) {
  const shift = follow(heldBy(part, cloth), (p) => moved[p] - cloth[p]);
  return part.map((v, i) => v + shift[i]);
}

const SOFTLY = 0.012, NEAR = 3; // longueur d'encolure qui entraîne un point du bord-côte, en mètres, et au-delà de combien de fois elle n'y compte plus
const SEWN = 0.003, FREE = 0.014; // distance au bord, en mètres : cousu jusqu'à l'une, adouci à partir de l'autre

/** Ce dont le bord s'est déplacé au plus près d'un point, pris entre deux de ses points (`ends`, à la part `t` du chemin). @param {number[]} p @param {number[]} rim points du bord, dans l'ordre */
function alongRim(p, cloth, moved, rim) {
  // Des nombres seuls, sans tableau : la boucle tourne pour chaque point de la bande à chaque geste d'épingle.
  let least = Infinity, first = 0, last = 0, at = 0;
  for (let n = 0; n < rim.length; n++) {
    const a = 3 * rim[n], b = 3 * rim[(n + 1) % rim.length], wx = cloth[b] - cloth[a], wy = cloth[b + 1] - cloth[a + 1], wz = cloth[b + 2] - cloth[a + 2], x = p[0] - cloth[a], y = p[1] - cloth[a + 1], z = p[2] - cloth[a + 2];
    const t = Math.min(1, Math.max(0, (wx * x + wy * y + wz * z) / (wx * wx + wy * wy + wz * wz || 1))), d = (x - wx * t) ** 2 + (y - wy * t) ** 2 + (z - wz * t) ** 2;
    if (d < least) { least = d; first = a; last = b; at = t; }
  }
  const shift = [0, 1, 2].map((k) => (moved[first + k] - cloth[first + k]) * (1 - at) + (moved[last + k] - cloth[last + k]) * at);
  return { least: Math.sqrt(least), shift, ends: [first / 3, last / 3], t: at };
}
/**
 * Un bord-côte qui descend avec l'encolure : son pied suit exactement le bord où il est cousu, le reste en douceur, pour que la bande reste régulière.
 * @param {Float32Array} part le bord-côte @param {Float32Array} cloth @param {Float32Array} moved le tissu descendu @param {number[]} rim points du bord de l'encolure, dans l'ordre
 */
export function eased(part, cloth, moved, rim) {
  const out = Float32Array.from(part);
  const away = new Float64Array(rim.length);
  for (let i = 0; i < part.length; i += 3) {
    const shift = [0, 0, 0];
    let total = 0, least = Infinity;
    for (let n = 0; n < rim.length; n++) { const c = 3 * rim[n]; away[n] = Math.sqrt((cloth[c] - part[i]) ** 2 + (cloth[c + 1] - part[i + 1]) ** 2 + (cloth[c + 2] - part[i + 2]) ** 2); least = Math.min(least, away[n]); }
    rim.forEach((c, n) => {
      const d = away[n] - least;
      if (d > NEAR * SOFTLY) return;
      const w = Math.exp(-((d / SOFTLY) ** 2) / 2);
      total += w; for (let k = 0; k < 3; k++) shift[k] += w * (moved[3 * c + k] - cloth[3 * c + k]);
    });
    const sewn = alongRim(part.subarray(i, i + 3), cloth, moved, rim), free = Math.min(1, Math.max(0, (sewn.least - SEWN) / (FREE - SEWN)));
    for (let k = 0; k < 3; k++) out[i + k] += (shift[k] / total) * free + sewn.shift[k] * (1 - free);
  }
  return out;
}

const STAYS = 0.002, GONE = 0.012; // déplacement en deçà duquel le bord-côte garde ses attaches, et au-delà duquel il prend celles du bord, en mètres
/**
 * Le bord-côte d'une encolure descendue : à sa nouvelle place, et attaché aux mêmes os que le tissu où il est cousu. Resté à ceux du cou, il s'en écarterait quand le buste tourne.
 * @template {{ position: Float32Array, skinIndex: Uint8Array, skinWeight: Uint8Array }} T @param {T} rib @param {{ position: Float32Array }} before la pièce d'avant @param {{ position: Float32Array, skinIndex: Uint8Array, skinWeight: Uint8Array }} after descendue @param {number[]} rim voir `eased` @returns {T}
 */
export function lowerRib(rib, before, after, rim) {
  const out = { ...rib, position: eased(rib.position, before.position, after.position, rim), skinIndex: rib.skinIndex.slice(), skinWeight: rib.skinWeight.slice() };
  for (let i = 0; i < rib.position.length / 3; i++) {
    const { shift, ends: [a, b], t } = alongRim(rib.position.subarray(3 * i, 3 * i + 3), before.position, after.position, rim), share = smoothstep(STAYS, GONE, Math.hypot(...shift));
    if (share) blendBones([[rib, i, 1 - share], [after, a, share * (1 - t)], [after, b, share * t]], out, i);
  }
  return out;
}

const fitted = new WeakMap(); // revers déjà mis à la taille, par silhouette puis par pièce
/**
 * Le revers sur une autre silhouette : il se déplace comme la veste qui le porte, pas comme le corps, sinon il s'arrête trop haut sur un torse large.
 * @template {{ position: Float32Array }} T @param {T} collar @param {{ position: Float32Array, simTris: Uint32Array }} cloth la veste, au repos sur le corps de base
 * @param {object} silhouette voir body/silhouettes.js @returns {T}
 */
export function lapelOn(collar, cloth, silhouette) {
  const worn = silhouette.worn(collar);
  if (worn === collar) return collar;
  const mine = fitted.get(silhouette) ?? new WeakMap(), known = mine.get(collar.position);
  if (known?.cloth === cloth.position) return { ...worn, position: known.position };
  const position = carriedBy(collar.position, cloth.position, silhouette.clothe(cloth));
  mine.set(collar.position, { cloth: cloth.position, position }); fitted.set(silhouette, mine);
  return { ...worn, position };
}

/** Le bord-côte d'une encolure descendue, sur une autre silhouette : cousu au bord du tissu, là où ce corps le met. @template {{ position: Float32Array }} T @param {T} rib @param {{ position: Float32Array, simTris: Uint32Array }} cloth la pièce au repos sur le corps de base @param {object} silhouette @param {number[]} rim voir `eased` @returns {T} */
export function ribOn(rib, cloth, silhouette, rim) {
  const worn = silhouette.worn(rib);
  return worn === rib ? rib : { ...worn, position: eased(rib.position, cloth.position, silhouette.clothe(cloth), rim) };
}

/** Le revers décollé du devant. @param {Float32Array} position @param {ArrayLike<number>} normal */
export const lifted = (position, normal) => position.map((v, i) => v + normal[i] * LIFT);

/**
 * Le revers affiché, porté par le tissu de l'image en cours. L'écart s'ajoute après la pose du squelette (attribut `fall`, lu par la matière du revers).
 * @param {import('three').SkinnedMesh} collar
 */
export function createLapel(collar) {
  const { geometry } = collar, count = geometry.attributes.position.count, world = new Float32Array(3 * count), local = new BufferAttribute(new Float32Array(3 * count), 3).setUsage(DynamicDrawUsage), back = new Matrix4();
  let held = null, on = [];
  geometry.setAttribute('fall', local);
  return {
    /** Écart du moment, dans le repère de la scène. */
    world,
    /** À refaire quand le revers ou le tissu change de corps ou de coupe. @param {Float32Array} cloth tissu au repos @returns {boolean} si c'était à refaire */
    hold(cloth) {
      const part = geometry.attributes.position.array;
      if (on[0] === part && on[1] === cloth) return false;
      on = [part, cloth]; held = heldBy(part, cloth);
      return true;
    },
    /** @param {{ pos: Float32Array, goal: Float32Array }} cloth place du tissu, et celle que le squelette seul lui donnerait */
    fall({ pos, goal }) {
      if (!held) return;
      follow(held, (p) => pos[p] - goal[p], world);
      const e = back.copy(collar.matrixWorld).invert().elements, to = local.array;
      for (let i = 0; i < world.length; i += 3) for (let k = 0; k < 3; k++) to[i + k] = e[k] * world[i] + e[4 + k] * world[i + 1] + e[8 + k] * world[i + 2];
      local.needsUpdate = true;
    },
  };
}
