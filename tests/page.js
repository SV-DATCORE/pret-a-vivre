// Une page sans navigateur, juste assez pour essayer un panneau : des éléments, leurs événements, ce qui se voit et ce qui a le clavier.
import { vi } from 'vitest';

class Fragment {
  constructor(tag) { Object.assign(this, { tag, kids: [], parent: null, heard: {}, attributes: {}, dataset: {}, hidden: false, disabled: false, checked: false, value: '', width: 0, height: 0, open: false, said: '', classes: new Set() }); this.style = { setProperty: (k, v) => { this.style[k] = v; } }; }
  get className() { return [...this.classes].join(' '); } set className(v) { this.classes = new Set(v.split(' ').filter(Boolean)); }
  get classList() { const { classes } = this; return { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c), toggle: (c, on) => (on ?? !classes.has(c) ? classes.add(c) : classes.delete(c)) }; }
  get textContent() { return this.said + this.kids.map((k) => k.textContent).join(''); } set textContent(v) { this.kids = []; this.said = String(v); }
  get lastChild() { return this.kids.at(-1) ?? this; }
  get parentElement() { return this.parent; }
  /** Comme dans un navigateur : `null` quand rien ne s'affiche. */
  get offsetParent() { for (let n = this; n; n = n.parent) { if (n.hidden || (n.tag === 'dialog' && !n.open)) return null; if (n === document.body) return n; } return null; }
  addEventListener(type, fn) { (this.heard[type] ??= []).push(fn); }
  setAttribute(k, v) { this.attributes[k] = String(v); if (['value', 'id', 'min', 'max'].includes(k)) this[k] = String(v); if (k.startsWith('data-')) this.dataset[k.slice(5)] = String(v); }
  getAttribute(k) { return this.attributes[k] ?? null; }
  append(...kids) { kids.forEach((k) => { const node = typeof k === 'string' ? Object.assign(new Fragment('#text'), { said: k }) : k; node.parent = this; this.kids.push(node); }); }
  replaceChildren(...kids) { this.kids = []; this.append(...kids); }
  after(node) { this.parent.append(node); }
  contains(node) { for (let n = node; n; n = n.parent) if (n === this) return true; return false; }
  focus() { document.activeElement = this; }
  click() { if (!this.disabled) this.fire('click'); }
  fire(type, more = {}) { (this.heard[type] ?? []).forEach((fn) => fn({ type, target: this, preventDefault() {}, stopPropagation() {}, ...more })); }
  getBoundingClientRect() { return { left: 0, top: 0, width: 800, height: 600 }; }
  /** Un dialogue rend le clavier à qui l'avait, et ne le dit qu'ensuite. */
  showModal() { this.before = document.activeElement; this.open = true; }
  close() { this.open = false; document.activeElement = this.before.offsetParent ? this.before : document.body; queueMicrotask(() => this.fire('close')); }
  getContext() { return (this.ctx ??= pencil(this)); }
  /** Tous les éléments en dessous, dans l'ordre. */
  get all() { return this.kids.flatMap((k) => [k, ...k.all]); }
  find(test) { return this.all.find(typeof test === 'string' ? (n) => n.id === test || (n.tag === 'button' && n.textContent === test) : test); }
}
/** Un dessin qui ne retient que la dernière image posée : ses points portent sa graine. */
const pencil = (canvas) => ({
  drawImage(image) { canvas.seed = image.seed ?? canvas.seed; }, putImageData() {}, setTransform() {}, translate() {}, scale() {}, rotate() {}, fillRect() {}, createPattern: () => null,
  getImageData: (x, y, w, h) => ({ data: Uint8ClampedArray.from({ length: 4 * w * h }, (_, i) => (i % 4 === 3 ? 255 : 90 + ((i * 7 + (canvas.seed ?? 0) * 13) % 60))) }),
});

/** Ouvre la page. @returns {{ body: Fragment, canvas: Fragment, frame: (now: number) => void }} `frame` : joue une image d'affichage */
export function openPage() {
  let waiting = [];
  const body = new Fragment('body'), canvas = Object.assign(new Fragment('canvas'), { width: 640, height: 360 });
  vi.stubGlobal('document', { body, activeElement: body, createElement: (tag) => new Fragment(tag), createElementNS: (_, tag) => new Fragment(tag) });
  vi.stubGlobal('requestAnimationFrame', (fn) => { waiting.push(fn); return waiting.length; }); vi.stubGlobal('cancelAnimationFrame', () => { waiting = []; });
  vi.stubGlobal('innerWidth', 800); vi.stubGlobal('innerHeight', 600);
  vi.stubGlobal('ImageData', class { constructor(data, width, height) { Object.assign(this, { data, width, height }); } });
  body.append(canvas);
  return { body, canvas, frame(now) { const list = waiting; waiting = []; list.forEach((fn) => fn(now)); } };
}
