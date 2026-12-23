// Le tissu enregistré dans le fichier 3D : défaire la pose, photographier la marche, rejouer sans à-coup.
import { AnimationMixer, AnimationClip, BufferAttribute, BufferGeometry, Mesh } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createMannequin } from '../src/body/mannequin.js';
import { cycles } from '../src/body/motion.js';
import { parseClips } from '../src/body/clips.js';
import { carried, fallsOf, fallTrack, filmCloth, mapFalls, shotsOf, unposed, withFalls } from '../src/export/tombe.js';
import { keepTriangles } from '../src/export/surface.js';
import { inPose } from '../src/garment/jambes.js';
import { bytes, geo, read } from './outils.js';

const skirt = read('src/assets/vestiaire/plissee.bin'), moves = cycles(parseClips(bytes('src/assets/mouvements.bin'))), WALK = 'AN_Marche';
/** @param {number} [aside] de combien la jupe est posée à côté du corps, en mètres */
const studio = (aside = 0) => {
  const mannequin = createMannequin(geo), steps = [], position = skirt.position.map((v, i) => (i % 3 ? v : v + aside));
  const garment = { mesh: { geometry: { attributes: { position: { array: position } } } }, cloth: { pos: position.slice() }, geo: { skinIndex: skirt.skinIndex, skinWeight: skirt.skinWeight, simIndex: Uint32Array.from({ length: position.length / 3 }, (_, i) => i) } };
  return { mannequin, garment, steps, wardrobe: { reset: vi.fn(), step: (dt, ground) => { steps.push(dt); position[0] = steps.length; expect(ground(3, 4)).toBe(0); } } };
};

