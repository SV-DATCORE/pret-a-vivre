// Bande-son synthétisée : machine à coudre, fils, pas, flashs et rythmes des danses. Aucun fichier audio.
import { createKit } from './instruments.js';

const master = (ctx, volume) => { const c = ctx.createDynamicsCompressor(), g = ctx.createGain(); g.gain.value = volume; g.connect(c).connect(ctx.destination); return g; };

const LEAD = 0.03; // un rythme se joue avec cette avance : l'image tombe un peu avant ou un peu après le temps, la musique jamais
// Une vidéo qui tourne en boucle : la fin des notes déborde sur le début. On joue deux tours et on garde le second.
const lapped = (buffer, seconds) => {
  const { sampleRate: rate, numberOfChannels } = buffer, length = Math.round(seconds * rate), out = new AudioBuffer({ length, numberOfChannels, sampleRate: rate });
  for (let c = 0; c < numberOfChannels; c++) out.copyToChannel(buffer.getChannelData(c).subarray(buffer.length - length), c);
  return out;
};

export function createSound() {
  let ctx = null, kit = null, out = null, on = true, last = 0, steps = 0, tape = null;
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  return {
    // Les navigateurs n'autorisent le son qu'après un premier geste.
    wake() { if (!AC) return; if (!ctx) { ctx = new AC(); out = master(ctx, on ? 0.6 : 0); kit = createKit(ctx, out); } if (ctx.state === 'suspended') ctx.resume().catch(() => { /* refusé : le prochain geste réessaie */ }); },
    setOn(value) { on = value; if (out) out.gain.setTargetAtTime(on ? 0.6 : 0, ctx.currentTime, 0.02); },
    /** @param {string|{ name: string, n?: number, late?: number }} cue un son, ou un temps de rythme : `n` son rang, `late` retard de l'image sur lui, en secondes */
    play(cue) {
      const { name, late = 0, ...more } = typeof cue === 'string' ? { name: cue } : cue, n = more.n ?? (name === 'pas' ? steps++ : 0);
      if (tape) { if (!tape.clock.waiting) tape.events.push({ name, t: tape.clock.t - late, n, more }); return; }
      if (!kit || !on || ctx.state !== 'running') return;
      if (name === 'point') { if (ctx.currentTime - last < 0.03) return; last = ctx.currentTime; }
      kit[name]?.(ctx.currentTime + (name === 'rythme' ? Math.max(0, LEAD - late) : 0.005), n, more);
    },
    // Pendant un tournage, les sons sont notés sur l'horloge du film puis mixés d'un coup. Avant la première image (`clock.waiting`), ils sont perdus.
    record(clock) {
      tape = { clock, events: [] }; steps = 0;
      const mine = tape;
      return {
        stop() { if (tape === mine) tape = null; },
        /** @param {number} seconds @param {number} rate @param {{ loop?: boolean }} [options] `loop` : la fin s'enchaîne avec le début, sans fondu */
        async render(seconds, rate, { loop = false } = {}) {
          const laps = loop ? 2 : 1, off = new OfflineAudioContext(2, Math.ceil(laps * seconds * rate), rate), gain = master(off, 0.7), k = createKit(off, gain);
          const heard = loop ? mine.events.flatMap((e) => [0, 1].map((lap) => ({ ...e, t: ((e.t + seconds) % seconds) + lap * seconds }))) : mine.events.filter((e) => e.t < seconds - 0.1);
          // Le premier demi-pas tombe juste avant la première image.
          heard.forEach((e) => k[e.name]?.(Math.max(0, e.t + 0.005), e.n, e.more));
          if (loop) return lapped(await off.startRendering(), seconds);
          gain.gain.setValueAtTime(0.7, seconds - 0.8); gain.gain.linearRampToValueAtTime(0.0001, seconds - 0.02);
          return off.startRendering();
        },
      };
    },
  };
}
