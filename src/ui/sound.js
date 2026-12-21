// Bande-son synthétisée : machine à coudre, fils, pas et flashs. Aucun fichier audio.
const NOISE_SECONDS = 1;

function createKit(ctx, out) {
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
  const BASS = [55, 55, 65.4, 49];
  return {
    point: (t) => { hiss(t, { from: 2600, q: 4, peak: 0.1, decay: 0.022 }); tone(t, { from: 190, to: 90, peak: 0.09, decay: 0.03 }); },
    tissage: (t) => { hiss(t, { from: 300, to: 2400, q: 2, peak: 0.12, attack: 0.9, decay: 1.2 }); },
    envol: (t) => { hiss(t, { from: 700, to: 3600, q: 1.4, peak: 0.14, attack: 0.5, decay: 1.5 }); },
    pose: (t) => { tone(t, { from: 392, to: 392, peak: 0.12, decay: 0.35 }); tone(t + 0.08, { from: 587, to: 587, peak: 0.1, decay: 0.5 }); },
    fin: (t) => { [523, 659, 784].forEach((f, i) => tone(t + i * 0.07, { from: f, peak: 0.08, decay: 0.45 })); },
    clic: (t) => { tone(t, { from: 900, to: 500, peak: 0.05, decay: 0.04 }); },
    flash: (t) => { [0, 0.36, 0.66, 0.98].forEach((d) => { hiss(t + d, { from: 4200, q: 0.8, peak: 0.16, decay: 0.05 }); hiss(t + d + 0.07, { from: 2400, q: 0.8, peak: 0.1, decay: 0.06 }); }); },
    // Chaque pas du mannequin donne le temps : le défilé et la musique restent toujours ensemble.
    pas: (t, n) => {
      tone(t, { from: 130, to: 42, peak: 0.5, decay: 0.22 });
      if (n % 2) { hiss(t, { from: 1700, q: 0.7, peak: 0.22, decay: 0.13 }); tone(t, { type: 'triangle', from: 210, to: 160, peak: 0.12, decay: 0.09 }); }
      [0.333, 0.5].forEach((d, i) => hiss(t + d, { type: 'highpass', from: 7200, peak: i ? 0.05 : 0.08, decay: 0.035 }));
      tone(t + 0.333, { type: 'triangle', from: BASS[(n >> 1) % 4] * 2, peak: 0.2, decay: 0.26 });
    },
  };
}

const master = (ctx, volume) => { const c = ctx.createDynamicsCompressor(), g = ctx.createGain(); g.gain.value = volume; g.connect(c).connect(ctx.destination); return g; };

export function createSound() {
  let ctx = null, kit = null, out = null, on = true, last = 0, steps = 0, tape = null;
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  return {
    // Les navigateurs n'autorisent le son qu'après un premier geste.
    wake() { if (!AC) return; if (!ctx) { ctx = new AC(); out = master(ctx, on ? 0.6 : 0); kit = createKit(ctx, out); } if (ctx.state === 'suspended') ctx.resume().catch(() => { /* refusé : le prochain geste réessaie */ }); },
    setOn(value) { on = value; if (out) out.gain.setTargetAtTime(on ? 0.6 : 0, ctx.currentTime, 0.02); },
    play(name) {
      const n = name === 'pas' ? steps++ : 0;
      if (tape) { tape.events.push({ name, t: tape.clock.t, n }); return; }
      if (!kit || !on || ctx.state !== 'running') return;
      if (name === 'point') { if (ctx.currentTime - last < 0.03) return; last = ctx.currentTime; }
      kit[name]?.(ctx.currentTime + 0.005, n);
    },
    // Pendant un tournage, les sons sont notés sur l'horloge du film puis mixés d'un coup.
    record(clock) {
      tape = { clock, events: [] }; steps = 0;
      const mine = tape;
      return {
        stop() { if (tape === mine) tape = null; },
        render(seconds, rate) {
          const off = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate), gain = master(off, 0.7), k = createKit(off, gain);
          mine.events.filter((e) => e.t < seconds - 0.1).forEach((e) => k[e.name]?.(e.t + 0.005, e.n));
          gain.gain.setValueAtTime(0.7, seconds - 0.8); gain.gain.linearRampToValueAtTime(0.0001, seconds - 0.02);
          return off.startRendering();
        },
      };
    },
  };
}
