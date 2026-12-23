// Les finitions qu'on coud sur une pièce, et celles que chaque pièce accepte. La forme de chacune est dans passementerie.js.
const RIMS = { volant: 'Volant', perles: 'Perles', paillettes: 'Paillettes' };

/** Réglages d'une pièce : ce qu'on choisit, dans l'ordre du panneau. Sans choix, la pièce garde sa finition d'origine. */
export const FIELDS = {
  ourlet: { label: 'Ourlet', none: 'Nu', options: RIMS },
  encolure: { label: 'Encolure', none: 'Nue', options: RIMS },
  poignets: { label: 'Poignets', none: 'Nus', options: RIMS },
  noeud: { label: 'Nœud', none: 'Aucun', options: { encolure: 'À l’encolure', dos: 'Au dos' } },
  fermeture: { label: 'Fermeture à glissière', none: 'D’origine', options: { devant: 'Devant', dos: 'Au dos' } },
  boutons: { label: 'Boutons', none: 'D’origine', options: { dore: 'Dorés', nacre: 'Nacre', corne: 'Corne', strass: 'Strass', perle: 'Perles', tissu: 'Recouverts' } },
  piqures: { label: 'Surpiqûres', none: 'Ton sur ton', options: { accent: 'Accent', ecru: 'Écru', or: 'Or' } },
  ton: { label: 'Couleur des garnitures', none: 'Ton sur ton', options: { accent: 'Accent' } },
};
const RIM = Object.keys(RIMS), every = (field) => Object.keys(FIELDS[field].options);
/** Garnitures taillées dans un tissu ou teintes : elles seules prennent la couleur d'accent. */
const TINTED = { ourlet: ['volant', 'paillettes'], encolure: ['volant', 'paillettes'], poignets: ['volant', 'paillettes'], noeud: every('noeud'), fermeture: every('fermeture'), boutons: ['tissu'] };

/**
 * Finitions permises sur une pièce, telle qu'elle est portée.
 * @param {'haut'|'bas'|'veste'} piece @param {object|undefined} sheet sa fiche
 * @param {{ tucked?: boolean }} [worn] `tucked` : haut rentré ; son ourlet est caché, et c'est la jupe qui montre son dos
 * @returns {Record<string, string[]>}
 */
export function finishesOf(piece, sheet, { tucked = false } = {}) {
  if (!sheet) return {};
  if (piece === 'bas') return { ourlet: RIM, ...(tucked && { noeud: ['dos'] }), piqures: every('piqures'), ton: ['accent'] };
  if (piece === 'veste') return { poignets: RIM, boutons: every('boutons'), piqures: every('piqures'), ton: ['accent'] };
  return {
    ...(!tucked && { ourlet: RIM }), ...(!sheet.collar && { encolure: RIM }), ...(sheet.cuff && { poignets: RIM }),
    noeud: tucked ? ['encolure'] : every('noeud'),
    // Le dessin importé montre déjà sa fermeture et ses coutures.
    ...(!sheet.imported && { fermeture: sheet.collar ? ['devant'] : every('fermeture'), ...(sheet.buttons && { boutons: every('boutons') }), piqures: every('piqures') }),
    ton: ['accent'],
  };
}

/** Ne garde que les finitions permises. @param {unknown} wanted @param {Record<string, string[]>} allowed @returns {Record<string, string>} */
export const trimmed = (wanted, allowed) => Object.fromEntries(Object.entries(allowed).flatMap(([field, ids]) => {
  const v = typeof wanted === 'object' && wanted !== null && Object.hasOwn(wanted, field) ? wanted[field] : undefined;
  return ids.includes(v) ? [[field, v]] : [];
}));

/** Une couleur d'accent ne sert que s'il y a de quoi la porter. @param {Record<string, string>} trims */
export const tints = (trims) => Object.entries(TINTED).some(([field, ids]) => ids.includes(trims[field]));
/** Finitions qui se cousent en volume ; les surpiqûres, elles, se peignent. */
export const sculpted = (trims) => Object.keys(trims).some((field) => field !== 'piqures' && field !== 'ton');
/** Finitions choisies, en toutes lettres : « Volant à l'ourlet, nœud au dos ». @param {Record<string, string>} trims @returns {string[]} */
export function named(trims) {
  const at = { ourlet: 'à l’ourlet', encolure: 'à l’encolure', poignets: 'aux poignets' }, lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
  return Object.entries(trims).flatMap(([field, id]) => {
    const { label, options } = FIELDS[field];
    if (at[field]) return [`${options[id]} ${at[field]}`];
    if (field === 'boutons') return [id === 'corne' || id === 'nacre' ? `Boutons de ${lower(options[id])}` : id === 'strass' ? 'Boutons de strass' : id === 'perle' ? 'Boutons perles' : `Boutons ${lower(options[id])}`];
    return field === 'ton' ? [] : [`${field === 'piqures' ? 'Surpiqûres' : label} ${id === 'accent' ? 'd’accent' : id === 'or' ? 'dorées' : id === 'ecru' ? 'écrues' : lower(options[id])}`];
  });
}
