// Le voyage : six haltes sur un même fil. Logique pure, sans écran ni 3D.
export const STOPS = ['seuil', 'aiguille', 'toile', 'couleur', 'defile', 'atelier'];
export const LAST = STOPS.length - 1;
// `REST` : silence après lequel un geste est fini ; `COMMIT` : poussée qui engage la halte suivante ; `INSIST` : poussée qui interrompt un trajet.
const REST = 0.16, COMMIT = 0.12, INSIST = 0.4, FOLLOW = 3.2, SETTLE = 2.4, NEAR = 0.05;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const smooth = (t) => { const x = clamp(t, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); };
/** Part de chemin parcourue entre `a` et `b`, adoucie. */
export const span = (t, a, b) => smooth((t - a) / (b - a));

/**
 * Position `t` sur le fil, de 0 (seuil) à 5 (atelier). La molette et le doigt poussent ; au repos, on rejoint la halte voulue.
 * @param {{ calm?: boolean, start?: number }} options `calm` : pas de travelling, on passe d'une halte à l'autre.
 */
export function createVoyage({ calm = false, start = 0 } = {}) {
  let t = start, goal = start, anchor = start, idle = 9, ride = null, extra = 0;
  const rest = () => { const moved = goal - anchor; return Math.abs(moved) < COMMIT ? Math.round(anchor) : clamp(moved > 0 ? Math.ceil(goal - 0.02) : Math.floor(goal + 0.02), 0, LAST); };
  return {
    get t() { return t; }, get stop() { return clamp(Math.round(t), 0, LAST); }, get moving() { return Boolean(ride) || Math.abs(goal - t) > 0.004; },
    /** Avance ou recule librement ; un geste reprend toujours la main sur un trajet en cours. */
    push(delta) {
      if (calm) { if (Math.abs(delta) > 0.02 && idle > REST) this.go(clamp(Math.round(t) + Math.sign(delta), 0, LAST)); idle = 0; return; }
      if (ride) {
        // L'élan du même geste est absorbé ; insister, ou revenir en arrière, reprend la main.
        extra = Math.sign(delta) === Math.sign(ride.to - ride.from) ? extra + Math.abs(delta) : INSIST;
        if (extra < INSIST) return;
        anchor = Math.round(ride.to - Math.sign(delta) * 0.01); ride = null; goal = t;
      }
      if (idle > REST && !extra) anchor = Math.round(goal);
      goal = clamp(goal + delta, 0, LAST); idle = 0;
    },
    go(index) {
      const to = clamp(Math.round(index), 0, LAST), distance = Math.abs(to - t);
      if (calm) { t = goal = anchor = to; ride = null; return; }
      if (distance < 0.002) return;
      ride = { from: t, to, clock: 0, length: 1.7 + 1.7 * Math.sqrt(distance) }; goal = to; anchor = to; extra = 0;
    },
    update(dt) {
      idle += dt;
      if (ride) {
        ride = { ...ride, clock: ride.clock + dt };
        t = ride.from + (ride.to - ride.from) * smooth(ride.clock / ride.length);
        if (ride.clock >= ride.length) { t = ride.to; ride = null; }
        return t;
      }
      if (idle > REST) {
        const to = rest();
        extra = 0;
        if (Math.abs(to - t) > NEAR && Math.abs(to - anchor) > 0.5) { this.go(to); return t; }
        goal += (to - goal) * (1 - Math.exp(-SETTLE * dt));
        if (Math.abs(to - goal) < 0.002) { goal = to; anchor = to; }
      }
      t += (goal - t) * (1 - Math.exp(-FOLLOW * dt));
      if (Math.abs(goal - t) < 0.0005) t = goal;
      return t;
    },
  };
}

/** Lit une suite d'images clés `{ t, ...valeurs }` par une courbe qui passe par chacune sans à-coup. */
export function readKeys(keys, t) {
  const n = keys.length;
  let i = 0;
  while (i < n - 2 && t > keys[i + 1].t) i += 1;
  const a = keys[i], b = keys[i + 1], before = keys[Math.max(0, i - 1)], after = keys[Math.min(n - 1, i + 2)];
  const length = b.t - a.t, u = clamp((t - a.t) / length, 0, 1), u2 = u * u, u3 = u2 * u;
  // Une halte (`rest`) arrête la caméra ; ailleurs elle garde son élan.
  const slope = (k, p, q, get) => (k.rest || q.t === p.t ? 0 : (get(q) - get(p)) / (q.t - p.t));
  const mix = (get) => (2 * u3 - 3 * u2 + 1) * get(a) + (u3 - 2 * u2 + u) * length * slope(a, before, b, get) + (3 * u2 - 2 * u3) * get(b) + (u3 - u2) * length * slope(b, a, after, get);
  return Object.fromEntries(Object.keys(a).filter((k) => k !== 't' && k !== 'rest').map((k) => [k, Array.isArray(a[k]) ? a[k].map((_, j) => mix((key) => key[k][j])) : mix((key) => key[k])]));
}
