// Gestes sur la scène : tourner autour, zoomer, accélérer l'aiguille, placer un logo, choisir un cintre.
const TAP = 7;

export function bindPointer({ canvas, studio, store, view, onExample, onPlace }) {
  const { transform, history } = view;
  const points = new Map();
  let grab = null, start = null, pinch = 0;
  const step = () => store.get().step, away = () => step() === 'accueil', editing = () => step() === 'tenue' && store.get().tab === 'logo', atBench = () => step() === 'tenue' && store.get().tab === 'etabli' && store.get().outil === 'mesures';
  const at = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const spread = () => { const [a, b] = [...points.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  const cursor = (name) => { canvas.style.cursor = name; };
  const hover = (p) => {
    if (editing()) {
      if (onPlace.armed) { cursor(studio.pick.fabric(...p) ? 'crosshair' : 'grab'); return; }
      const under = studio.pick.logo(...p);
      cursor(!under ? 'grab' : under.corner === undefined ? 'move' : under.corner % 2 ? 'nwse-resize' : 'nesw-resize');
    } else if (atBench()) { const under = studio.tailor.hover(...p); cursor(!under ? 'grab' : { long: 'ns-resize', col: 'ns-resize', manche: 'move' }[under.field] ?? 'ew-resize'); }
    else if (step() === 'exemples') cursor(studio.pick.example(...p) ? 'pointer' : 'grab');
    else cursor('grab');
  };
  const letGo = () => { if (grab?.tailored) studio.tailor.drop(); grab = null; };
  const tap = (p, held) => {
    if (step() === 'exemples') { const id = studio.pick.example(...p); if (id) onExample(id); return; }
    if (!editing()) return;
    if (onPlace.armed) { const spot = studio.pick.fabric(...p); if (spot) onPlace.put(spot); return; }
    if (!held) store.dispatch('selectLogo', null);
  };

  // À l'accueil, la visite a ses propres gestes (monde/gestes.js).
  canvas.addEventListener('pointerdown', (e) => {
    if (away()) return;
    const p = at(e);
    // Une transformation est en cours : le clic la valide, le bouton droit y renonce. Au doigt, on glisse d'abord.
    if (transform.live) { if (e.pointerType === 'touch') { transform.anchor(p); points.set(e.pointerId, p); canvas.setPointerCapture(e.pointerId); } else if (e.button === 2) transform.cancel(); else transform.confirm(); return; }
    points.set(e.pointerId, p); canvas.setPointerCapture(e.pointerId);
    if (points.size === 2) { pinch = spread(); letGo(); start = null; return; }
    start = { p, moved: 0 };
    if (step() === 'logo') studio.setBoost(true);
    if (editing() && !onPlace.armed) { grab = studio.pick.logo(...p, e.pointerType); if (grab) { store.dispatch('selectLogo', grab.id); history.hold(true); } }
    if (atBench() && studio.tailor.take(...p, e.pointerType)) { grab = { tailored: true }; history.hold(true); }
    if (!grab) cursor('grabbing');
  });
  canvas.addEventListener('pointermove', (e) => {
    if (away()) return;
    const p = at(e), last = points.get(e.pointerId);
    if (!transform.live) transform.track(p);
    else { transform.move(p, { snap: e.ctrlKey || e.shiftKey }); return; }
    if (!last) { if (e.pointerType !== 'touch') hover(p); return; }
    points.set(e.pointerId, p);
    if (points.size === 2) { const now = spread(); studio.rig.zoom(now / pinch); pinch = now; return; }
    if (start) start = { ...start, moved: start.moved + Math.hypot(p[0] - last[0], p[1] - last[1]) };
    if (!grab) studio.rig.turn(p[0] - last[0], p[1] - last[1]);
    else if (start?.moved > TAP / 2) { if (grab.tailored) studio.tailor.pull(...p); else studio.pick.drag(grab, ...p); }
  });
  const end = (e) => {
    points.delete(e.pointerId); studio.setBoost(false);
    if (transform.live) return;
    const kept = grab; letGo();
    history.hold(false);
    if (away()) { start = null; return; }
    if (start && start.moved < TAP && e.type === 'pointerup') tap(start.p, kept);
    start = null; cursor('grab');
  };
  canvas.addEventListener('contextmenu', (e) => { if (!away()) e.preventDefault(); });
  ['pointerup', 'pointercancel'].forEach((t) => canvas.addEventListener(t, end));
  canvas.addEventListener('wheel', (e) => { if (away()) return; e.preventDefault(); studio.rig.zoom(Math.exp(-e.deltaY * 0.0011)); }, { passive: false });
  canvas.addEventListener('keydown', (e) => {
    if (away() || transform.live) return;
    const turn = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, 18], ArrowDown: [0, -18] }[e.key];
    if (turn) { e.preventDefault(); studio.rig.turn(...turn); }
    if (e.key === '+' || e.key === '-') studio.rig.zoom(e.key === '+' ? 1.12 : 0.89);
    if ((e.key === 'Delete' || e.key === 'Backspace') && editing() && store.get().logoId) store.dispatch('removeLogo', store.get().logoId);
  });
}
