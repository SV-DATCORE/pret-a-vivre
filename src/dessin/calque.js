// Le dessin sur la table : le contour retenu, bâti au fil rouge, et les épingles qu'on déplace.
import { button, h, svg } from '../ui/dom.js';
import { evened, traced } from './contour.js';
import { boxOf, pieces } from './grille.js';

const NAMES = { encolureG: 'Encolure, à gauche', encolureD: 'Encolure, à droite', creux: 'Creux de l’encolure', epauleG: 'Épaule gauche', epauleD: 'Épaule droite', aisselleG: 'Dessous de bras, à gauche', aisselleD: 'Dessous de bras, à droite', tailleG: 'Taille, à gauche', tailleD: 'Taille, à droite', basG: 'Ourlet, à gauche', basD: 'Ourlet, à droite', poignetG: 'Bas de la manche gauche', poignetD: 'Bas de la manche droite' };
const LINES = [['epauleG', 'epauleD'], ['aisselleG', 'aisselleD'], ['tailleG', 'tailleD'], ['basG', 'basD'], ['encolureG', 'creux'], ['creux', 'encolureD'], ['epauleG', 'poignetG'], ['epauleD', 'poignetD']];
const LEAST = 0.01, POINTS = 260, KEYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const AIR = 0.86, WORTH = 1.25, MOST = 4; // place que prend la tenue vue de près ; en deçà de ce grossissement, s'approcher ne sert à rien
const round = (v) => Math.round(v * 10) / 10;

/** Contour de chaque morceau de la tenue, en tracé SVG. */
export function outlineOf(mask, w, h) {
  const parts = pieces(mask, w, h).filter((p) => p.area > mask.length * LEAST);
  return parts.map((p) => `M${evened(traced(p.mask, w, h), POINTS).map((at) => at.map((v) => round(v + 0.5)).join(' ')).join('L')}Z`).join('');
}

/** De combien on peut s'approcher d'une tenue, et où est son milieu. @param {number[]} box sa place dans l'image, en parts @returns {{ zoom: number, middle: number[] }} */
export function closeUp([x0, y0, x1, y1]) {
  const zoom = x1 > x0 && y1 > y0 ? Math.min(MOST, AIR / Math.max(x1 - x0, y1 - y0)) : 1;
  return { zoom: zoom > WORTH ? zoom : 1, middle: [(x0 + x1) / 2, (y0 + y1) / 2] };
}

