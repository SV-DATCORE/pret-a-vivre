// Les instruments de l'atelier, tous synthétisés : machine à coudre, fils, pas, flashs, et l'orchestre des danses.
import { notesOf } from './rythmes.js';

const NOISE_SECONDS = 1;

/** Les sons de l'atelier, joués à un instant précis du contexte. @param {BaseAudioContext} ctx @param {AudioNode} out */
export function createKit(ctx, out) {
  const noise = ctx.createBuffer(1, ctx.sampleRate * NOISE_SECONDS, ctx.sampleRate), data = noise.getChannelData(0);
  let seed = 7;
  for (let i = 0; i < data.length; i++) { seed = (seed * 16807) % 2147483647; data[i] = (seed / 2147483647) * 2 - 1; }
  const envelope = (t, peak, attack, decay) => { const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay); g.connect(out); return g; };
  const hiss = (t, { type = 'bandpass', from, to = from, q = 1, peak, attack = 0.002, decay }) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    s.buffer = noise; s.loop = true; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + attack + decay);
    s.connect(f).connect(envelope(t, peak, attack, decay)); s.start(t, (t * 0.37) % 0.5); s.stop(t + attack + decay + 0.02);
  };
  const tone = (t, { type = 'sine', from, to = from, peak, attack = 0.004, decay }) => {
    const o = ctx.createOscillator();
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + attack + decay);
    o.connect(envelope(t, peak, attack, decay)); o.start(t); o.stop(t + attack + decay + 0.02);
  };
  const shutter = (t) => { hiss(t, { from: 4200, q: 0.8, peak: 0.16, decay: 0.05 }); hiss(t + 0.07, { from: 2400, q: 0.8, peak: 0.1, decay: 0.06 }); };
  const BASS = [55, 55, 65.4, 49];
  const band = createBand({ ctx, out, hiss, tone, envelope });
  return {
    point: (t) => { hiss(t, { from: 2600, q: 4, peak: 0.1, decay: 0.022 }); tone(t, { from: 190, to: 90, peak: 0.09, decay: 0.03 }); },
    tissage: (t) => { hiss(t, { from: 300, to: 2400, q: 2, peak: 0.12, attack: 0.9, decay: 1.2 }); },
    envol: (t) => { hiss(t, { from: 700, to: 3600, q: 1.4, peak: 0.14, attack: 0.5, decay: 1.5 }); },
    pose: (t) => { tone(t, { from: 392, to: 392, peak: 0.12, decay: 0.35 }); tone(t + 0.08, { from: 587, to: 587, peak: 0.1, decay: 0.5 }); },
    fin: (t) => { [523, 659, 784].forEach((f, i) => tone(t + i * 0.07, { from: f, peak: 0.08, decay: 0.45 })); },
    // La table lumineuse : elle monte, le tube s'allume, le papier se pose, les plombs le tiennent.
    table: (t) => { tone(t, { from: 58, to: 92, peak: 0.16, attack: 0.5, decay: 0.7 }); hiss(t, { type: 'lowpass', from: 220, to: 420, peak: 0.09, attack: 0.6, decay: 0.5 }); tone(t + 1.02, { from: 96, to: 48, peak: 0.24, decay: 0.16 }); },
    lampe: (t) => { [0, 0.09, 0.21, 0.4].forEach((d) => hiss(t + d, { from: 5200, q: 3, peak: 0.04, decay: 0.02 })); tone(t + 0.36, { type: 'triangle', from: 200, peak: 0.022, attack: 0.12, decay: 0.8 }); },
    papier: (t) => { hiss(t, { from: 1800, to: 4600, q: 0.7, peak: 0.1, attack: 0.16, decay: 0.42 }); hiss(t + 0.42, { from: 900, q: 0.8, peak: 0.12, decay: 0.09 }); },
    // Une page du carnet : elle se soulève, passe, et retombe.
    page: (t) => { hiss(t, { from: 1500, to: 3900, q: 0.6, peak: 0.075, attack: 0.3, decay: 0.42 }); hiss(t + 0.78, { from: 760, q: 0.7, peak: 0.1, decay: 0.12 }); },
    plomb: (t) => { tone(t, { from: 170, to: 84, peak: 0.2, decay: 0.09 }); hiss(t, { from: 2900, q: 5, peak: 0.05, decay: 0.03 }); },
    trace: (t) => { hiss(t, { from: 3000, to: 5200, q: 6, peak: 0.045, attack: 0.3, decay: 1.4 }); },
    // Une paire de lames : elles glissent, puis se ferment.
    ciseaux: (t) => { hiss(t, { type: 'highpass', from: 4200, to: 7400, q: 3, peak: 0.075, attack: 0.09, decay: 0.12 }); tone(t + 0.19, { type: 'triangle', from: 3100, to: 2500, peak: 0.03, decay: 0.05 }); hiss(t + 0.19, { from: 5600, q: 2, peak: 0.1, decay: 0.035 }); },
    etoffe: (t) => { hiss(t, { from: 500, to: 2100, q: 1.2, peak: 0.1, attack: 0.35, decay: 0.7 }); [660, 880].forEach((f, i) => tone(t + 0.1 + i * 0.12, { from: f, peak: 0.035, attack: 0.08, decay: 0.7 })); },
    couture: (t) => { for (let k = 0; k < 9; k++) { hiss(t + k * 0.075, { from: 2600, q: 4, peak: 0.07, decay: 0.02 }); tone(t + k * 0.075, { from: 190, to: 90, peak: 0.06, decay: 0.026 }); } },
    clic: (t) => { tone(t, { from: 900, to: 500, peak: 0.05, decay: 0.04 }); },
    declic: shutter,
    flash: (t) => { [0, 0.36, 0.66, 0.98].forEach((d) => shutter(t + d)); },
    // Chaque pas du mannequin donne le temps : le défilé et la musique restent toujours ensemble.
    pas: (t, n) => {
      tone(t, { from: 130, to: 42, peak: 0.5, decay: 0.22 });
      if (n % 2) { hiss(t, { from: 1700, q: 0.7, peak: 0.22, decay: 0.13 }); tone(t, { type: 'triangle', from: 210, to: 160, peak: 0.12, decay: 0.09 }); }
      [0.333, 0.5].forEach((d, i) => hiss(t + d, { type: 'highpass', from: 7200, peak: i ? 0.05 : 0.08, decay: 0.035 }));
      tone(t + 0.333, { type: 'triangle', from: BASS[(n >> 1) % 4] * 2, peak: 0.2, decay: 0.26 });
    },
    /** Un temps de rythme. `beat` : sa durée, en secondes. */
    rythme: (t, n, { id, beat }) => notesOf(id, n).forEach(({ voice, at, force, notes }) => band[voice](t + at * beat, force, notes, beat)),
  };
}

