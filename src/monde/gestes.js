// Molette, doigt, clavier et souris : tout ce qui fait avancer sur le fil ou bouger la soie.
import { LAST } from './voyage.js';

const PER_PIXEL = 0.0015, LINE = 40, MOST = 0.4, SWIPE = 1.15, TAP = 9, QUICK = 600;
const NEXT = ['ArrowDown', 'ArrowRight', 'PageDown', ' '], BACK = ['ArrowUp', 'ArrowLeft', 'PageUp'];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** @param {{ deltaY: number, deltaMode: number }} e @param {number} page hauteur de la fenêtre @returns {number} part de halte */
export const fromWheel = ({ deltaY, deltaMode }, page) => clamp(deltaY * [1, LINE, page][deltaMode] * PER_PIXEL, -MOST, MOST);
export const fromDrag = (dy, page) => (-dy / page) * SWIPE;
/** @returns {number | null} halte demandée par la touche, `null` si elle ne concerne pas la visite */
export function fromKey(key, stop) {
  if (NEXT.includes(key)) return Math.min(LAST, stop + 1);
  if (BACK.includes(key)) return Math.max(0, stop - 1);
  return { Home: 0, End: LAST }[key] ?? null;
}

/** @param {{ canvas: HTMLElement, active: () => boolean, voyage: object, world: object, onDye: (name: string) => void }} parts */
export function bindGestures({ canvas, active, voyage, world, onDye }) {
  let held = null;
  const place = (e) => { const r = canvas.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2]; };
  const wheel = (e) => { if (!active() || e.ctrlKey || e.target.closest('dialog')) return; e.preventDefault(); voyage.push(fromWheel(e, innerHeight)); };
  const down = (e) => { if (!active()) return; held = { id: e.pointerId, x: e.clientX, y: e.clientY, last: e.clientY, at: e.timeStamp, touch: e.pointerType !== 'mouse' }; world.point(...place(e)); };
  const move = (e) => {
    if (!active()) { held = null; return; }
    if (held?.touch && held.id === e.pointerId) { voyage.push(fromDrag(e.clientY - held.last, innerHeight)); held = { ...held, last: e.clientY }; }
    const p = place(e); world.point(...p);
    if (!held && e.target === canvas) canvas.style.cursor = world.over(...p) >= 0 ? 'pointer' : 'default';
  };
  const up = (e) => {
    const start = held; held = null;
    if (!active() || !start || start.id !== e.pointerId || e.type === 'pointercancel') return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > TAP || e.timeStamp - start.at > QUICK) return;
    const dye = world.tap(...place(e)); if (dye) onDye(dye);
  };
  const key = (e) => {
    if (!active() || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('dialog, input')) return;
    if (e.key === ' ' && e.target.closest?.('button, a')) return;
    const to = fromKey(e.key, voyage.stop);
    if (to === null) return;
    e.preventDefault(); voyage.go(to);
  };
  addEventListener('wheel', wheel, { passive: false }); addEventListener('keydown', key); addEventListener('pointermove', move);
  canvas.addEventListener('pointerdown', down); ['pointerup', 'pointercancel'].forEach((t) => addEventListener(t, up));
}
