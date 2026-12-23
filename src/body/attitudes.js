// Attitudes de mode : les poses de vitrine, celles que les tendances enchaînent, et les figures des danses.
import { FIGURES } from './figures.js';
import { attitude, down, HAND_ON_HIP, lay } from './maintien.js';
import { POSES } from './poses.js';

export { ankle, HAND_ON_HIP } from './maintien.js';

const THIGH = { to: [0.16, 0.98, 0.13], elbow: [1, 0, -0.55], palm: [-0.22, -1, 0.12], twist: 30 };
const SKIRT = { to: [0.29, 1.0, 0.0], elbow: [0.5, 0, -1], palm: [0.35, -1, 0.15], twist: 20 };
const HEART = { to: [0.09, 1.3, 0.17], elbow: [1, -0.75, 0], palm: [-0.62, 0.66, -0.2], twist: 60 };
const NAPE = { to: [0.12, 1.63, -0.09], elbow: [1, 0.35, 0.3], palm: [-0.8, 0.1, -0.5] };
const WAIST = { to: [0.16, 1.17, 0.13], elbow: [1, -0.15, -0.45], palm: [-0.85, -0.15, 0.15], twist: 40 };
// `palm` donne la direction des doigts : la main prolonge l'avant-bras, à peine cassée.
// Bras de danse : tendu sur le côté, arrondi devant, ouvert haut, levé en couronne, ramassé vers le sol.
const SIDE = { to: [0.68, 1.36, 0.12], elbow: [0.1, -1, -0.8], palm: [1, -0.35, 0.3] };
const ROUND = { to: [0.04, 1.17, 0.36], elbow: [1, -0.1, 0.25], palm: [-1, -0.25, 0.35] };
const WIDE = { to: [0.67, 1.54, 0.12], elbow: [0.1, -1, -0.8], palm: [1, 0.05, 0.3] };
const CROWN = { to: [0.36, 1.92, 0.08], elbow: [1, -0.2, -0.1], palm: [-0.75, 1, 0.2] };
const SCOOP = { to: [0.3, 0.9, 0.36], elbow: [1, 0.1, -0.6], palm: [-0.55, -0.5, 1] };
const PROUD = { to: [0.33, 1.02, 0.05], elbow: [1, 0, -0.6], palm: [-0.7, -1, 0.1], twist: 24 };

/** Pose fixe de chaque nom. Celles des tendances ne se choisissent pas seules : une phrase les enchaîne. */
export const ATTITUDES = {
  ...POSES, ...FIGURES,
  relache: attitude({ sway: 3, turn: 3, tuck: 3, chest: -4, arch: -16, look: -6, tip: 5, chin: -26, L: down('L', { hang: 7, swing: 12, flex: 10 }), R: down('R', { hang: 7, swing: 12, flex: 10 }) }),
  'deux-hanches': attitude({ L: HAND_ON_HIP.L, R: HAND_ON_HIP.R, look: 2, tip: 0, chin: 3 }),
  cuisses: attitude({ sway: 1.5, turn: 0, chest: 0, arch: 5, look: 0, tip: 0, chin: 4, L: lay('L', THIGH), R: lay('R', THIGH), free: { to: [-0.1, 0.09], heel: 0, toe: 10 } }),
  coeur: attitude({ sway: 4, turn: 5, chest: -5, arch: 3, look: -9, tip: 4, L: down('L'), R: lay('R', HEART), free: { hip: 10, knee: 12 } }),
  nuque: attitude({ L: HAND_ON_HIP.L, R: lay('R', NAPE), look: 14, tip: 5, chest: -4, chin: 4 }),
  taille: attitude({ sway: 5, turn: 8, chest: -16, L: lay('L', WAIST), R: down('R', { hang: 15 }), look: -14, tip: 3, free: { to: [-0.1, 0.17], heel: 0, toe: 10 } }),
  jupe: attitude({ sway: 4, turn: 6, arch: 4, chest: -6, look: -6, tip: 3, L: lay('L', SKIRT), R: lay('R', SKIRT) }),
  epaule: attitude({ sway: 4, turn: 0, chest: 22, look: 56, tip: 3, chin: 3, L: down('L', { hang: 16 }), R: down('R', { hang: 16 }), free: { hip: 9, knee: 20, adduct: -8 } }),
  reverence: attitude({ sway: 2, turn: 0, tuck: 14, chest: 0, arch: -30, look: 0, tip: 0, chin: -24, bend: 34, L: lay('L', WAIST), R: down('R', { hang: 34, swing: -18, flex: 10 }), free: { to: [-0.13, -0.24], heel: 38 } }),
  fiere: attitude({ sway: 6, turn: 2, chest: -4, arch: 9, look: 0, tip: 0, chin: 9, L: lay('L', PROUD), R: lay('R', PROUD), free: { hip: 12, knee: 21, adduct: -6, out: 8 } }),
  balance: attitude({ sway: 7, turn: 10, chest: -4, arch: 3, look: 30, tip: 5, chin: 4, L: lay('L', SIDE), R: lay('R', ROUND), free: { to: [-0.12, 0.02], heel: 30 } }),
  envol: attitude({ sway: 3, turn: 3, chest: 0, arch: 8, look: 6, tip: -3, chin: 10, L: lay('L', WIDE), R: lay('R', WIDE), free: { hip: 12, knee: 18, adduct: -4, out: 10 } }),
  cambre: attitude({ sway: 5, turn: 6, tuck: -4, chest: 4, arch: 18, look: -10, tip: -4, chin: 12, bend: 14, L: lay('L', SIDE), R: lay('R', CROWN), free: { to: [-0.08, 0.32], heel: 26 } }),
  plie: attitude({ sway: 4, turn: 4, tuck: 10, chest: -6, arch: -16, look: -8, tip: 4, chin: -14, bend: 30, L: lay('L', WIDE), R: lay('R', SCOOP), free: { to: [-0.12, -0.16], heel: 34 } }),
};
