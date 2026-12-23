// Le son des danses, sur un faux contexte audio : chaque note est notée avec son heure, rien n'est joué.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COUNTS, DANSES } from '../src/body/danses.js';
import { createMannequin } from '../src/body/mannequin.js';
import { paceOf, TENDANCES } from '../src/body/tendances.js';
import { exportVideo, VIDEO } from '../src/export/video.js';
import { createKit } from '../src/ui/instruments.js';
import { notesOf, RYTHMES } from '../src/ui/rythmes.js';
import { createSound } from '../src/ui/sound.js';
import { createScene, geo } from './gestes.js';

// L'encodeur : il compte les images et garde la bande-son.
const made = vi.hoisted(() => ({ frames: 0, sound: null }));
vi.mock('mediabunny', () => {
  class Source { add(...args) { if (typeof args[0] === 'number') made.frames++; else [made.sound] = args; return Promise.resolve(); } close() {} }
  class Output { constructor() { this.target = { buffer: new ArrayBuffer(8) }; } addVideoTrack() {} addAudioTrack() {} start() { return Promise.resolve(); } finalize() { return Promise.resolve(); } cancel() { return Promise.resolve(); } }
  return { Quality: class {}, Mp4OutputFormat: class {}, BufferTarget: class {}, CanvasSource: Source, AudioBufferSource: Source, Output, getFirstEncodableVideoCodec: async () => 'avc', getFirstEncodableAudioCodec: async () => 'aac' };
});

const RATE = 48000, BEAT = 0.5;
/** Un paramètre audio refuse, comme le vrai, une rampe exponentielle vers zéro ou une heure négative. */
const param = (log) => { const check = (v, t) => { if (!(Number.isFinite(v) && Number.isFinite(t) && t >= 0)) throw new RangeError(`réglage audio invalide : ${v} à ${t}`); }; return {
  value: 0, setValueAtTime(v, t) { check(v, t); log.last = v; }, linearRampToValueAtTime: check, setTargetAtTime: check,
  exponentialRampToValueAtTime(v, t) { check(v, t); if (!(v > 0)) throw new RangeError('rampe exponentielle vers zéro'); },
}; };
class FakeBuffer { constructor({ length, numberOfChannels, sampleRate }) { Object.assign(this, { length, numberOfChannels, sampleRate, duration: length / sampleRate }); this.data = Array.from({ length: numberOfChannels }, () => new Float32Array(length)); } getChannelData(c) { return this.data[c]; } copyToChannel(from, c) { this.data[c].set(from); } }
class FakeContext {
  constructor(channels = 2, length = RATE, sampleRate = RATE) { Object.assign(this, { sampleRate, currentTime: 0, state: 'running', destination: {}, length, channels, starts: [] }); contexts.push(this); }
  node(more = {}) { const log = {}, node = { connect: (to) => to, gain: param(log), frequency: param(log), detune: param(log), Q: param(log), pan: param(log), ...more }; return node; }
  source() { return this.node({ start: (t = 0) => { if (!(t >= 0)) throw new RangeError(`départ ${t}`); this.starts.push(t); }, stop() {} }); }
  createOscillator() { return this.source(); } createBufferSource() { return this.source(); }
  createGain() { return this.node(); } createBiquadFilter() { return this.node(); } createDynamicsCompressor() { return this.node(); } createStereoPanner() { return this.node(); }
  createBuffer(numberOfChannels, length, sampleRate) { return new FakeBuffer({ numberOfChannels, length, sampleRate }); }
  resume() { return Promise.resolve(); }
  // Le rendu marque chaque départ de note, pour voir où il tombe dans le fichier.
  startRendering() { const b = new FakeBuffer({ numberOfChannels: this.channels, length: this.length, sampleRate: this.sampleRate }); this.starts.forEach((t) => { const i = Math.round(t * this.sampleRate); if (i < b.length) b.data.forEach((d) => { d[i] = 1; }); }); return Promise.resolve(b); }
}
let contexts = [];
beforeEach(() => { contexts = []; vi.stubGlobal('AudioContext', FakeContext); vi.stubGlobal('OfflineAudioContext', FakeContext); vi.stubGlobal('AudioBuffer', FakeBuffer); });
afterEach(() => vi.unstubAllGlobals());
const cue = (id, n, late = 0) => ({ name: 'rythme', id, n, beat: BEAT, late });
const awake = () => { const sound = createSound(); sound.wake(); return { sound, ctx: contexts[0] }; };