const ECHO = [[0, 1, 0.12], [0.75, 0.34, -0.5], [1.5, 0.14, 0.5]]; // une mélodie se répète, plus loin : temps d'attente, force, côté

// L'orchestre des danses. Chaque voix : instant, force, fréquences, durée d'un temps.
function createBand({ ctx, out, hiss, tone, envelope }) {
  const aside = (pan) => { const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(out); return p; };
  // Une corde ou une nappe : un son riche, dont le filtre se referme.
  const string = (t, hz, { type = 'sawtooth', cut, to = cut, peak, attack = 0.004, decay, pan = 0, detune = 0 }) => {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), end = t + attack + decay;
    o.type = type; o.frequency.value = hz; o.detune.value = detune; f.type = 'lowpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(cut, t); f.frequency.exponentialRampToValueAtTime(to, end);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, end);
    o.connect(f).connect(g).connect(pan ? aside(pan) : out); o.start(t); o.stop(end + 0.02);
  };
  const clap = (t, k) => { [0, 0.011, 0.023].forEach((d, i) => hiss(t + d, { from: 1500, q: 0.9, peak: (i === 2 ? 0.24 : 0.14) * k, decay: i === 2 ? 0.13 : 0.012 })); };
  return {
    kick: (t, k) => { tone(t, { from: 150, to: 44, peak: 0.48 * k, decay: 0.21 }); hiss(t, { from: 3200, q: 0.8, peak: 0.06 * k, decay: 0.012 }); },
    clap,
    // Les deux lames glissent, puis se ferment.
    lame: (t, k) => { clap(t, 0.7 * k); [0, 0.05].forEach((d, i) => { hiss(t + d, { type: 'highpass', from: 5200 + 1800 * i, q: 5, peak: 0.075 * k, decay: 0.05 }); tone(t + d, { type: 'triangle', from: 3300 + 700 * i, to: 2700, peak: 0.022 * k, decay: 0.045 }); }); },
    hat: (t, k) => hiss(t, { type: 'highpass', from: 7600, peak: 0.1 * k, decay: 0.05 }),
    aiguille: (t, k) => hiss(t, { from: 5400, q: 3, peak: 0.075 * k, decay: 0.022 }),
    bois: (t, k) => { tone(t, { type: 'triangle', from: 840, to: 760, peak: 0.14 * k, decay: 0.05 }); hiss(t, { from: 2100, q: 3, peak: 0.06 * k, decay: 0.02 }); },
    bass: (t, k, [hz]) => { tone(t, { from: hz / 2, peak: 0.27 * k, decay: 0.2 }); string(t, hz / 2, { cut: 900, to: 180, peak: 0.13 * k, decay: 0.17 }); },
    // Un tronc creux que l'on frappe : la note tombe de haut.
    log: (t, k, [hz]) => { tone(t, { from: hz * 0.86, to: hz / 2, peak: 0.36 * k, decay: 0.34 }); string(t, hz / 2, { type: 'triangle', cut: 700, to: 200, peak: 0.12 * k, decay: 0.22 }); },
    stab: (t, k, notes) => notes.forEach((hz, i) => string(t, hz * 2, { cut: 2300, to: 500, peak: 0.07 * k, decay: 0.17, pan: (i - 1) * 0.35 })),
    nappe: (t, k, notes, beat) => notes.forEach((hz, i) => [-6, 6].forEach((detune) => string(t, hz * 2, { cut: 900, to: 420, peak: 0.032 * k, attack: 0.09, decay: 3.4 * beat, detune, pan: (i - 1.5) * 0.3 }))),
    pluck: (t, k, [hz], beat) => ECHO.forEach(([wait, force, pan]) => { string(t + wait * beat, hz * 2, { type: 'triangle', cut: 4200, to: 700, peak: 0.17 * k * force, decay: 0.24, pan }); string(t + wait * beat, hz * 4, { type: 'sine', cut: 6000, peak: 0.03 * k * force, decay: 0.09, pan }); }),
  };
}
