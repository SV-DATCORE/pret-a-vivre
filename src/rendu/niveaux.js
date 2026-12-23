// Réglages du rendu réaliste selon l'appareil, et calculs communs à l'écran et à la photo.

/** `passes` : rayons par pixel ; `scale` : part des pixels de l'écran ; `fine`, `common` : côté des textures ; `tiles` : découpe de l'image. */
export const LEVELS = {
  mobile: { passes: 140, scale: 0.55, fine: 1024, common: 512, bounces: 3, tiles: 6, photo: { w: 1080, h: 1350, passes: 90 } },
  bureau: { passes: 400, scale: 1, fine: 2048, common: 1024, bounces: 4, tiles: 6, photo: { w: 1440, h: 1800, passes: 180 } },
};
// Au-delà de ce nombre de pixels, l'œil ne gagne rien et la mémoire graphique s'épuise (écrans 5K).
const MOST = 4e6;
/** Pixels calculés par pixel de page. */
export const densityOf = (w, h, ratio, scale) => Math.min(ratio * scale, Math.sqrt(MOST / Math.max(1, w * h)));
export const DEFAULTS = { light: 0, blur: 20 };
export const levelFor = () => (matchMedia('(pointer: coarse)').matches ? LEVELS.mobile : LEVELS.bureau);

const CLEAR = 3.2, WIDEST = 0.09, BUST = 1.25, DEPTH = 0.14, NEAREST = 0.3, SLOW = 1 / 22, QUICK = 1 / 38;
// Une photo s'arrête au nombre de passes prévu, ou après ce temps (secondes) si le grain est déjà fin.
const PATIENCE = 30, FINE = 56;

/** Force du filtre, comme le grain lui-même : elle baisse avec la racine du nombre de passes. */
export const grainAt = (samples) => Math.min(1, CLEAR / Math.sqrt(Math.max(1, samples)));

/** Réglages optiques : la netteté se fait sur le devant du buste ; `blur` va de 0 à 100. */
export function lensOf(eye, { x, z }, blur) {
  return { focus: Math.max(NEAREST, Math.hypot(eye.x - x, eye.y - BUST, eye.z - z) - DEPTH), blur: (blur / 100) ** 1.5 * WIDEST };
}

/** Carrés calculés par image : plus la machine peine, moins on lui en demande. */
export function nextLoad(load, seconds, most) {
  if (seconds > SLOW) return Math.max(1, Math.floor(load * 0.6));
  if (seconds < QUICK) return Math.min(most, load + Math.max(1, Math.round(load * 0.25)));
  return load;
}

/** Avancement d'une photo, de 0 à 1 : les passes voulues, ou le temps écoulé dès que le grain est fin. */
export const enough = (samples, passes, seconds) => Math.min(1, Math.max(samples / passes, Math.min(seconds / PATIENCE, samples / Math.min(FINE, passes))));
