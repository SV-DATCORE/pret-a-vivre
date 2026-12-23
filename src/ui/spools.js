// Nuancier en 3D : de vraies bobines, rendues par le moteur de la scène puis copiées dans le panneau.
import { AmbientLight, Color, DirectionalLight, Group, OrthographicCamera, Scene } from 'three';
import { THREADS } from '../config.js';
import { damp } from '../core/tween.js';
import { h } from './dom.js';

const COLS = 6, ROWS = Math.ceil(THREADS.length / COLS), CLOTH = '#f6f3ec';
let serial = 0;

export function createSpoolRenderer({ renderer, props, scene: stage }) {
  const scene = new Scene(), camera = new OrthographicCamera(0, COLS, 0, -ROWS, -5, 5), clear = new Color();
  const key = new DirectionalLight('#ffffff', 2.1);
  key.position.set(-2, 3, 4);
  scene.add(key, new AmbientLight('#ffffff', 0.35));
  scene.environment = stage.environment; scene.environmentIntensity = 0.5;
  const spools = THREADS.map(({ hex }, i) => {
    const g = props.spool(hex, 0.66), pivot = new Group();
    g.position.y = -0.33; pivot.add(g);
    pivot.position.set((i % COLS) + 0.5, -Math.floor(i / COLS) - 0.5, 0);
    pivot.rotation.x = 0.42;
    g.traverse((o) => { o.castShadow = o.receiveShadow = false; });
    scene.add(pivot);
    return { pivot, g };
  });
  // Dessine un nuancier dans un coin du canevas principal, juste avant l'image de la scène.
  return (picker) => {
    const { canvas, states } = picker, w = canvas.clientWidth, hgt = canvas.clientHeight, ratio = renderer.getPixelRatio();
    if (!w || !hgt) return;
    const W = Math.round(w * ratio), H = Math.round(hgt * ratio), dom = renderer.domElement;
    if (canvas.width !== W || canvas.height !== H) Object.assign(canvas, { width: W, height: H });
    spools.forEach(({ pivot, g }, i) => { const s = states[i]; pivot.scale.setScalar(1 + s.lift * 0.2); g.rotation.y = s.turn; });
    renderer.getClearColor(clear); const alpha = renderer.getClearAlpha();
    renderer.setClearColor(CLOTH, 1);
    renderer.setViewport(0, 0, w, hgt); renderer.setScissor(0, 0, w, hgt); renderer.setScissorTest(true);
    renderer.render(scene, camera);
    canvas.getContext('2d').drawImage(dom, 0, dom.height - H, W, H, 0, 0, W, H);
    renderer.setScissorTest(false); renderer.setViewport(0, 0, dom.width / ratio, dom.height / ratio);
    renderer.setClearColor(clear, alpha);
  };
}

export function createSpoolPicker({ legend, onPick }) {
  const name = `bobines-${++serial}`, canvas = h('canvas', { 'aria-hidden': 'true' }), caption = h('output', { class: 'fil-choisi' });
  let chosen = null, hovered = null, fresh = true, states = THREADS.map(() => ({ lift: 0, turn: 0, speed: 0 }));
  const hover = (i) => { if (hovered === i) return; hovered = i; if (i !== null) states = states.map((s, k) => (k === i ? { ...s, speed: 7 } : s)); say(); };
  const say = () => { caption.textContent = THREADS[hovered]?.label ?? THREADS.find((t) => t.id === chosen)?.label ?? ''; };
  const inputs = THREADS.map((t, i) => h('input', { type: 'radio', name, value: t.id, 'aria-label': t.label, onChange: () => { hover(i); onPick(t.id); } }));
  const cells = inputs.map((input, i) => h('label', { class: 'bobine', title: THREADS[i].label, onPointerenter: () => hover(i), onPointerleave: () => hover(null) }, input));
  const root = h('fieldset', { class: 'bobines' }, h('legend', {}, h('span', { class: 'titre-fil' }, legend), caption), h('div', { class: 'etagere', style: { 'aspect-ratio': `${COLS} / ${ROWS}` } }, canvas, cells));
  return {
    root, canvas, get states() { return states; },
    set(id) { if (id === chosen) return; chosen = id; inputs.forEach((x) => { x.checked = x.value === id; }); const i = THREADS.findIndex((t) => t.id === id); states = states.map((s, k) => (k === i ? { ...s, speed: 9 } : s)); say(); },
    setLegend(text) { root.querySelector('.titre-fil').textContent = text; },
    refresh() { fresh = true; },
    // Avance les bobines ; renvoie vrai s'il faut redessiner.
    tick(dt) {
      if (!canvas.clientWidth) { fresh = true; return false; }
      const goal = (i) => (THREADS[i].id === chosen ? 1 : i === hovered ? 0.6 : 0);
      const moving = fresh || states.some((s, i) => s.speed > 0.02 || Math.abs(s.lift - goal(i)) > 0.004);
      fresh = false;
      if (moving) states = states.map((s, i) => ({ lift: damp(s.lift, goal(i), 12, dt), turn: s.turn + s.speed * dt, speed: damp(s.speed, 0, 2.2, dt) }));
      return moving;
    },
  };
}
