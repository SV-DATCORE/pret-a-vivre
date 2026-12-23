// Icônes de la vue : quatre sphères pour les modes d'affichage, des traits fins pour les outils.
import { svg } from '../ui/dom.js';

const icon = (...shapes) => svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, shapes.map(([tag, attrs]) => svg(tag, attrs)));
const BALL = ['circle', { cx: 12, cy: 12, r: 8.5 }];

export const ICONS = {
  fil: () => icon(BALL, ['ellipse', { cx: 12, cy: 12, rx: 3.6, ry: 8.5 }], ['path', { d: 'M4.4 8.2h15.2M4.4 15.8h15.2' }]),
  argile: () => icon(['circle', { ...BALL[1], class: 'plein doux' }], BALL),
  matiere: () => icon(BALL, ['path', { class: 'plein', d: 'M12 3.5a8.5 8.5 0 0 1 0 17Z' }]),
  rendu: () => icon(['circle', { ...BALL[1], class: 'plein' }], ['path', { class: 'eclat', d: 'M7.6 10.4a5 5 0 0 1 3.2-3.6' }]),
  deplacer: () => icon(['path', { d: 'M12 3v18M3 12h18M12 3 9.6 5.4M12 3l2.4 2.4M12 21l-2.4-2.4M12 21l2.4-2.4M3 12l2.4-2.4M3 12l2.4 2.4M21 12l-2.4-2.4M21 12l-2.4 2.4' }]),
  tourner: () => icon(['path', { d: 'M19.4 9.2A8 8 0 1 0 20 12' }], ['path', { d: 'M20 4.6v4.8h-4.8' }]),
  agrandir: () => icon(['rect', { x: 4, y: 11, width: 9, height: 9 }], ['path', { d: 'M12.4 11.6 20 4M14.6 4H20v5.4' }]),
  annuler: () => icon(['path', { d: 'M4.5 9.5h9.2a5.3 5.3 0 0 1 0 10.6H9' }], ['path', { d: 'M8.4 5.6 4.5 9.5l3.9 3.9' }]),
  retablir: () => icon(['path', { d: 'M19.5 9.5h-9.2a5.3 5.3 0 0 0 0 10.6H15' }], ['path', { d: 'M15.6 5.6l3.9 3.9-3.9 3.9' }]),
};
