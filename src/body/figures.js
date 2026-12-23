// Les figures des danses : les gestes de l'atelier, agrandis pour se lire de loin. On mesure, on coupe, on tire le fil.
// Dans une danse, les pieds suivent les pas de la chorégraphie (danses.js) ; ici, les jambes ne servent qu'aux photos.
import { attitude, down, HAND_ON_HIP, lay } from './maintien.js';

const both = (place) => ({ L: lay('L', place), R: lay('R', place) }), arms = (left, right) => ({ L: lay('L', left), R: lay('R', right) });
const front = (more) => attitude({ sway: 2, turn: 0, chest: 0, look: 0, tip: 0, free: { to: [-0.1, 0.12], heel: 0, toe: 10 }, ...more });

// Le mètre ruban : ses deux bouts devant le cœur, un bras qui le déroule, puis toute la hauteur.
const PINCH = { to: [0.115, 1.25, 0.28], elbow: [1, -0.55, -0.1], palm: [-0.42, 0.25, 0.9] };
const UNROLL = { to: [0.57, 1.43, 0.32], elbow: [0.1, -1, -0.8], palm: [1, 0.05, 0.75] };
const HIGH = { to: [0.3, 1.95, 0.12], elbow: [1, 0, -0.2], palm: [0.15, 1, 0.1] };
const HEM = { to: [0.31, 0.99, 0.1], elbow: [0.7, 0, -1], palm: [0.55, -1, 0.3] };
const BELT = { to: [0.17, 1.15, 0.13], elbow: [1, -0.1, -0.5], palm: [-0.8, -0.2, 0.2], twist: 36 };
const FLARE = { to: [0.54, 1.69, 0.17], elbow: [0.1, -1, -0.8], palm: [0.75, 0.8, 0.35] };
const VEE = { to: [0.46, 1.86, 0.15], elbow: [0.6, -0.6, -0.8], palm: [0.42, 1, 0.2] };
// Les ciseaux : deux lames croisées devant le buste, l'avant-bras droit par-dessus, puis grandes ouvertes.
const BLADE = { L: { to: [-0.05, 1.33, 0.215], elbow: [0.9, -1, -0.5], palm: [-0.7, 0.7, 0.05] }, R: { to: [-0.05, 1.38, 0.41], elbow: [0.8, -0.8, 1.1], palm: [-0.7, 0.62, 0.2] } };
const LOW = { to: [0.48, 1.07, 0.18], elbow: [0.5, 0.2, -1], palm: [0.6, -1, 0.35] };
const SNIP = { to: [0.07, 1.2, 0.43], elbow: [1, -0.5, -0.2], palm: [-0.25, -0.15, 1] };
const TIE = { L: { to: [-0.03, 1.06, 0.22], elbow: [1, -0.2, -0.5], palm: [-0.8, -0.5, 0.2] }, R: { to: [-0.03, 1.13, 0.34], elbow: [1, -0.1, 0.4], palm: [-0.8, -0.5, 0.2] } };
// Le fil : pris à la hanche, tiré très haut, puis enfilé sous les yeux.
const SPOOL = { L: { to: [0.27, 1.05, 0.15], elbow: [0.8, 0, -1], palm: [-0.3, -0.8, 0.6] }, R: { to: [-0.12, 1.12, 0.25], elbow: [1, -0.4, 0.3], palm: [-1, -0.35, 0.1] } };
const DRAW = { to: [0.44, 1.89, 0.13], elbow: [1, -0.3, -0.3], palm: [0.3, 1, 0.2] };
const EYE = { L: { to: [0.09, 1.36, 0.31], elbow: [1, -0.7, 0.1], palm: [-0.5, 0.75, 0.45] }, R: { to: [0.1, 1.5, 0.33], elbow: [1, -0.7, 0], palm: [-0.35, 0.8, 0.3] } };
const FLOW = { L: { to: [0.54, 1.2, 0.3], elbow: [0.2, -0.8, -1], palm: [0.9, -0.4, 0.7] }, R: { to: [-0.07, 1.14, 0.32], elbow: [1, -0.1, 0.25], palm: [-1, -0.3, 0.2] } };
const TRAIN = { to: [0.49, 1.13, 0.24], elbow: [0.3, -0.5, -1], palm: [0.8, -0.25, 0.7], twist: -20 };

/** @type {Record<string, { q: import('three').Quaternion[], shift: import('three').Vector3 }>} */
export const FIGURES = {
  metre: front({ ...both(PINCH), chin: -6 }),
  'metre-ouvert': front({ ...arms(UNROLL, PINCH), sway: 6, turn: 8, chest: 6, look: 26, tip: 4, chin: 3 }),
  hauteur: front({ ...arms(HIGH, HEM), sway: -6, turn: -4, chest: -6, arch: 6, look: 8, tip: -5, chin: 9 }),
  'tour-de-taille': front({ ...both(BELT), sway: 7, turn: 6, chest: -8, look: -8, tip: 5, chin: 3 }),
  corolle: front({ ...both(FLARE), sway: 3, arch: 8, chin: 9 }),
  gerbe: front({ ...both(VEE), sway: 5, turn: 4, arch: 9, look: -5, chin: 11 }),
  'ciseaux-fermes': front({ ...arms(BLADE.L, BLADE.R), arch: -5, chin: -7 }),
  'ciseaux-ouverts': front({ ...arms(VEE, LOW), sway: 7, turn: 5, chest: 8, arch: 5, look: 20, tip: -5, chin: 7 }),
  coupe: front({ ...both(SNIP), tuck: 7, arch: -9, chin: -5, bend: 22 }),
  noeud: front({ ...arms(TIE.L, TIE.R), tuck: 6, arch: -10, chin: -12, bend: 24 }),
  signal: front({ L: HAND_ON_HIP.L, R: lay('R', VEE), sway: 6, turn: 6, chest: -8, arch: 5, look: -16, tip: 4, chin: 9 }),
  bobine: front({ ...arms(SPOOL.L, SPOOL.R), sway: 6, turn: 8, tuck: 4, chest: 12, arch: -8, look: 18, tip: 5, chin: -14, bend: 14 }),
  'fil-tire': front({ ...arms(SPOOL.L, DRAW), sway: -6, turn: -6, chest: -14, arch: 8, look: -24, tip: -5, chin: 14 }),
  chas: front({ ...arms(EYE.L, EYE.R), sway: 4, turn: 4, arch: -6, look: 4, tip: 9, chin: -8 }),
  volant: front({ ...arms(FLOW.L, FLOW.R), sway: 7, turn: 10, chest: 10, look: 22, tip: 5, chin: 2 }),
  traine: front({ ...both(TRAIN), sway: -6, turn: -8, chest: 10, arch: 9, look: 16, tip: -4, chin: 13 }),
  aplomb: front({ L: HAND_ON_HIP.L, R: down('R', { hang: 24, swing: 4, flex: 8 }), sway: 7, turn: 8, chest: -12, arch: 4, look: -10, tip: 4, chin: 7 }),
};
