// Les accents d'une tendance : la caméra part avec le geste, l'éclair tombe avec la pose, la musique bat les temps et le tissu suit le ralenti.
import { damp, easing } from '../core/tween.js';

const FLASH = 0.42, SPEED = 2.2, SETTLE = 3, BASE = 'tenue';

/**
 * @param {object} parts
 * @param {() => void} [parts.change] échange la tenue contre sa seconde version
 * @param {boolean} [parts.calm] le visiteur préfère moins de mouvement : ni éclair, ni changement de cadre
 */
export function createAccents({ director, stage, rig, timeline, emit, change = () => {}, calm = false }) {
  // `cue` : tendance jouée ; `framed` : elle peut conduire la caméra ; `base` : cadre des temps qui n'en demandent pas.
  const silent = { cue: null, framed: false, base: BASE, said: -1, aimed: -1, framing: null, pulse: 0 };
  let now = silent, pace = 1;
  const straight = () => rig.orbit.az === 0 && rig.orbit.el === 0;
  const pop = () => {
    if (calm) return;
    emit('sound', 'declic');
    timeline.run(FLASH, (t) => stage.flash((1 - t) ** 3), { ease: easing.linear, key: 'flash' });
  };
  const frame = ({ shot = now.base, speed = SPEED } = {}) => {
    if (!now.framed || shot === now.framing || !straight()) return;
    if (calm && now.framing) return;
    now = { ...now, framing: shot };
    rig.to(shot, { speed });
  };
  const slowed = (beat) => beat?.slow ?? now.cue?.slow ?? 1;

  return {
    /** Vitesse du temps pour le tissu : 1 en direct, moins au ralenti. */
    get pace() { return pace; },
    /** Prend une tendance en charge, ou aucune. `at` : la vitesse du tissu s'installe d'un coup. */
    play(cue, { framed = false, base = cue?.shot, at = false } = {}) {
      now = { ...silent, cue: cue ?? null, framed, base: base ?? BASE, pulse: cue?.rhythm ? -1 : 0 };
      if (at) pace = slowed();
    },
    /** La phrase commence : sur une piste, le cadre de l'arrivée est déjà pris. */
    open(framing) { now = { ...now, said: -1, aimed: -1, pulse: 0, framing, base: framing }; },
    /** @param {{ beat: number, aim: number, time: number, playing: boolean, dt: number }} seen place dans la phrase */
    update({ beat, aim, time, playing, dt }) {
      const { cue } = now, heading = playing ? cue?.beats[aim] : null;
      pace = damp(pace, slowed(heading), SETTLE, dt);
      if (!cue || !playing) return;
      if (aim !== now.aimed) { now = { ...now, aimed: aim }; frame(heading); }
      if (beat !== now.said) { now = { ...now, said: beat }; if (cue.beats[beat]?.change) change(); if (cue.beats[beat]?.flash) pop(); }
      const lasts = director.beat(director.state.mode), pulse = Math.floor((time / lasts) * (cue.pulse ?? 1) + 1e-6);
      if (pulse === now.pulse) return;
      now = { ...now, pulse };
      // Une danse a sa musique ; les autres gestes battent le pas.
      emit('sound', cue.rhythm ? { name: 'rythme', id: cue.rhythm, n: pulse, beat: lasts, late: Math.max(0, time - pulse * lasts) } : 'pas');
    },
  };
}
