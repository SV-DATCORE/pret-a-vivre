// Calculs des commandes de vue, sans écran : vues nommées, repère, transformations au clavier. Axes nommés comme dans Blender (Z en hauteur).
const TURN = 2 * Math.PI, HALF = Math.PI / 2, TOP = 1.5, UNDER = -0.12, SNAP = 5;
export const LIMITS = { low: UNDER, high: TOP };

/** Vues franches : azimut et élévation en radians. */
export const VIEWS = {
  face: { label: 'Face', key: '1', az: 0, el: 0 }, profil: { label: 'Profil', key: '3', az: HALF, el: 0 },
  dos: { label: 'Dos', key: 'Ctrl 1', az: Math.PI, el: 0 }, dessus: { label: 'Dessus', key: '7', az: 0, el: TOP },
};
/** Axes du repère et vue obtenue en touchant chaque bout. */
export const AXES = [
  { id: 'x', sign: 1, dir: [1, 0, 0], view: VIEWS.profil }, { id: 'x', sign: -1, dir: [-1, 0, 0], view: { az: -HALF, el: 0 } },
  { id: 'y', sign: 1, dir: [0, 0, -1], view: VIEWS.dos }, { id: 'y', sign: -1, dir: [0, 0, 1], view: VIEWS.face },
  { id: 'z', sign: 1, dir: [0, 1, 0], view: VIEWS.dessus }, { id: 'z', sign: -1, dir: [0, -1, 0], view: { az: 0, el: UNDER } },
];

/** Une direction vue par la caméra : `x` vers la droite, `y` vers le haut, `depth` vers l'œil. */
export function project([x, y, z], az, el) {
  const [ca, sa, ce, se] = [Math.cos(az), Math.sin(az), Math.cos(el), Math.sin(el)];
  return { x: x * ca - z * sa, y: y * ce - (x * sa + z * ca) * se, depth: (x * sa + z * ca) * ce + y * se };
}

/** Plus court chemin d'un angle à un autre, en radians. */
export const shortest = (from, to) => ((((to - from + Math.PI) % TURN) + TURN) % TURN) - Math.PI;

export const MODES = {
  deplacer: { key: 'g', label: 'Déplacer', hint: 'Déplacez la griffe sur le tissu' },
  tourner: { key: 'r', label: 'Tourner', hint: 'Tournez autour de la griffe, ou tapez un angle' },
  agrandir: { key: 's', label: 'Agrandir', hint: 'Éloignez-vous de la griffe, ou tapez un facteur' },
};

/** Saisie chiffrée pendant une transformation : « 1,5 », « -45 ». Renvoie la nouvelle saisie, ou `null` si la touche n'en fait pas partie. */
export function typing(text, key) {
  if (key === 'Backspace') return text.slice(0, -1);
  if (key === '-') return text.startsWith('-') ? text.slice(1) : `-${text}`;
  if (key === '.' || key === ',') return text.includes(',') ? text : `${text || '0'},`;
  return /^\d$/.test(key) && text.length < 7 ? text + key : null;
}
export const typed = (text) => { const v = Number.parseFloat(text.replace(',', '.')); return Number.isFinite(v) ? v : null; };

/**
 * Nouvelle taille ou nouvel angle d'une griffe, d'après le geste autour de son centre à l'écran.
 * @param {'tourner'|'agrandir'} mode
 * @param {{ width: number, angle: number }} start
 * @param {{ centre: number[], from: number[], to: number[], text?: string, snap?: boolean }} move
 */
export function transform(mode, start, { centre, from, to, text = '', snap = false }) {
  const value = typed(text), arm = (p) => [p[0] - centre[0], p[1] - centre[1]], [a, b] = [arm(from), arm(to)];
  if (mode === 'tourner') {
    const turned = value ?? (shortest(Math.atan2(a[1], a[0]), Math.atan2(b[1], b[0])) * 180) / Math.PI;
    return { angle: snap && value === null ? Math.round((start.angle + turned) / SNAP) * SNAP : start.angle + turned };
  }
  const factor = value ?? Math.hypot(...b) / Math.max(8, Math.hypot(...a));
  return { width: start.width * Math.max(0.01, Math.abs(factor)) };
}
