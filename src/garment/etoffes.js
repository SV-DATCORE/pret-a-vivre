// La tissuthèque : dix étoffes de couture qu'on peut couper dans n'importe quelle pièce. Leurs tuiles sont modelées fil à fil dans Blender (tools/couture/etoffes.py).
// Une étoffe ne change pas que l'aspect : sa main décide du tombé (`hand`, voir tombes.js) et `cloth` du mouvement.
// `tile` : côté de la tuile sur le vêtement, en mètres. `tint` : seconde couleur, que la tuile place elle-même (trame du denim, doublure vue par les jours de la dentelle).
const LIGHTER = 0.42, WEFT = '#ece5d6';

export const ETOFFES = {
  soie: {
    label: 'Soie', detail: 'Taffetas de fils continus : un lustre doux, des plis fins qui coulent.', hand: 'fluide', weave: 'soie',
    rough: .46, sheen: .60, sheenRough: .46, sheenLift: .32, spec: .46, tile: .0075, bump: .13, grain: .05, roughVar: .10, foldAmp: .95,
    cloth: { bend: .06, stretch: .95, squash: .44, damp: .985, gravity: .074, follow: .008, hold: .20 },
  },
  satin: {
    label: 'Satin', detail: 'De longs fils flottants : la lumière glisse, le tissu tombe lourd et souple.', hand: 'fluide', weave: 'satin', own: true,
    rough: .36, sheen: .70, sheenRough: .44, sheenLift: .30, spec: .56, tile: .008, bump: .09, grain: .03, roughVar: .08, foldAmp: 1,
    cloth: { bend: .08, stretch: .95, squash: .46, damp: .985, gravity: .088, follow: .008, hold: .22 },
  },
  velours: {
    label: 'Velours', detail: 'Un poil dressé qui boit la lumière : des creux profonds, des bords clairs.', hand: null, weave: 'velours',
    rough: .98, sheen: .85, sheenRough: .60, sheenLift: .12, spec: .05, tile: .013, bump: .34, grain: .16, roughVar: .04, foldAmp: 1.4,
    cloth: { bend: .34, stretch: .98, squash: .76, damp: .972, gravity: .096, follow: .011, hold: .42 },
  },
  crepe: {
    label: 'Crêpe', detail: 'Des fils très tordus, un grain mat et sec : il suit le corps sans coller.', hand: null, weave: 'crepe',
    rough: .88, sheen: .26, sheenRough: .60, sheenLift: .20, spec: .20, tile: .010, bump: .30, grain: .08, roughVar: .08, foldAmp: 1.15,
    cloth: { bend: .20, stretch: .97, squash: .66, damp: .980, gravity: .080, follow: .010, hold: .32 },
  },
  tulle: {
    label: 'Tulle', detail: 'Un filet à six côtés, léger et raide, en plusieurs épaisseurs : la pièce prend du volume.', hand: 'raide', weave: 'tulle',
    rough: .74, sheen: .42, sheenRough: .50, sheenLift: .45, spec: .24, tile: .020, bump: .30, grain: .22, roughVar: .10, foldAmp: .80, tint: ({ corps }, mixed) => mixed(corps, '#ffffff', LIGHTER),
    cloth: { bend: .66, stretch: .99, squash: .90, damp: .958, gravity: .034, follow: .016, hold: .70 },
  },
  dentelle: {
    label: 'Dentelle', detail: 'Des roses sur un réseau, doublées dans la seconde couleur.', hand: null, weave: 'dentelle',
    rough: .82, sheen: .34, sheenRough: .56, sheenLift: .30, spec: .20, tile: .120, bump: .46, grain: .24, roughVar: .10, foldAmp: 1, tint: ({ second }) => second,
    cloth: { bend: .22, stretch: .96, squash: .64, damp: .978, gravity: .070, follow: .010, hold: .34 },
  },
  denim: {
    label: 'Denim', detail: 'Un sergé serré, la trame écrue sous la chaîne teinte : il se tient et casse net.', hand: 'raide', weave: 'denim',
    rough: .92, sheen: .14, sheenRough: .80, sheenLift: .14, spec: .16, tile: .012, bump: .44, grain: .16, roughVar: .08, foldAmp: 1.05, tint: ({ corps }, mixed) => mixed(corps, WEFT, .8),
    cloth: { bend: .58, stretch: .99, squash: .90, damp: .966, gravity: .084, follow: .013, hold: .58 },
  },
  tweed: {
    label: 'Tweed', detail: 'De grosses laines chinées, mêlées à la seconde couleur : épais, un peu raide.', hand: 'raide', weave: 'tweed',
    rough: .95, sheen: .20, sheenRough: .78, sheenLift: .16, spec: .12, tile: .042, bump: .66, grain: .22, roughVar: .08, foldAmp: 1.05, tint: ({ second }) => second,
    cloth: { bend: .52, stretch: .99, squash: .88, damp: .966, gravity: .078, follow: .013, hold: .54 },
  },
  cuir: {
    label: 'Cuir', detail: 'Une peau grainée, souple et lisse : peu de plis, larges et ronds.', hand: 'raide', weave: 'cuir',
    rough: .48, sheen: .06, sheenRough: .60, sheenLift: .10, spec: .58, tile: .034, bump: .34, grain: .20, roughVar: .16, foldAmp: .90,
    cloth: { bend: .72, stretch: 1, squash: .94, damp: .962, gravity: .088, follow: .013, hold: .66 },
  },
  paillettes: {
    label: 'Paillettes', detail: 'Des sequins cousus un à un, en écailles : chacun prend la lumière à son tour.', hand: 'fluide', weave: 'paillettes',
    rough: .24, sheen: .10, sheenRough: .40, sheenLift: .30, spec: .80, tile: .034, bump: .62, grain: .26, roughVar: .10, foldAmp: 1.05, metal: .72,
    cloth: { bend: .10, stretch: .96, squash: .50, damp: .982, gravity: .102, follow: .008, hold: .24 },
  },
};

