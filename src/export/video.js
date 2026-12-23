// Clip vertical du défilé, filmé image par image puis encodé sur l'appareil.
import { cueOf, dances, walks } from '../body/motion.js';
import { paceOf, TENDANCES } from '../body/tendances.js';
import { smoothstep, lerp, clamp } from '../core/sdf.js';
import { breathe, onSet, settle } from './files.js';

export const VIDEO = { w: 1080, h: 1920, fps: 30, seconds: 10.5, bitrate: 12e6 };
const START_Z = -1.55, SAMPLE_RATE = 48000;
// Plan de caméra : temps, hauteur visée, hauteur et largeur du cadre, azimut, élévation, suivi du sujet.
const PLAN = [
  { t: 0, y: 0.86, h: 3.5, w: 1.9, az: 0.5, el: 0.16, f: 0.45 }, { t: 3.6, y: 1.0, h: 2.4, w: 1.3, az: 0.14, el: 0.02, f: 1 }, { t: 5.6, y: 1.2, h: 1.5, w: 0.84, az: -0.16, el: 0.03, f: 1 },
  { t: 7.1, y: 1.06, h: 2.2, w: 1.2, az: -0.1, el: 0.03, f: 1 }, { t: 10.5, y: 1.04, h: 2.5, w: 1.35, az: 0.26, el: 0.08, f: 0.9 },
];

// Une tendance de défilé : l'objectif à hauteur de hanche, puis la phrase entière en pied, sans couper la jupe.
const TREND_PLAN = [
  { t: 0, y: 0.84, h: 3.2, w: 1.75, az: 0.3, el: -0.05, f: 0.5 }, { t: 3.4, y: 1.0, h: 2.4, w: 1.32, az: 0.1, el: -0.02, f: 1 }, { t: 7, y: 1.06, h: 2.2, w: 1.22, az: -0.2, el: 0.02, f: 1 }, { t: 10.5, y: 1.0, h: 2.5, w: 1.38, az: 0.2, el: 0.04, f: 1 },
];
// Une tendance aux bras ouverts : un cadre plus large, qui tourne autour du geste.
const WIDE_PLAN = [
  { t: 0, y: 0.84, h: 3.2, w: 1.75, az: 0.3, el: -0.05, f: 0.5 }, { t: 3.4, y: 1.06, h: 2.9, w: 1.62, az: 0.24, el: 0, f: 1 }, { t: 5.2, y: 1.08, h: 3.2, w: 1.8, az: 0.45, el: 0.02, f: 1 }, { t: 7.6, y: 1.12, h: 3.5, w: 1.96, az: -0.5, el: 0.02, f: 1 }, { t: 9.4, y: 1.1, h: 3.3, w: 1.85, az: -0.4, el: 0.02, f: 1 }, { t: 10.5, y: 1.04, h: 2.6, w: 1.46, az: 0.1, el: 0.04, f: 1 },
];
// Une tendance en pose : de l'ourlet au visage, puis la silhouette entière.
const POSE_PLAN = [
  { t: 0, y: 0.6, h: 1.6, w: 0.9, az: 0.42, el: -0.02, f: 1 }, { t: 2.4, y: 1.02, h: 2.35, w: 1.3, az: 0.2, el: 0.01, f: 1 }, { t: 6.2, y: 1.05, h: 2.2, w: 1.24, az: -0.08, el: 0.02, f: 1 }, { t: 10.5, y: 1.0, h: 2.45, w: 1.36, az: 0.26, el: 0.05, f: 1 },
];
// Une danse : de face, un peu plus près quand les mains se rejoignent. Le dernier cadre est le premier : la vidéo tourne en boucle. `t` : part de la danse.
const DANCE_PLAN = [
  { t: 0, y: 1.13, h: 3.45, w: 1.94, az: 0.12, el: 0.02, f: 1 }, { t: 0.28, y: 1.15, h: 3.74, w: 2.1, az: -0.06, el: 0.02, f: 1 }, { t: 0.6, y: 1.14, h: 3.55, w: 2, az: 0.04, el: 0.03, f: 1 },
  { t: 0.85, y: 1.12, h: 3.3, w: 1.86, az: -0.08, el: 0.01, f: 1 }, { t: 1, y: 1.13, h: 3.45, w: 1.94, az: 0.12, el: 0.02, f: 1 },
];
const RUN_UP = 1.5; // secondes dansées avant de filmer une boucle : le tissu a déjà son élan
const HOUSE = { mode: 'defiler', z: START_Z, plan: PLAN, seconds: VIDEO.seconds };
// Temps de marche filmé avant l'arrivée, en secondes : court quand la phrase est longue.
const STROLL = { min: 1.5, max: 3.4 };
const lengthOf = (trend) => trend.beats.reduce((sum, { hold, move }) => sum + hold + move, 0) * paceOf(trend).beat;
/**
 * Ce que la vidéo filme : la tendance choisie, sinon le défilé de la maison. Une danse se filme en entier, en boucle.
 * @param {{ animation: string }} look @returns {{ mode: string, z: number, plan: object[], seconds: number, loop?: boolean }} `z` : départ, choisi pour que toute la phrase tienne dans le film
 */