/** @param {{ onPin: (name: string, at: number[], done: boolean) => void, onTouch: (at: number[]) => void }} on déplacements d'épingle et zones touchées, en pixels du dessin */
export function createSketch({ onPin, onTouch }) {
  const place = ([x, y]) => `à ${Math.round((x / size.w) * 100)} % de la largeur, ${Math.round((y / size.h) * 100)} % de la hauteur`;
  let size = { w: 1, h: 1 }, pins = {}, held = null, worn = null;
  const canvas = h('canvas', { 'aria-hidden': 'true' }), veil = svg('path', { class: 'tc-voile', 'fill-rule': 'evenodd' }), thread = svg('path', { class: 'tc-bati' }), lines = svg('path', { class: 'tc-lignes' }), taken = svg('path', { class: 'tc-touche' }), left = svg('path', { class: 'tc-touche retiree' });
  const layer = svg('svg', { preserveAspectRatio: 'none', 'aria-hidden': 'true' }, veil, lines, thread, taken, left), heads = h('div', { class: 'tc-epingles', role: 'group', 'aria-label': 'Repères de la coupe' });
  const said = h('p', { class: 'tc-dit', role: 'status' }), sheet = h('div', { class: 'tc-feuille' }, canvas, layer, heads), near = button('', () => look(!close), 'discret'), root = h('div', { class: 'tc-dessin' }, sheet, said);
  let close = false;
  // Une petite tenue dans une grande photo serre ses épingles : on peut l'agrandir, et revenir à l'image entière.
  function look(on) {
    const { zoom, middle } = worn ? closeUp(boxOf([worn], size.w, size.h)) : { zoom: 1, middle: [0.5, 0.5] };
    close = on && zoom > 1; near.hidden = zoom === 1; near.textContent = close ? 'Voir toute l’image' : 'Voir de près';
    sheet.style.setProperty('--loupe', String(close ? zoom : 1)); sheet.style.translate = close ? middle.map((v) => `${(0.5 - v) * 100}%`).join(' ') : 'none';
  }
  const buttons = Object.fromEntries(Object.entries(NAMES).map(([name, label]) => [name, h('button', {
    type: 'button', class: 'tc-epingle', 'aria-label': `${label}. Flèches du clavier pour déplacer.`, hidden: true,
    onPointerdown: (e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.focus({ preventScroll: true }); held = name; },
    onPointermove: (e) => { if (held === name) onPin(name, spot(e), false); },
    onPointerup: (e) => { if (held === name) { held = null; onPin(name, spot(e), true); } },
    onPointercancel: () => { held = null; },
    onFocus: () => { said.textContent = label; }, onBlur: () => { said.textContent = ''; },
    onKeydown: (e) => { const way = KEYS[e.key]; if (!way) return; e.preventDefault(); const step = e.shiftKey ? 8 : 2; onPin(name, inside([pins[name][0] + way[0] * step, pins[name][1] + way[1] * step]), true); said.textContent = `${label}, ${place(pins[name])}`; },
  })]));
  // Au clavier, un viseur remplace le doigt : les flèches le promènent, Entrée touche l'endroit visé.
  let aim = [0, 0];
  const finder = h('button', {
    type: 'button', class: 'tc-viseur', 'aria-label': 'Viseur. Flèches du clavier pour viser, Entrée pour ajouter ou retirer l’endroit visé.', onClick: () => onTouch(aim.map(Math.round)), onFocus: () => tell(), onBlur: () => { said.textContent = ''; },
    onKeydown: (e) => { const way = KEYS[e.key]; if (!way) return; e.preventDefault(); const step = e.shiftKey ? 40 : 10; target([aim[0] + way[0] * step, aim[1] + way[1] * step]); tell(); },
  });
  const tell = () => { said.textContent = `${worn?.[Math.round(aim[1]) * size.w + Math.round(aim[0])] ? 'Sur la tenue' : 'Hors de la tenue'}, ${place(aim)}`; };
  const target = (at) => { aim = inside(at); finder.style.left = `${(aim[0] / size.w) * 100}%`; finder.style.top = `${(aim[1] / size.h) * 100}%`; };
  heads.append(...Object.values(buttons), finder);
  const inside = ([x, y]) => [Math.min(size.w - 1, Math.max(0, x)), Math.min(size.h - 1, Math.max(0, y))];
  const spot = (e) => { const box = sheet.getBoundingClientRect(); return inside([((e.clientX - box.left) / box.width) * size.w, ((e.clientY - box.top) / box.height) * size.h]); };
  layer.addEventListener('click', (e) => onTouch(spot(e).map(Math.round)));
  return {
    /** `near` : bouton qui agrandit la tenue, à ranger près des réglages pour ne couvrir aucune épingle */
    root, near,
    /** Montre l'image. `w`, `h` : taille du dessin lu par l'établi. */
    show(vue, w, height) {
      size = { w, h: height }; worn = null; look(false);
      Object.assign(canvas, { width: vue.width, height: vue.height }); canvas.getContext('2d').drawImage(vue, 0, 0);
      layer.setAttribute('viewBox', `0 0 ${w} ${height}`); sheet.style.setProperty('--allure', String(w / height)); target([w / 2, height / 2]);
    },
    outline(mask) { worn = mask; look(close); if (document.activeElement === finder) tell(); const path = outlineOf(mask, size.w, size.h); thread.setAttribute('d', path); veil.setAttribute('d', path && `M0 0H${size.w}V${size.h}H0Z${path}`); },
    /** Endroits touchés sur une photo. @param {{ x: number, y: number, on: boolean }[]|null} touches `null` pour un dessin, dont les zones se lisent au contour */
    marks(touches) {
      const dots = (on) => (touches ?? []).filter((t) => t.on === on).map(({ x, y }) => `M${x} ${y}h0`).join('');
      taken.setAttribute('d', dots(true)); left.setAttribute('d', dots(false));
    },
    /** @param {Record<string, number[]>|null} next `null` : rien n'est encore mesuré @param {string[]} hidden repères sans objet pour cette tenue */
    place(next, hidden = []) {
      pins = next ?? {};
      Object.entries(buttons).forEach(([name, node]) => {
        const at = hidden.includes(name) ? null : pins[name];
        node.hidden = !at;
        if (at) { node.style.left = `${(at[0] / size.w) * 100}%`; node.style.top = `${(at[1] / size.h) * 100}%`; }
      });
      lines.setAttribute('d', LINES.filter((pair) => pair.every((n) => pins[n] && !hidden.includes(n))).map(([a, b]) => `M${pins[a].map(round).join(' ')}L${pins[b].map(round).join(' ')}`).join(''));
    },
  };
}