/** @param {unknown} id @returns {boolean} */
export const isEtoffe = (id) => typeof id === 'string' && Object.hasOwn(ETOFFES, id);
/** Étoffe dont la tuile a son propre fichier (src/assets/tissus) : celle du satin est déjà avec les armures de base. */
export const isFiled = (id) => isEtoffe(id) && !ETOFFES[id].own;

const channels = (hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
/** Mélange deux teintes `#rrggbb`. @param {number} share part de la seconde */
export const mixed = (a, b, share) => { const [from, to] = [channels(a), channels(b)]; return `#${from.map((v, k) => Math.round(v + (to[k] - v) * share).toString(16).padStart(2, '0')).join('')}`; };
/** Seconde couleur d'une pièce coupée dans cette étoffe, `null` si elle n'en a qu'une. @param {{ tissu?: string, corps: string, second: string }} design couleurs résolues */
export const tintOf = (design) => (isEtoffe(design.tissu) ? ETOFFES[design.tissu].tint?.(design, mixed) ?? null : null);

// Une même étoffe ne bouge pas pareil partout : une jupe se balance comme un pendule de sa longueur, une veste est entoilée.
const MOVES = {
  jupe: (c) => ({ ...c, gravity: c.gravity * .72, follow: .004, hold: .28 + c.hold * .5 }),
  veste: (c) => ({ ...c, bend: Math.max(c.bend, .40), squash: Math.max(c.squash, .80), damp: Math.min(c.damp, .970), hold: Math.max(c.hold, .45) }),
  haut: (c) => c,
};
const cut = Object.fromEntries(Object.entries(MOVES).map(([family, move]) => [family, Object.fromEntries(Object.entries(ETOFFES).map(([id, e]) => [id, { ...e, cloth: move(e.cloth) }]))]));
/** Les étoffes, réglées pour une famille de pièces. @param {'haut'|'jupe'|'veste'} family @returns {typeof ETOFFES} */
export const etoffesFor = (family) => cut[family];
