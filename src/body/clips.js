// Lecture et interpolation des mouvements recalés dans Blender (tools/retarget.py).
import { Quaternion, Vector3 } from 'three';

export function parseClips(buffer) {
  const size = new DataView(buffer).getUint32(0, true), base = 4 + size;
  const { fps, bones, clips } = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)));
  const n = bones.length;
  return Object.fromEntries(Object.entries(clips).map(([name, c]) => [name, {
    name, fps, bones: n, frames: c.frames, loop: c.loop, duration: (c.loop ? c.frames : c.frames - 1) / fps,
    q: new Int16Array(buffer, base + c.q, c.frames * n * 4), x: new Int16Array(buffer, base + c.x, c.frames), yaw: new Float32Array(buffer, base + c.yaw, c.frames),
  }]));
}

// Pose du clip à l'instant t (secondes). Les clips en boucle se replient sur eux-mêmes.
export function sampleClip(clip, t) {
  const f = t * clip.fps, last = clip.frames - 1;
  const p = clip.loop ? ((f % clip.frames) + clip.frames) % clip.frames : Math.min(Math.max(f, 0), last);
  const a = Math.floor(p), b = clip.loop ? (a + 1) % clip.frames : Math.min(a + 1, last), w = p - a, o = new Quaternion();
  const read = (frame, i, out) => { const k = (frame * clip.bones + i) * 4; return out.set(clip.q[k], clip.q[k + 1], clip.q[k + 2], clip.q[k + 3]).normalize(); };
  return {
    q: Array.from({ length: clip.bones }, (_, i) => read(a, i, new Quaternion()).slerp(read(b, i, o), w)),
    shift: new Vector3((clip.x[a] + (clip.x[b] - clip.x[a]) * w) / 20000, 0, 0),
    yaw: clip.yaw[a] + (clip.yaw[b] - clip.yaw[a]) * w,
  };
}
