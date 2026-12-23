// Le revers d'une veste est posé sur le devant, pas simulé : il tombe avec le tissu qui le porte, sans quoi celui-ci s'en décolle ou le traverse à chaque pas.
import { BufferAttribute, DynamicDrawUsage, Matrix4 } from 'three';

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
  const moved = silhouette.clothe(cloth), shift = follow(heldBy(collar.position, cloth.position), (p) => moved[p] - cloth.position[p]), position = collar.position.map((v, i) => v + shift[i]);
  mine.set(collar.position, { cloth: cloth.position, position }); fitted.set(silhouette, mine);
  return { ...worn, position };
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
