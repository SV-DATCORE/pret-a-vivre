// Repère d'axes, dans le coin de la vue : il tourne avec la caméra ; on le fait glisser pour tourner, on touche un bout pour s'y placer.
import { svg } from '../ui/dom.js';
import { AXES, project } from './calculs.js';

const SIZE = 84, ARM = 28, BALL = 8.4, TAP = 5, GAIN = 1.7, STILL = 0.0015;
const VIEW = { 'x1': 'Profil droit', 'x-1': 'Profil gauche', 'y1': 'Dos', 'y-1': 'Face', 'z1': 'Dessus', 'z-1': 'Au ras du sol' };

/** @param {{ rig: object, onLook?: () => void }} options */
export function createGizmo({ rig, onLook }) {
  const go = (view) => { rig.look(view); onLook?.(); };
  const root = svg('svg', { class: 'repere', viewBox: `${-SIZE / 2} ${-SIZE / 2} ${SIZE} ${SIZE}`, role: 'group', 'aria-label': 'Repère de la vue' }, svg('circle', { class: 'repere-fond', r: SIZE / 2 - 1 }));
  const ends = AXES.map(({ id, sign, dir, view }) => {
    const label = VIEW[`${id}${sign}`], letter = svg('text', { 'text-anchor': 'middle', dy: '0.36em' }, sign > 0 ? id.toUpperCase() : ''), title = svg('title', {}, label);
    const arm = svg('line', { class: `axe ${id}`, x1: 0, y1: 0 }), ball = svg('g', { class: `bout ${id} ${sign > 0 ? 'plein' : 'creux'}`, role: 'button', tabindex: sign > 0 || id === 'y' ? 0 : -1, 'aria-label': `Vue : ${label.toLowerCase()}` }, title, svg('circle', { r: sign > 0 ? BALL : BALL * 0.8 }), letter);
    ball.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); go(view); } });
    return { arm, ball, dir, view, sign };
  });
  let drag = null, seen = null, order = '';
  root.addEventListener('pointerdown', (e) => {
    const end = ends.find((x) => x.ball.contains(e.target));
    drag = { x: e.clientX, y: e.clientY, moved: 0, end }; root.setPointerCapture(e.pointerId); e.preventDefault();
  });
  root.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag = { ...drag, x: e.clientX, y: e.clientY, moved: drag.moved + Math.hypot(dx, dy) };
    if (drag.moved > TAP) rig.turn(dx * GAIN, dy * GAIN);
  });
  root.addEventListener('pointerup', () => { if (drag?.end && drag.moved <= TAP) go(drag.end.view); drag = null; });
  root.addEventListener('pointercancel', () => { drag = null; });

  return {
    root,
    /** Suit la caméra. Ne touche à la page que si le regard a bougé. */
    update() {
      const { az, el } = rig.angles;
      if (seen && Math.abs(seen.az - az) < STILL && Math.abs(seen.el - el) < STILL) return;
      seen = { az, el };
      const placed = ends.map((end) => ({ ...end, at: project(end.dir, az, el) }));
      placed.forEach(({ arm, ball, sign, at }) => {
        const x = (at.x * ARM).toFixed(2), y = (-at.y * ARM).toFixed(2), dim = (0.55 + 0.45 * (at.depth * 0.5 + 0.5)).toFixed(2);
        ball.setAttribute('transform', `translate(${x} ${y})`); ball.style.opacity = dim;
        arm.setAttribute('x2', x); arm.setAttribute('y2', y); arm.style.opacity = sign > 0 ? dim : 0;
      });
      // Le bout le plus proche de l'œil passe devant. On ne réordonne la page que si nécessaire : le clavier garde son bouton.
      const sorted = [...placed].sort((a, b) => a.at.depth - b.at.depth), next = sorted.map((p) => ends.findIndex((x) => x.ball === p.ball)).join('');
      if (next !== order && !root.contains(document.activeElement)) { order = next; root.append(...sorted.flatMap((p) => [p.arm, p.ball])); }
    },
  };
}
