// Clip vertical du défilé, filmé image par image puis encodé sur l'appareil.
import { smoothstep, lerp, clamp } from '../core/sdf.js';
import { breathe, onSet, settle } from './files.js';

export const VIDEO = { w: 1080, h: 1920, fps: 30, seconds: 10.5, bitrate: 12e6 };
const START_Z = -1.55, SAMPLE_RATE = 48000;
// Plan de caméra : temps, hauteur visée, hauteur et largeur du cadre, azimut, élévation, suivi du sujet.
const PLAN = [
  { t: 0, y: 0.86, h: 3.5, w: 1.9, az: 0.5, el: 0.16, f: 0.45 }, { t: 3.6, y: 1.0, h: 2.4, w: 1.3, az: 0.14, el: 0.02, f: 1 }, { t: 5.6, y: 1.2, h: 1.5, w: 0.84, az: -0.16, el: 0.03, f: 1 },
  { t: 7.1, y: 1.06, h: 2.2, w: 1.2, az: -0.1, el: 0.03, f: 1 }, { t: 10.5, y: 1.04, h: 2.5, w: 1.35, az: 0.26, el: 0.08, f: 0.9 },
];

export function planAt(t, plan = PLAN) {
  const next = plan.findIndex((k) => k.t >= t), i = next < 0 ? plan.length - 1 : Math.max(1, next), a = plan[i - 1], b = plan[i], k = smoothstep(0, 1, clamp((t - a.t) / (b.t - a.t || 1)));
  return Object.fromEntries(Object.keys(a).map((key) => [key, lerp(a[key], b[key], k)]));
}

async function openEncoder(canvas) {
  const M = await import('mediabunny'), quality = new M.Quality({ bitrate: VIDEO.bitrate, bitrateMode: 'variable' }), voice = new M.Quality({ bitrate: 128e3 });
  const codec = await M.getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9', 'av1'], { width: VIDEO.w, height: VIDEO.h, quality });
  if (!codec) throw new Error('Ce navigateur ne sait pas encore encoder de vidéo. Essayez avec une version récente de Chrome, Edge ou Safari.');
  const output = new M.Output({ format: new M.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new M.BufferTarget() });
  const picture = new M.CanvasSource(canvas, { codec, quality });
  output.addVideoTrack(picture, { frameRate: VIDEO.fps });
  const audioCodec = await M.getFirstEncodableAudioCodec(['aac', 'opus'], { numberOfChannels: 2, sampleRate: SAMPLE_RATE, quality: voice });
  const sound = audioCodec ? new M.AudioBufferSource({ codec: audioCodec, quality: voice }) : null;
  if (sound) output.addAudioTrack(sound);
  await output.start();
  return { output, picture, sound };
}

export async function exportVideo({ studio, onProgress, recorder, signal }) {
  studio.show.direct('defiler', START_Z);
  const clock = { t: 0 }, frames = Math.round(VIDEO.seconds * VIDEO.fps), dt = 1 / VIDEO.fps;
  const shot = ({ x, z }) => { const p = planAt(clock.t); return { ...p, at: [x * p.f, p.y, z * p.f] }; };
  return onSet(studio, { ...VIDEO, shot }, async ({ canvas, shoot }) => {
    await settle(studio, 0.4);
    studio.show.direct('defiler', START_Z);
    const { output, picture, sound } = await openEncoder(canvas), tape = recorder(clock), checkpoint = () => { if (signal.aborted) throw signal.reason; };
    let done = false;
    try {
      for (let i = 0; i < frames; i++) {
        checkpoint();
        clock.t = i * dt;
        studio.advance(dt / 2); studio.advance(dt / 2);
        shoot();
        await picture.add(clock.t, dt);
        if (i % 3 === 0) { onProgress(i / frames, canvas); await breathe(); }
      }
      picture.close();
      if (sound) { await sound.add(await tape.render(VIDEO.seconds, SAMPLE_RATE)); sound.close(); }
      checkpoint();
      await output.finalize();
      checkpoint();
      done = true;
    } finally {
      // L'erreur d'origine compte plus qu'un encodeur déjà fermé.
      if (!done) await output.cancel().catch(() => {});
      tape.stop();
    }
    return { blob: new Blob([output.target.buffer], { type: 'video/mp4' }), ext: 'mp4' };
  });
}
