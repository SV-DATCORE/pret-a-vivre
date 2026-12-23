// Déplacer, tourner, agrandir la griffe choisie au clavier (G, R, S) : elle suit la souris jusqu'au clic, ou jusqu'à Échap.
import { resolvePlacements } from '../garment/design.js';
import { MODES, transform, typing } from './calculs.js';

const CM = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

/** @param {{ studio: object, store: object, history: object, onChange: (live: object | null) => void }} options */
export function createTransform({ studio, store, history, onChange }) {
  let live = null, pointer = null;
  const spot = () => { const { design, placements, logoId } = store.get(); return resolvePlacements(design, placements).find((p) => p.id === logoId) ?? null; };
  const report = () => onChange(live && { mode: live.mode, text: live.text, value: read() });
  const read = () => { const p = spot(); return !p ? '' : live.mode === 'tourner' ? `${Math.round(p.angle)}°` : `${CM.format(p.width * 100)} cm`; };
  const apply = (snap) => {
    if (live.mode === 'deplacer') studio.pick.drag({ id: live.id, grip: live.grip }, ...pointer);
    else store.dispatch('adjustLogo', live.id, transform(live.mode, live.start, { centre: live.centre, from: live.from, to: pointer, text: live.text, snap }));
    report();
  };
  const finish = () => { live = null; history.hold(false); onChange(null); };
  return {
    get live() { return Boolean(live); }, get ready() { return Boolean(spot()); },
    /** Dernière position connue de la souris sur la scène. */
    track(p) { pointer = p; },
    begin(mode) {
      const start = spot(), centre = start && studio.pick.centre(start.id);
      if (!start || !centre) return false;
      if (live) this.cancel();
      const from = pointer ?? [centre[0] + 60, centre[1]];
      // `before` garde aussi l'absence de réglage : annuler rend l'état exact.
      live = { mode, id: start.id, start, centre, from, text: '', before: store.get().placements, grip: mode === 'deplacer' && pointer ? studio.pick.gripOf(start.id, from) : [0, 0] };
      pointer = from; history.hold(true); report();
      return true;
    },
    /** Au doigt, on lève et on repose : le geste reprend de l'endroit touché, sans saut. */
    anchor(p) {
      const start = live && spot();
      if (start) { live = { ...live, start, from: p, text: '', centre: studio.pick.centre(start.id) ?? live.centre, grip: live.mode === 'deplacer' ? studio.pick.gripOf(start.id, p) : live.grip }; pointer = p; }
    },
    move(p, { snap = false } = {}) { pointer = p; if (live) apply(snap); },
    /** Renvoie vrai si la touche a servi. */
    key(e) {
      if (!live) return false;
      if (e.key === 'Escape') { this.cancel(); return true; }
      if (e.key === 'Enter') { this.confirm(); return true; }
      const next = live.mode === 'deplacer' ? null : typing(live.text, e.key);
      if (next === null) return false;
      live = { ...live, text: next }; apply(false);
      return true;
    },
    confirm() { if (live) finish(); },
    cancel() { if (!live) return; store.dispatch('set', { placements: live.before }); history.revert(); finish(); },
    hint: (mode) => MODES[mode].hint,
  };
}