describe('le son des danses', () => {
  it('a un instrument pour chaque voix écrite', () => {
    const ctx = new FakeContext(), kit = createKit(ctx, {});
    for (const id of Object.keys(RYTHMES)) for (let n = 0; n < COUNTS; n++) expect(() => kit.rythme(1, n, { id, beat: BEAT })).not.toThrow();
    expect(ctx.starts.length).toBeGreaterThan(200);
  });
  it('tombe toujours au même moment, que l’image soit en avance ou en retard', () => {
    const { sound, ctx } = awake(), first = (late) => { ctx.starts.length = 0; ctx.currentTime = 4 + late; sound.play(cue('mesure', 0, late)); return Math.min(...ctx.starts); };
    [0.004, 0.011, 0.016].forEach((late) => expect(first(late)).toBeCloseTo(first(0), 6));
  });
  it('se tait quand le son est coupé', () => {
    const { sound, ctx } = awake(); ctx.starts.length = 0; sound.setOn(false); sound.play(cue('fil', 0)); expect(ctx.starts).toEqual([]);
    sound.setOn(true); sound.play(cue('fil', 0)); expect(ctx.starts.length).toBeGreaterThan(0);
  });
  it('se filme en boucle : la fin des notes déborde sur le début, sans fondu', async () => {
    const seconds = COUNTS * BEAT, sound = createSound(), clock = { t: 0 }, tape = sound.record(clock);
    for (let n = 0; n < COUNTS; n++) { clock.t = n * BEAT + 0.008; sound.play(cue('mesure', n, 0.008)); } tape.stop();
    const film = await tape.render(seconds, RATE, { loop: true }), off = contexts.at(-1), heard = film.getChannelData(0), at = (t) => heard[Math.round(t * RATE)];
    expect(film.length).toBe(seconds * RATE); expect(film.numberOfChannels).toBe(2); expect(off.length).toBe(2 * seconds * RATE);
    for (let n = 0; n < COUNTS; n++) if (notesOf('mesure', n).some((v) => v.at === 0)) expect([n, at(n * BEAT + 0.005)]).toEqual([n, 1]);
    // Un son commencé avant le premier cadre se retrouve à la fin, pas à une heure négative.
    const early = sound.record(clock); clock.t = 0; sound.play(cue('fil', 0, 0.02)); early.stop();
    await expect(early.render(seconds, RATE, { loop: true })).resolves.toMatchObject({ length: seconds * RATE });
  });
  it('garde la bande des autres films : un son par pas, et un fondu à la fin', async () => {
    const sound = createSound(), clock = { t: 0 }, tape = sound.record(clock); [0, 1, 2, 9.95].forEach((t) => { clock.t = t; sound.play('pas'); }); tape.stop();
    const film = await tape.render(10, RATE); expect(film.length).toBe(10 * RATE); expect(Math.max(...contexts.at(-1).starts)).toBeLessThan(3);
  });
});

/** Tourne la vraie vidéo d'une tendance, sans image. `heard` : chaque son, avec l'heure du film. */
async function shoot(id, { signal = new AbortController().signal } = {}) {
  const sound = createSound(), heard = []; sound.wake(); const [live] = contexts.slice(-1); live.starts.length = 0; Object.assign(made, { frames: 0, sound: null });
  let clock = null; vi.stubGlobal('setTimeout', setImmediate); // les pauses laissées au navigateur ne servent à rien ici
  const scene = createScene({ body: createMannequin(geo), hear: (value) => { sound.play(value); if (!clock.waiting) heard.push({ value, t: clock.t }); } }), still = () => {};
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => new Proxy({}, { get: (o, k) => o[k] ?? (k === 'measureText' ? () => ({ width: 10 }) : still), set: (o, k, v) => { o[k] = v; return true; } }) }) });
  const studio = { show: scene.show, advance: scene.advance, render: still, size: () => ({ w: 1, h: 1 }), resize: still, rig: { film: still }, renderer: { domElement: {}, getPixelRatio: () => 1, setPixelRatio: still, setSize: still } };
  const recorder = (c) => { clock = c; return sound.record(c); };
  await exportVideo({ studio, look: { animation: id }, onProgress: still, recorder, signal });
  return { heard, live, sound };
}

describe('le tournage', () => {
  it('enregistre la bande de chaque tendance, sans rien jouer dans la salle', async () => {
    for (const id of ['defiler', ...Object.keys(TENDANCES).filter((k) => TENDANCES[k].kind !== 'salut')]) {
      const { live, heard } = await shoot(id);
      expect([id, live.starts.length, made.sound?.duration.toFixed(3), heard.length > 2]).toEqual([id, 0, (made.frames / VIDEO.fps).toFixed(3), true]);
    }
  }, 60000);
  it('note les vingt temps d’une danse une seule fois, le premier sur la première image', async () => {
    for (const [id, dance] of Object.entries(DANSES)) {
      const { heard } = await shoot(id), beats = heard.filter(({ value }) => value.name === 'rythme'), { beat } = paceOf(dance);
      expect(beats.map(({ value }) => value.n % COUNTS)).toEqual(Array.from({ length: COUNTS }, (_, n) => n));
      beats.forEach(({ value, t }, n) => expect([id, n, t - value.late]).toEqual([id, n, expect.closeTo(n * beat, 5)]));
    }
  }, 30000);
  it('rend le son à la salle quand on l’arrête en route', async () => {
    const stop = new AbortController(); stop.abort(new Error('arrêté')); await expect(shoot('fil', { signal: stop.signal })).rejects.toThrow('arrêté');
  });
});
