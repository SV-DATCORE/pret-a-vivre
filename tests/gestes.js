// Mesures communes aux tests de mouvement, et des gestes de remplacement pour les tendances inventées par un test.
import { readFileSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three';
import { parseClips } from '../src/body/clips.js';
import { createDirector } from '../src/body/motion.js';
import { createPhrase } from '../src/body/phrase.js';
import { POSES } from '../src/body/poses.js';
import { BONES, restPos } from '../src/body/skeleton.js';
import { paceOf } from '../src/body/tendances.js';
import { parseGeometry } from '../src/core/geometry.js';
import { createTimeline } from '../src/core/tween.js';
import { setWeaves } from '../src/garment/fabric.js';
import { createShow } from '../src/studio/show.js';

// Le corps et les gestes seuls : ces mouvements ne dépendent d'aucun vêtement.
const bytes = (path) => { const b = readFileSync(new URL(`../${path}`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
export const clips = parseClips(bytes('src/assets/mouvements.bin'));
export const geo = parseGeometry(bytes('src/assets/geometrie.bin'));
setWeaves(geo.weaves);

export const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const spot = (v) => [v.x, v.y, v.z];
export const wrap = (r) => Math.atan2(Math.sin(r), Math.cos(r));
/** Le plus grand écart d'une articulation entre deux poses, en radians. */
export const jolt = (a, b) => Math.max(...a.q.map((q, i) => q.angleTo(b.q[i])));

/** Place et orientation des articulations d'une pose, bassin fixe. */
export function joints(pose) {
  const at = {}, turn = {};
  BONES.forEach(({ name, parent }, i) => {
    const q = pose.q?.[i] ?? pose[name] ?? new Quaternion(), rest = restPos(name);
    turn[name] = parent ? turn[parent].clone().multiply(q) : q.clone();
    at[name] = parent ? new Vector3(...rest).sub(new Vector3(...restPos(parent))).applyQuaternion(turn[parent]).add(at[parent]) : new Vector3(...rest);
  });
  return { at, turn };
}

const FPS = 30;
// Un corps immobile qui ne fait que tourner : `yaw(t)` donne son angle.
const stand = (duration, yaw) => {
  const frames = Math.ceil(duration * FPS) + 1, pose = POSES.poser.q.flatMap((q) => [q.x, q.y, q.z, q.w].map((v) => v * 32767));
  return { fps: FPS, bones: BONES.length, frames, loop: false, duration, q: Int16Array.from({ length: frames * pose.length }, (_, i) => pose[i % pose.length]), x: new Int16Array(frames), z: new Int16Array(frames), yaw: Float32Array.from({ length: frames }, (_, i) => yaw(i / FPS)) };
};
// La marche de la maison, jouée sur un autre temps.
const paced = (clip, beat) => { const rate = (2 * beat) / clips.AN_Marche.duration; return { ...clip, fps: clip.fps / rate, duration: clip.duration * rate }; };

/** Les gestes de ces tendances : la marche de la maison, et des poses où le corps ne fait que tourner. */
export function fakeClips(trends) {
  const made = Object.entries(trends).flatMap(([id, trend]) => {
    const { beats, kind } = trend, { beat } = paceOf(trend), walking = kind === 'defile', { marks, duration } = createPhrase(beats, { beat, loop: kind === 'pose' || kind === 'danse', arrival: walking });
    const yaw = (t) => beats.reduce((sum, { spin = 0, move }, i) => sum + spin * Math.PI * Math.min(1, Math.max(0, 1 - (marks[i] - t) / (move * beat || 1))), 0);
    const said = stand(duration, yaw);
    return walking ? [[`AN_${id}`, paced(clips.AN_Marche, beat)], [`AN_${id}_volte`, paced(clips.AN_Marche_volte, beat)], [`AN_${id}_sortie`, paced(clips.AN_Marche_sortie, beat)], [`AN_${id}_pose`, said]] : [[`AN_${id}`, said]];
  });
  return { ...clips, ...Object.fromEntries(made) };
}

const DT = 1 / 60;
/** Une scène sans image, avec les vrais gestes : elle note la tige du socle, les cadres et les sons. `hear` reçoit chaque son ; `body` : un vrai mannequin, pour qui doit avancer. */
export function createScene({ calm = false, hear = () => {}, body = null } = {}) {
  const { root, apply } = body ?? { root: { position: new Vector3(), rotation: {} }, apply() {} }, log = { shots: [], sounds: [], rod: [] }, timeline = createTimeline(), director = createDirector(clips);
  const stage = { top: 0.078, sunk: 0, sink(v) { this.sunk = v; }, flash() {}, podium: { rotation: {} } }, runway = { open: 0, unroll(v) { this.open = v; }, update() {} };
  const show = createShow({ mannequin: { root, stand: { show: (v) => log.rod.push(v) }, apply }, director, stage, runway, rig: { orbit: { az: 0, el: 0 }, to: (shot) => log.shots.push(shot) }, timeline, calm, emit: (kind, value) => { if (kind === 'sound') { log.sounds.push(value); hear(value); } } });
  const advance = (dt) => { timeline.update(dt); show.update(dt); };
  return { show, director, log, root, advance, run: (seconds) => { for (let i = 0; i < Math.round(seconds / DT); i++) advance(DT); } };
}
