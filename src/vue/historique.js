// Annuler et rétablir : on garde les états passés de la création. L'état est immuable, chaque pas ne coûte qu'une référence.
import { partsOf } from '../garment/models.js';
import { regained } from '../state.js';

export const KEPT = ['design', 'placements', 'logo', 'mannequin', 'silhouette', 'set'];
const GAP = 450, LIMIT = 80, PIECES = ['type', 'bottom', 'veste', 'tissu', 'toile', 'drap']; // pièces et étoffes chargées à la demande, qui peuvent manquer
/** Les mêmes réglages posés dans un autre ordre restent les mêmes. */
const sorted = (_, value) => (value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value);

/** @param {{ store: object, now?: () => number }} options Des changements rapprochés (un curseur qu'on glisse) ne font qu'un seul pas. */
export function createHistory({ store, now = () => performance.now() }) {
  let past = [], future = [], last = -Infinity, replaying = false, held = null;
  const listeners = new Set(), tell = () => listeners.forEach((fn) => fn());
  const keep = (state) => Object.fromEntries(KEPT.map((k) => [k, state[k]]));
  const alike = (a, b) => KEPT.every((k) => a[k] === b[k]);
  // Un refus rend la tenue d'avant dans un nouvel objet : là, c'est le contenu qui compte.
  const equal = (a, b) => KEPT.every((k) => a[k] === b[k] || JSON.stringify(a[k], sorted) === JSON.stringify(b[k], sorted));
  // Un corps qui n'a pas pu être chargé disparaît de tous les pas, et avec lui ceux qui ne changeaient rien d'autre.
  // Une pièce absente, de même : chaque pas qui la portait garde celle de l'écran, avec ses retouches et ses finitions.
  const forget = (state, before) => {
    const body = state.silhouette !== before.silhouette, gone = PIECES.filter((key) => state.design[key] !== before.design[key]);
    const mended = (design) => {
      if (design === before.design) return state.design;
      const lost = gone.filter((key) => design[key] === before.design[key]);
      return lost.length ? regained({ ...design, ...Object.fromEntries(lost.map((key) => [key, state.design[key]])) }, design, () => state.design) : design;
    };
    const kept = (s) => ({ ...s, ...(body && s.silhouette === before.silhouette && { silhouette: state.silhouette }), design: gone.length ? mended(s.design) : s.design });
    const clean = (list) => list.map(kept).filter((s, i, all) => !equal(s, all[i + 1] ?? state));
    past = clean(past); future = clean(future); last = -Infinity;
    tell();
  };
  store.subscribe((state, before, action) => {
    if (action === 'withdraw' || action === 'refuse') { forget(state, before); return; }
    if (replaying || alike(state, before)) return;
    const time = now();
    // Pendant un geste tenu, tout compte pour un seul pas, même s'il dure.
    if (held ? !held.kept : time - last > GAP || !past.length) past = [...past, keep(before)].slice(-LIMIT);
    if (held) held = { ...held, kept: true };
    last = time; future = [];
    tell();
  });
  const replay = (from, to) => {
    if (!from.length) return null;
    const state = store.get(), target = from.at(-1), { zones } = target.design;
    const logoId = state.logoId && !zones.includes(state.logoId) ? zones.at(-1) ?? null : state.logoId;
    replaying = true;
    // L'onglet Flocage n'existe que pour le maillot.
    const tab = state.tab === 'flocage' && target.design.type !== 'maillot' ? 'logo' : state.tab;
    // Une robe n'a ni manches ni bas à colorer, et la veste peut avoir été retirée.
    const part = partsOf(target.design.type, target.design).includes(state.part) ? state.part : 'corps';
    try { store.dispatch('set', { ...target, logoId, tab, part }); } finally { replaying = false; }
    last = -Infinity;
    return [from.slice(0, -1), [...to, keep(state)]];
  };
  return {
    get canUndo() { return past.length > 0; }, get canRedo() { return future.length > 0; },
    undo() { const moved = replay(past, future); if (moved) { [past, future] = moved; tell(); } return Boolean(moved); },
    redo() { const moved = replay(future, past); if (moved) { [future, past] = moved; tell(); } return Boolean(moved); },
    /** Un geste commence (`true`) ou se termine (`false`). Le dire plusieurs fois pendant le même geste n'en commence pas un autre. */
    hold(on) { if (on && held) return; held = on ? { kept: false, past, future, start: keep(store.get()) } : null; last = -Infinity; },
    /** Le geste en cours est abandonné et l'état d'avant remis : il ne laisse ni pas à annuler, ni pas à rétablir en moins. */
    revert() {
      if (!held || KEPT.some((k) => store.get()[k] !== held.start[k])) return;
      ({ past, future } = held); tell();
    },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}
