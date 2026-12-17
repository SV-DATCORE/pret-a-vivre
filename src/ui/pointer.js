// Gestes sur la scène : tourner autour, zoomer, accélérer l'aiguille, placer un logo, choisir un cintre.
const TAP = 7;

export function bindPointer({ canvas, studio, store, onExample, onPlace }) {
  const points = new Map();
  let grab = null, start = null, pinch = 0;
  const step = () => store.get().step, editing = () => step() === 'tenue' && store.get().tab === 'logo';
  const at = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const spread = () => { const [a, b] = [...points.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  const cursor = (name) => { canvas.style.cursor = name; };
  const hover = (p) => {
    if (editing()) {
      if (onPlace.armed) { cursor(studio.pick.fabric(...p) ? 'crosshair' : 'grab'); return; }
      const under = studio.pick.logo(...p);
      cursor(!under ? 'grab' : under.corner === undefined ? 'move' : under.corner % 2 ? 'nwse-resize' : 'nesw-resize');
    } else if (step() === 'exemples') cursor(studio.pick.example(...p) ? 'pointer' : 'grab');
    else cursor('grab');
  };
  const tap = (p) => {
    if (step() === 'exemples') { const id = studio.pick.example(...p); if (id) onExample(id); return; }
    if (!editing()) return;
    if (onPlace.armed) { const spot = studio.pick.fabric(...p); if (spot) onPlace.put(spot); return; }
    if (!grab) store.dispatch('selectLogo', null);
  };

  canvas.addEventListener('pointerdown', (e) => {
    const p = at(e);
    points.set(e.pointerId, p); canvas.setPointerCapture(e.pointerId);
    if (points.size === 2) { pinch = spread(); grab = null; start = null; return; }
    start = { p, moved: 0 };
    if (step() === 'logo' || step() === 'accueil') studio.setBoost(true);
    if (editing() && !onPlace.armed) { grab = studio.pick.logo(...p, e.pointerType); if (grab) store.dispatch('selectLogo', grab.id); }
    if (!grab) cursor('grabbing');
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = at(e), last = points.get(e.pointerId);
    if (!last) { if (e.pointerType !== 'touch') hover(p); return; }
    points.set(e.pointerId, p);
    if (points.size === 2) { const now = spread(); studio.rig.zoom(now / pinch); pinch = now; return; }
    if (start) start = { ...start, moved: start.moved + Math.hypot(p[0] - last[0], p[1] - last[1]) };
    if (!grab) studio.rig.turn(p[0] - last[0], p[1] - last[1]);
    else if (start?.moved > TAP / 2) studio.pick.drag(grab, ...p);
  });
  const end = (e) => {
    points.delete(e.pointerId); studio.setBoost(false);
    if (start && start.moved < TAP && e.type === 'pointerup') tap(start.p);
    grab = null; start = null; cursor('grab');
  };
  ['pointerup', 'pointercancel'].forEach((t) => canvas.addEventListener(t, end));
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); studio.rig.zoom(Math.exp(-e.deltaY * 0.0011)); }, { passive: false });
  canvas.addEventListener('keydown', (e) => {
    const turn = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, 18], ArrowDown: [0, -18] }[e.key];
    if (turn) { e.preventDefault(); studio.rig.turn(...turn); }
    if (e.key === '+' || e.key === '-') studio.rig.zoom(e.key === '+' ? 1.12 : 0.89);
    if ((e.key === 'Delete' || e.key === 'Backspace') && editing() && store.get().logoId) store.dispatch('removeLogo', store.get().logoId);
  });
}