export function sceneFor({ animation }) {
  const trend = Object.hasOwn(TENDANCES, animation) ? TENDANCES[animation] : null;
  if (!trend) return HOUSE;
  if (dances(animation)) { const seconds = lengthOf(trend); return { mode: animation, z: 0, plan: DANCE_PLAN.map((k) => ({ ...k, t: k.t * seconds })), seconds, loop: true }; }
  if (!walks(animation)) return { mode: animation, z: 0, plan: POSE_PLAN, seconds: VIDEO.seconds };
  const stroll = clamp(VIDEO.seconds - lengthOf(trend), STROLL.min, STROLL.max);
  return { mode: animation, z: cueOf(trend) - paceOf(trend).speed * stroll, plan: trend.wide ? WIDE_PLAN : TREND_PLAN, seconds: VIDEO.seconds };
}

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

export async function exportVideo({ studio, look, onProgress, recorder, signal }) {
  const { mode, z: start, plan, seconds, loop = false } = sceneFor(look);
  // `waiting` : on ne filme pas encore, et rien ne doit s'entendre pendant que le tissu prend sa place.
  const clock = { t: 0, waiting: true }, tape = recorder(clock), frames = Math.round(seconds * VIDEO.fps), dt = 1 / VIDEO.fps;
  const shot = ({ x, z }) => { const p = planAt(clock.t, plan); return { ...p, at: [x * p.f, p.y, z * p.f] }; };
  const film = async ({ canvas, shoot }) => {
    // La première image d'une boucle est le premier temps de la danse, à l'image près.
    studio.show.direct(mode, start, loop ? seconds - RUN_UP - dt : 0);
    await settle(studio, loop ? RUN_UP : 0.4);
    if (!loop) studio.show.direct(mode, start);
    const { output, picture, sound } = await openEncoder(canvas), checkpoint = () => { if (signal.aborted) throw signal.reason; };
    let done = false;
    clock.waiting = false;
    try {
      for (let i = 0; i < frames; i++) {
        checkpoint();
        // Le son est noté au demi-pas près.
        clock.t = (i - 0.5) * dt; studio.advance(dt / 2);
        clock.t = i * dt; studio.advance(dt / 2);
        shoot();
        await picture.add(clock.t, dt);
        if (i % 3 === 0) { onProgress(i / frames, canvas); await breathe(); }
      }
      picture.close();
      if (sound) { await sound.add(await tape.render(seconds, SAMPLE_RATE, { loop })); sound.close(); }
      checkpoint();
      await output.finalize();
      checkpoint();
      done = true;
    } finally {
      // L'erreur d'origine compte plus qu'un encodeur déjà fermé.
      if (!done) await output.cancel().catch(() => {});
    }
    return { blob: new Blob([output.target.buffer], { type: 'video/mp4' }), ext: 'mp4' };
  };
  try { return await onSet(studio, { ...VIDEO, shot }, film); } finally { tape.stop(); }
}
