// Le temps d'une phrase de mouvement : quand chaque pose tombe, vers laquelle le corps va, et comment tourne le plateau.
// Les gestes eux-mêmes sont animés dans Blender (tools/mouvements), sur ces mêmes temps.
import { clamp } from '../core/sdf.js';

const DEG = Math.PI / 180, FULL = 360;
// Départ vif, arrivée posée : le geste se lit, puis s'arrête net.
const settle = (t) => { const k = clamp(t); return k * k * k * (k * (6 * k - 15) + 10); };

/**
 * @param {{ hold: number, move: number, turn?: number }[]} beats
 *   `hold` et `move` en temps : pose tenue, et passage qui y mène ; `turn` : angle du plateau en degrés, celui du temps précédent par défaut
 * @param {{ beat: number, loop?: boolean, arrival?: boolean }} options `beat` : durée d'un temps, en secondes ; `arrival` : la phrase commence par le passage vers sa première pose
 * @returns {{ duration: number, marks: number[], at: (t: number) => { turn: number, index: number, aim: number } }}
 *   `marks` : moment où chaque pose tombe ; `index` : pose tenue, -1 avant la première ; `aim` : pose vers laquelle le corps va, dès que la précédente se défait
 */
export function createPhrase(beats, { beat, loop = true, arrival = false }) {
  const steps = beats.reduce((out, { hold, move, turn }) => [...out, { hold: hold * beat, move: move * beat, turn: turn ?? out.at(-1)?.turn ?? 0 }], []);
  const marks = steps.reduce((out, { hold }, i) => [...out, out[i] + hold + (steps[i + 1]?.move ?? 0)], [arrival ? steps[0].move : 0]), end = marks.pop();
  const duration = loop ? end + steps[0].move : end, lap = loop ? FULL * Math.round(steps.at(-1).turn / FULL) : 0;
  return {
    duration, marks,
    at(t) {
      const cycle = loop ? Math.floor(t / duration) : 0, now = loop ? t - cycle * duration : clamp(t, 0, duration);
      const index = marks.findLastIndex((m) => m <= now + 1e-9), to = (turn) => (cycle * lap + turn) * DEG;
      if (index < 0) return { turn: to(steps[0].turn), index, aim: 0 };
      const here = steps[index], after = steps[index + 1] ?? (loop ? { ...steps[0], turn: steps[0].turn + lap } : here);
      const k = after === here || after.move === 0 ? 0 : clamp((now - marks[index] - here.hold) / after.move);
      return { turn: to(here.turn + (after.turn - here.turn) * settle(k)), index, aim: k > 0 ? (index + 1) % steps.length : index };
    },
  };
}
