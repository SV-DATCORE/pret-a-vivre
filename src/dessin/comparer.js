// Le comparateur : le dessin est posé sur la tenue cousue, sous le même angle, et un curseur découvre l'un ou l'autre.
import { Vector3 } from 'three';
import { h } from '../ui/dom.js';
import { PLANCHE } from './planche.js';

const PLANE = 0.1; // plan où l'on pose la planche, devant le buste, en mètres
const FACE = 0.14; // au-delà de cet angle, en radians, le dessin et la 3D ne se superposent plus : il s'efface

/**
 * @param {{ studio: object, canvas: HTMLElement, onClose: () => void }} parts `onClose` : la comparaison vient d'être fermée
 * @returns {{ open: (planche: HTMLCanvasElement) => void, close: (how?: { frame?: boolean }) => void, readonly on: boolean }}
 */
export function createCompare({ studio, canvas, onClose }) {
  const range = h('input', { type: 'range', min: '0', max: '100', step: '1', value: '50', 'aria-label': 'Du dessin à la tenue en 3D', onInput: () => slide(), onKeydown: (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } } });
  const sheet = h('div', { class: 'tc-planche' }), root = h('div', { class: 'tc-comparer', hidden: true }, sheet, h('span', { class: 'tc-fil', 'aria-hidden': 'true' }), h('span', { class: 'tc-nom', 'aria-hidden': 'true' }, 'Dessin'), h('span', { class: 'tc-nom droite', 'aria-hidden': 'true' }, '3D'), range);
  const corner = new Vector3();
  let frame = 0;
  canvas.after(root);

  const slide = () => root.style.setProperty('--part', `${range.value}%`);
  const spot = (x, y) => { const { position } = studio.mannequin.root, box = canvas.getBoundingClientRect(); corner.set(position.x + x, position.y + y, position.z + PLANE).project(studio.rig.camera); return [box.left + ((corner.x + 1) / 2) * box.width, box.top + ((1 - corner.y) / 2) * box.height]; };
  function follow() {
    frame = requestAnimationFrame(follow);
    const [left, top] = spot(-PLANCHE.w / 2, PLANCHE.h), [right, low] = spot(PLANCHE.w / 2, 0), { az, el } = studio.rig.angles, turned = Math.abs(Math.atan2(Math.sin(az), Math.cos(az))) > FACE || Math.abs(el) > FACE;
    Object.assign(root.style, { left: `${left}px`, top: `${top}px`, width: `${right - left}px`, height: `${low - top}px` });
    root.classList.toggle('tournee', turned);
  }
  /** @param {{ frame?: boolean }} [how] `frame` : la caméra revient sur la tenue, sauf si l'étape suivante a déjà choisi son plan */
  function close({ frame: back = true } = {}) {
    if (root.hidden) return;
    root.hidden = true; cancelAnimationFrame(frame); sheet.replaceChildren(); if (back) studio.rig.to('tenue'); onClose();
  }
  return {
    get on() { return !root.hidden; }, close,
    open(planche) {
      cancelAnimationFrame(frame); sheet.replaceChildren(planche); root.hidden = false; range.value = '50'; slide();
      studio.rig.to('tenue'); studio.rig.look({ az: 0, el: 0 }); follow(); range.focus({ preventScroll: true });
    },
  };
}
