// Horloge d'animation : toutes les transitions avancent avec le temps de la scène, pas celui de l'écran.
export const easing = {
  linear: (t) => t, inOut: (t) => t * t * (3 - 2 * t), out: (t) => 1 - (1 - t) ** 3, in: (t) => t ** 3,
  inOutStrong: (t) => (t < 0.5 ? 8 * t ** 4 : 1 - 8 * (1 - t) ** 4),
  back: (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2,
};

export function createTimeline() {
  let active = [];
  return {
    get busy() { return active.length > 0; },
    // Joue `step(0→1)` pendant `duration` secondes. Une même `key` remplace la transition en cours.
    run(duration, step, { ease = easing.inOut, delay = 0, key = null } = {}) {
      if (key) active.filter((t) => t.key === key).forEach((t) => t.resolve(false));
      if (key) active = active.filter((t) => t.key !== key);
      return new Promise((resolve) => { active = [...active, { time: -delay, duration, step, ease, key, resolve }]; });
    },
    cancel(key) { active.filter((t) => t.key === key).forEach((t) => t.resolve(false)); active = active.filter((t) => t.key !== key); },
    update(dt) {
      const now = active;
      const next = now.map((t) => ({ ...t, time: t.time + dt }));
      active = next.filter((t) => t.time < t.duration);
      for (const t of next) if (t.time >= 0) t.step(t.ease(Math.min(1, t.duration > 0 ? t.time / t.duration : 1)));
      next.filter((t) => t.time >= t.duration).forEach((t) => t.resolve(true));
    },
  };
}
// Rapproche une valeur de son but sans à-coup, quelle que soit la cadence d'affichage.
export const damp = (from, to, rate, dt) => to + (from - to) * Math.exp(-rate * dt);