describe('Tombé enregistré', () => {
  it('défait une pose de marche : remis au squelette, le tissu revient à sa place', () => {
    const { mannequin } = studio();
    mannequin.apply({ pose: moves[WALK].at(moves[WALK].duration * 0.3), yaw: 0, walk: 0 });
    const turned = mannequin.bones.map((bone, i) => bone.matrixWorld.clone().multiply(mannequin.skeleton.boneInverses[i])), posed = inPose({ ...skirt, normal: skirt.position }, turned).position;
    const back = unposed(posed, skirt, turned);
    expect(Math.max(...back.map((v, i) => Math.abs(v - skirt.position[i])))).toBeLessThan(1e-5);
  });

  it('photographie la marche à intervalles réguliers, après deux tours pour rien ; une pose tenue, une seule fois', async () => {
    const { mannequin, garment, wardrobe, steps } = studio(), seen = [], count = shotsOf(moves[WALK]);
    mannequin.root.position.set(1, 0, 2);
    const { shots, scores } = await filmCloth({ mannequin, wardrobe }, { [WALK]: moves[WALK], AN_Repos: moves.AN_Repos }, [garment], (p) => seen.push(p));
    expect(count).toBeGreaterThan(6); expect(shots).toHaveLength(count + 1);
    expect(scores).toEqual({ [WALK]: { duration: moves[WALK].duration, from: 0, times: Array.from({ length: count }, (_, i) => (i * moves[WALK].duration) / count) }, AN_Repos: { duration: 1, from: count, times: [0] } });
    const walked = steps.slice(0, -45), firsts = shots.slice(0, count).map(({ cloths }) => cloths.get(garment).surface[0]), gaps = firsts.slice(1).map((v, i) => v - firsts[i]);
    expect(walked.reduce((s, dt) => s + dt, 0)).toBeCloseTo(3 * moves[WALK].duration, 5);
    expect(new Set(gaps).size).toBe(1); expect(firsts[0]).toBe((walked.length / 3) * 2);
    expect(mannequin.root.position.toArray()).toEqual([0, 0, 0]); expect(seen).toEqual([0.5, 1]); expect(wardrobe.reset).toHaveBeenCalledTimes(2);
  });

  it('ajoute une photo là où la jambe percerait entre deux autres, et seulement là', async () => {
    const { mannequin, garment, wardrobe } = studio(), film = (bare) => filmCloth({ mannequin, wardrobe }, { [WALK]: moves[WALK] }, [garment], undefined, { bare }), count = shotsOf(moves[WALK]);
    const { shots, scores: { [WALK]: { times, from } } } = await film(true), { duration } = moves[WALK], every = duration / count;
    expect(shots).toHaveLength(times.length); expect(from).toBe(0); expect(times[0]).toBe(0);
    expect(times.length).toBeGreaterThan(count); expect(times.length).toBeLessThanOrEqual(2 * count); // un tissu immobile, que la marche traverse
    times.slice(1).forEach((t, i) => { expect(t).toBeGreaterThan(times[i]); expect(t - times[i]).toBeLessThan(every * 1.01); });
    expect((await film(false)).shots).toHaveLength(count);
    const far = studio(3), away = await filmCloth({ mannequin: far.mannequin, wardrobe: far.wardrobe }, { [WALK]: moves[WALK] }, [far.garment], undefined, { bare: true });
    expect(away.shots).toHaveLength(count); // un tissu qu'aucune jambe ne touche
    expect(Object.keys(shots[0]).sort()).toEqual(['cloths', 'moves']); // rien de provisoire ne reste en mémoire
  });

  it('range les écarts avec la pièce : ils suivent les triangles gardés, dans l’ordre des photos', () => {
    const { mannequin } = studio(), rest = mannequin.bones.map((bone, i) => bone.matrixWorld.clone().multiply(mannequin.skeleton.boneInverses[i]));
    const views = Array.from({ length: 11 }, (_, n) => ({ moves: rest, position: skirt.position.map((v) => v + n / 100) }));
    const { position, skinIndex, skinWeight, simTris: index } = skirt, part = withFalls({ position, skinIndex, skinWeight, index }, views), kept = keepTriangles(part, (tri) => tri.every((i) => position[3 * i + 1] > 0.9));
    expect(kept.position.length).toBeLessThan(position.length);
    const falls = fallsOf(kept);
    expect(falls).toHaveLength(11);
    falls.forEach((fall, n) => { expect(fall).toHaveLength(kept.position.length); fall.forEach((v) => { if (Math.abs(v - n / 100) > 1e-5) throw new Error(`photo ${n} : ${v}`); }); });
    expect(mapFalls(kept, (fall) => fall.slice(0, 3)).tombe10).toHaveLength(3); expect(fallsOf({ position })).toEqual([]);
  });

  it('un col suit le tissu qui le porte : à sa place quand rien ne bouge, sans marche entre deux points voisins', () => {
    const cloth = { position: Float32Array.from([0, 0, 0, 0.02, 0, 0, 0.04, 0, 0, 0.06, 0, 0, 0.5, 0, 0]), tombe0: new Float32Array(15), tombe1: Float32Array.from([0, 0, 0.01, 0, 0, 0.02, 0, 0, 0.03, 0, 0, 0.04, 0, 9, 0]) };
    const collar = { position: Float32Array.from({ length: 63 }, (_, i) => (i % 3 === 0 ? i / 1000 : i % 3 === 1 ? 0.003 : 0)) }, worn = carried(collar, cloth), [still, moved] = fallsOf(worn), z = Array.from({ length: 21 }, (_, i) => moved[3 * i + 2]);
    expect(still.every((v) => v === 0)).toBe(true); expect(worn.position).toBe(collar.position);
    expect(moved.filter((_, i) => i % 3 === 1).every((v) => v === 0)).toBe(true); // un point lointain ne compte pas
    z.slice(1).forEach((v, i) => { expect(v).toBeGreaterThanOrEqual(z[i] - 1e-6); expect(v - z[i]).toBeLessThan(0.006); });
    expect(z[0]).toBeCloseTo(0.0104, 2); expect(z[20]).toBeCloseTo(0.04, 2);
  });

  it('rejoue les photos : le poids total vaut un à tout instant, et la boucle se referme', () => {
    const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(9), 3));
    geometry.morphAttributes.position = Array.from({ length: 6 }, () => new BufferAttribute(new Float32Array(9), 3)); geometry.morphTargetsRelative = true;
    const mesh = new Mesh(geometry), mixer = new AnimationMixer(mesh), play = (score) => { mixer.stopAllAction(); mixer.clipAction(new AnimationClip('essai', score.duration, [fallTrack(mesh, score, 6)])).play(); };
    play({ duration: 1, from: 1, times: [0, 0.2, 0.4, 0.6, 0.8] });
    for (const t of [0, 0.1, 0.35, 0.7, 0.95]) { mixer.setTime(t); expect(mesh.morphTargetInfluences.reduce((s, v) => s + v, 0)).toBeCloseTo(1, 5); }
    expect(mesh.morphTargetInfluences[1]).toBeCloseTo(0.75, 5); expect(mesh.morphTargetInfluences[5]).toBeCloseTo(0.25, 5);
    mixer.setTime(0); play({ duration: 1, from: 0, times: [0] }); mixer.setTime(0.5);
    expect(mesh.morphTargetInfluences.map((v) => Math.round(v))).toEqual([1, 0, 0, 0, 0, 0]);
  });
});
