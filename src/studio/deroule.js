// Le déroulé du grand défilé, sans rien de la scène : qui passe, à quel moment, et combien de lumière il reste.
const FADE = 0.8, REST = 0.55, SALUTE = 7;
/** Temps que met la salle à se rallumer, en secondes. */
export const RISE = 0.9;
/** Au retour, la salle s'éteint une fois passé ce point de la piste : le dos a eu le temps de se montrer. */
export const EXIT = 1.5;

/*
 * Phases : `baisse` (la lumière tombe), `noir` (on change de tenue), `lever` (elle revient, la tenue marche déjà),
 * `marche`, puis pour la dernière tenue `salut` et `fin`. `index` : tenue portée ; `next` : tenue suivante ; `dark` : part de noir.
 */
export const begin = (first = 0) => ({ phase: 'baisse', index: -1, next: first, time: 0, dark: 0 });

const to = (state, phase, patch = {}) => ({ ...state, phase, time: 0, ...patch });

/** Demande un autre passage : la lumière repart de là où elle en est. */
export const jump = (state, index) => ({ ...state, phase: 'baisse', next: index, time: state.dark * FADE });

/** @param {{ dt: number, step: string, z: number, posed?: boolean, ready: boolean, last: number }} seen `step` et `z` : étape de la marche et place sur la piste ; `posed` : la première pose tient */
export function next(state, { dt, step, z, posed = false, ready, last }) {
  const time = state.time + dt, on = { ...state, time };
  if (state.phase === 'baisse') return time < FADE ? { ...on, dark: time / FADE } : to(state, 'noir', { index: state.next, dark: 1 });
  if (state.phase === 'noir') return ready && time >= REST ? to(state, 'lever') : on;
  if (state.phase === 'lever') return time < RISE ? { ...on, dark: 1 - time / RISE } : to(state, 'marche', { dark: 0 });
  if (state.phase === 'marche') {
    if (state.index === last) return posed ? to(state, 'salut') : on;
    return step === 'retour' && z < EXIT ? to(state, 'baisse', { next: state.index + 1 }) : on;
  }
  return state.phase === 'salut' && time >= SALUTE ? to(state, 'fin') : on;
}
