// Le col reste cousu à l'encolure quand le corps bouge.
import { describe, expect, it } from 'vitest';
import { Matrix4, Triangle, Vector3 } from 'three';
import { parseClips } from '../src/body/clips.js';
import { createMannequin } from '../src/body/mannequin.js';
import { cycles } from '../src/body/motion.js';
import { POSES } from '../src/body/poses.js';
import { createSilhouette, PLAIN } from '../src/body/silhouettes.js';
import { neckline } from '../src/forge/mesh.js';
import { inPose } from '../src/garment/fige.js';
import { all, bytes, gap, geo, outside, read, sewn as cut } from './outils.js';

const TOUCH = 0.008; // au repos, le col et le tissu cousus sont à moins de cette distance
const walk = cycles(parseClips(bytes('src/assets/mouvements.bin'))).AN_Marche;
const poses = { ...POSES, ...Object.fromEntries([0, 0.25, 0.5, 0.75].map((t) => [`marche ${t}`, walk.at(t * walk.duration)])) };
const nearest = (list, p) => list.reduce((best, q, i) => (gap(q, p) < gap(list[best], p) ? i : best), 0);
const shapes = { elancee: PLAIN, ...Object.fromEntries(['ronde', 'muscle', 'costaud'].map((id) => [id, createSilhouette(id, geo, read(`src/assets/silhouettes/${id}.bin`))])) };

/** Les seuls points `list` d'une pièce : inutile d'animer tout un vêtement pour regarder sa couture. */
const only = ({ position, skinIndex, skinWeight }, list) => {
  const pick = (array, size) => array.constructor.from(list.flatMap((i) => [...array.subarray(size * i, size * i + size)]));
  return { position: pick(position, 3), normal: new Float32Array(3 * list.length).fill(1), skinIndex: pick(skinIndex, 4), skinWeight: pick(skinWeight, 4) };
};

describe('Col monté', () => {
  const closed = Object.keys(geo.garments).filter((type) => geo.garments[type].collar && !geo.garments[type].collarLine.length);
  it('concerne le tee-shirt, le maillot et la tunique : un col rabattu, lui, couvre l’encolure', () => expect([...closed].sort()).toEqual(['maillot', 'tee', 'tunique']));
  it.each(closed)('%s : le bord du tissu passe partout dans l’épaisseur du col, sans laisser de jour', (type) => {
    const part = geo.garments[type], cloth = all(part.position), band = all(part.collar.position).map((p) => new Vector3(...p)), { index } = part.collar, face = new Triangle(), near = new Vector3();
    const away = (p) => { let least = 1; for (let t = 0; t < index.length; t += 3) { face.set(band[index[t]], band[index[t + 1]], band[index[t + 2]]).closestPointToPoint(p, near); least = Math.min(least, near.distanceTo(p)); } return least; };
    const rim = neckline(part.simTris, part.position).map((i) => new Vector3(...cloth[i])), points = rim.flatMap((p, i) => [p, p.clone().lerp(rim[(i + 1) % rim.length], 0.5)]);
    // Le col a sept millimètres et demi sous la ligne de couture, et quatre de chaque côté.
    expect(Math.max(...points.map(away))).toBeLessThan(0.0046);
    const low = (p) => Math.min(...band.filter((q) => Math.hypot(q.x - p.x, q.z - p.z) < 0.009).map((q) => q.y));
    expect(Math.min(...points.map((p) => p.y - low(p)))).toBeGreaterThan(0.002);
  });
  it.each(closed)('%s : la retouche reste au bord du col et n’entre pas dans la peau', (type) => {
    const part = geo.garments[type], before = all(cut().hauts[type].position), after = all(part.position), skin = outside(geo.body.figure), rim = neckline(part.simTris, part.position).map((i) => before[i]);
    after.forEach((p, i) => {
      if (gap(p, before[i]) < 1e-6) return;
      expect(Math.min(...rim.map((q) => gap(q, before[i])))).toBeLessThan(0.03);
      expect(skin(p) ?? 1).toBeGreaterThan(0.0015);
    });
  });
});

describe('Col en mouvement', () => {
  const avatar = createMannequin(geo);
  it.each(Object.keys(geo.garments).filter((type) => geo.garments[type].collar))('%s : aucun jour entre le col et le tissu, debout comme en marche', (type) => {
    const part = geo.garments[type], cloth = all(part.position), band = all(part.collar.position);
    const seam = neckline(part.simTris, part.position).map((j) => [nearest(band, cloth[j]), j]).filter(([i, j]) => gap(band[i], cloth[j]) < TOUCH);
    expect(seam.length).toBeGreaterThan(5);
    for (const [id, silhouette] of Object.entries(shapes)) {
      avatar.setSilhouette(silhouette);
      const edge = only({ ...part, position: silhouette.clothe(part) }, seam.map(([, j]) => j)), collar = only(silhouette.worn(part.collar), seam.map(([i]) => i));
      const sewn = all(edge.position), laid = all(collar.position);
      for (const [name, pose] of Object.entries(poses)) {
        avatar.apply({ pose, walk: 0, yaw: 0 }); avatar.root.updateMatrixWorld(true);
        const moves = avatar.bones.map((bone, i) => new Matrix4().multiplyMatrices(bone.matrixWorld, avatar.skeleton.boneInverses[i]));
        const [here, there] = [collar, edge].map((piece) => all(inPose(piece, moves).position));
        const open = Math.max(...seam.map((_, k) => gap(here[k], there[k]) - gap(laid[k], sewn[k])));
        expect([id, name, open < 0.002, open]).toEqual([id, name, true, open]);
      }
    }
  }, 20000);
});
