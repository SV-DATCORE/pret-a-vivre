// Le tombé du tissu, enregistré pour le fichier 3D. Un autre logiciel ne sait pas simuler : le squelette seul planterait les genoux dans la jupe.
// L'atelier joue donc chaque mouvement, photographie le tissu, et le fichier passe d'une photo à la suivante (cibles de déformation glTF).
import { Matrix4, NumberKeyframeTrack } from 'three';
import { follow, heldBy } from '../garment/col-veste.js';
import { breathe } from './files.js';

const DT = 1 / 60, PER_SECOND = 9; // photos par seconde de marche : entre deux, le squelette continue de porter le tissu
const SETTLE = 45, LAPS = 2; // images laissées au tissu pour se poser ; tours de marche avant la première photo
const FALL = 'tombe', isFall = (name) => name.startsWith(FALL);

/**
 * Où serait un point, au repos, pour que le squelette l'amène à `position` : la pose défaite, os par os.
 * @param {Float32Array} position place dans la pose @param {{ skinIndex: Uint8Array, skinWeight: Uint8Array }} skin
 * @param {Matrix4[]} moves déplacement de chaque os depuis le repos
 */
export function unposed(position, { skinIndex, skinWeight }, moves) {
  const out = new Float32Array(position.length), blend = new Matrix4(), m = blend.elements;
  for (let i = 0; i < position.length / 3; i++) {
    m.fill(0);
    for (let k = 0; k < 4; k++) {
      const share = skinWeight[4 * i + k] / 255;
      if (share) moves[skinIndex[4 * i + k]].elements.forEach((v, e) => { m[e] += v * share; });
    }
    m[15] = 1; blend.invert();
    const [x, y, z] = position.subarray(3 * i, 3 * i + 3);
    for (let k = 0; k < 3; k++) out[3 * i + k] = m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k];
  }
  return out;
}

/** Instants photographiés d'un mouvement : une pose tenue n'en a qu'un. @param {{ duration: number, fps: number }} cycle */
export const shotsOf = ({ duration, fps }) => (fps > 1 ? Math.max(4, Math.round(duration * PER_SECOND)) : 1);

/**
 * Joue les mouvements sur le mannequin de l'atelier et photographie ses tissus.
 * @param {{ mannequin: object, wardrobe: object }} studio tenue déjà enfilée
 * @param {Record<string, { duration: number, fps: number, at: (t: number) => object }>} cycles @param {object[]} garments pièces à suivre
 * @param {(share: number) => void} [onProgress]
 * @returns {Promise<{ shots: { moves: Matrix4[], cloths: Map<object, { surface: Float32Array, points: Float32Array }> }[], scores: Record<string, { duration: number, from: number, count: number }> }>}
 */
export async function filmCloth({ mannequin, wardrobe }, cycles, garments, onProgress = () => {}) {
  const { root, bones, skeleton } = mannequin, shots = [], scores = {}, all = Object.entries(cycles), ground = () => 0;
  const pose = ({ at }, t) => { mannequin.apply({ pose: at(t), yaw: 0, walk: 0 }); root.updateMatrixWorld(true); };
  const shoot = () => shots.push({
    moves: bones.map((bone, i) => new Matrix4().multiplyMatrices(bone.matrixWorld, skeleton.boneInverses[i])),
    cloths: new Map(garments.map((g) => [g, { surface: g.mesh.geometry.attributes.position.array.slice(), points: g.cloth.pos.slice() }])),
  });
  root.position.set(0, 0, 0);
  for (const [n, [name, cycle]] of all.entries()) {
    const { duration } = cycle, count = shotsOf(cycle), steps = Math.max(1, Math.round(duration / DT / count)), dt = duration / steps / count;
    scores[name] = { duration, from: shots.length, count };
    pose(cycle, 0); wardrobe.reset();
    if (count === 1) { for (let i = 0; i < SETTLE; i++) wardrobe.step(DT, ground); shoot(); } else {
      for (let i = 0; i < count * (LAPS + 1); i++) {
        if (i >= count * LAPS) shoot();
        for (let s = 1; s <= steps; s++) { pose(cycle, (((i % count) * steps + s) * dt) % duration); wardrobe.step(dt, ground); }
        await breathe();
      }
    }
    onProgress((n + 1) / all.length); await breathe();
  }
  return { shots, scores };
}

/**
 * Écart de chaque photo avec la pièce au repos, rangé dans la pièce comme ses autres attributs : il suit les triangles qu'on en garde.
 * @param {{ position: Float32Array, skinIndex: Uint8Array, skinWeight: Uint8Array }} part @param {{ moves: Matrix4[], position: Float32Array }[]} views
 */
export const withFalls = (part, views) => ({
  ...part, ...Object.fromEntries(views.map(({ moves, position }, i) => [`${FALL}${i}`, unposed(position, part, moves).map((v, k) => v - part.position[k])])),
});

/** Les écarts d'une pièce, photo après photo. @returns {Float32Array[]} vide pour une pièce rigide */
export const fallsOf = (part) => Object.keys(part).filter(isFall).sort((a, b) => a.slice(FALL.length) - b.slice(FALL.length)).map((name) => part[name]);
/** Les mêmes écarts, portés par d'autres points. @param {(fall: Float32Array) => Float32Array} moved */
export const mapFalls = (part, moved) => Object.fromEntries(fallsOf(part).map((fall, i) => [`${FALL}${i}`, moved(fall)]));

/**
 * Une pièce posée sur un tissu, un revers sur sa veste, tombe avec lui.
 * @param {{ position: Float32Array }} part @param {{ position: Float32Array }} cloth tissu et ses écarts, au repos comme la pièce
 */
export function carried(part, cloth) {
  const held = heldBy(part.position, cloth.position);
  return { ...part, ...mapFalls(cloth, (fall) => follow(held, (p) => fall[p])) };
}

/** Piste d'animation d'une pièce : à chaque instant photographié, une seule photo compte. @param {{ uuid: string }} mesh @param {number} total nombre de photos */
export function fallTrack({ uuid }, { duration, from, count }, total) {
  const times = Float32Array.from({ length: count + 1 }, (_, i) => (i * duration) / count), weights = new Float32Array(times.length * total);
  times.forEach((_, i) => { weights[i * total + from + (i % count)] = 1; });
  return new NumberKeyframeTrack(`${uuid}.morphTargetInfluences`, times, weights);
}
