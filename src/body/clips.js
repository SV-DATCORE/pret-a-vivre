// Lecture et interpolation des mouvements animés dans Blender (npm run mouvements).
import { Quaternion, Vector3 } from 'three';

const UNIT = 20000; // le bassin se déplace en vingt-millièmes de mètre

/** @param {ArrayBuffer} buffer contenu de src/assets/mouvements.bin @returns {Record<string, object>} un clip par mouvement, `duration` en secondes */
export function parseClips(buffer) {
  const size = new DataView(buffer).getUint32(0, true), base = 4 + size;
  const { fps, bones, clips } = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)));
  const n = bones.length;
  return Object.fromEntries(Object.entries(clips).map(([name, c]) => [name, {
    name, fps, bones: n, frames: c.frames, loop: c.loop, duration: c.duration,
    q: new Int16Array(buffer, base + c.q, c.frames * n * 4), x: new Int16Array(buffer, base + c.x, c.frames), z: new Int16Array(buffer, base + c.z, c.frames), yaw: new Float32Array(buffer, base + c.yaw, c.frames),
  }]));
}

/** Pose du clip à l'instant t, en secondes. Les clips en boucle se replient sur eux-mêmes, les autres s'arrêtent à leur fin. */
export function sampleClip(clip, t) {
  const last = clip.frames - 1, f = (clip.loop ? t : Math.min(Math.max(t, 0), clip.duration)) * clip.fps;
  const p = clip.loop ? ((f % clip.frames) + clip.frames) % clip.frames : Math.min(f, last);
  const a = Math.min(Math.floor(p), last), b = clip.loop ? (a + 1) % clip.frames : Math.min(a + 1, last), w = p - a, o = new Quaternion();
  const read = (frame, i, out) => { const k = (frame * clip.bones + i) * 4; return out.set(clip.q[k], clip.q[k + 1], clip.q[k + 2], clip.q[k + 3]).normalize(); };
  const place = (list) => (list[a] + (list[b] - list[a]) * w) / UNIT;
  return {
    q: Array.from({ length: clip.bones }, (_, i) => read(a, i, new Quaternion()).slerp(read(b, i, o), w)),
    shift: new Vector3(place(clip.x), 0, place(clip.z)),
    yaw: clip.yaw[a] + (clip.yaw[b] - clip.yaw[a]) * w,
  };
}
