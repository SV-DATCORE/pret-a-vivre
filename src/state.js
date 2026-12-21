// État de l'application : un objet immuable, remplacé à chaque changement.
import { EXAMPLES, THREADS } from './config.js';
import { fitWidth, MAX_LOGOS, resolvePlacements, wrapAngle, ZONES } from './garment/design.js';

export const INITIAL = {
  step: 'accueil', design: EXAMPLES[0].design, logo: EXAMPLES[0].logo, placements: {}, animation: 'poser', set: 'travail', skin: 1, hair: 'boucles', bijoux: 'creoles', part: 'corps', tab: 'logo', logoId: null, window: false, sound: true,
};
const PARTS = ['corps', 'second', 'manches', 'bas'];
const withZones = (s, zones) => ({ ...s, design: { ...s.design, zones } });
const known = (id) => THREADS.some((t) => t.id === id);

export const actions = {
  setDesign: (s, patch) => {
    const design = { ...s.design, ...patch };
    return { ...s, design, ...(design.type !== 'maillot' && s.tab === 'flocage' ? { tab: 'logo' } : {}) };
  },
  setColor: (s, part, id) => {
    if (!PARTS.includes(part) || !known(id)) return s;
    // Tant que les manches sont de la couleur du corps, elles le suivent.
    const follow = part === 'corps' && s.design.manches === s.design.corps ? { manches: id } : {};
    return { ...s, design: { ...s.design, ...follow, [part]: id } };
  },
  // Emplacement proposé : posé d'un clic (et sélectionné), retiré de même.
  toggleZone: (s, id) => {
    if (!ZONES[id]) return s;
    if (s.design.zones.includes(id)) return actions.removeLogo(s, id);
    return s.design.zones.length >= MAX_LOGOS ? s : { ...withZones(s, [...s.design.zones, id]), logoId: id };
  },
  // Logo libre, posé là où la personne a touché le tissu.
  addLogo: (s, at) => {
    if (s.design.zones.length >= MAX_LOGOS) return s;
    const id = `libre-${1 + Math.max(0, ...s.design.zones.map((z) => Number(z.split('-')[1]) || 0))}`;
    return { ...withZones(s, [...s.design.zones, id]), placements: { ...s.placements, [id]: { at } }, logoId: id };
  },
  removeLogo: (s, id) => {
    const zones = s.design.zones.filter((z) => z !== id), { [id]: _, ...placements } = s.placements;
    return { ...withZones(s, zones), placements, logoId: s.logoId === id ? zones.at(-1) ?? null : s.logoId };
  },
  selectLogo: (s, id) => (id === s.logoId || (id && !s.design.zones.includes(id)) ? s : { ...s, logoId: id }),
  // `patch` : { at, width, angle }. La taille reste dans ce que la pièce de tissu permet.
  adjustLogo: (s, id, patch) => {
    const spot = resolvePlacements(s.design, s.placements).find((p) => p.id === id);
    if (!spot) return s;
    const { at, width, angle } = { ...spot, ...patch };
    return { ...s, placements: { ...s.placements, [id]: { at, width: fitWidth(at, width), angle: wrapAngle(angle) } } };
  },
  setLettering: (s, { nom, numero }) => ({
    ...s, design: {
      ...s.design,
      ...(nom === undefined ? {} : { nom: nom.toUpperCase().replace(/[^\p{L}\p{N} .'-]/gu, '').slice(0, 14) }),
      ...(numero === undefined ? {} : { numero: numero.replace(/\D/g, '').slice(0, 2) }),
    },
  }),
  applyExample: (s, id) => {
    const e = EXAMPLES.find((x) => x.id === id);
    if (!e) return s;
    const tab = e.design.type !== 'maillot' && s.tab === 'flocage' ? 'logo' : s.tab;
    return { ...s, design: { ...e.design }, logo: { ...e.logo }, placements: {}, logoId: null, tab };
  },
  set: (s, patch) => ({ ...s, ...patch }),
};

export function createStore(initial = INITIAL) {
  let state = initial;
  const listeners = new Set();
  const dispatch = (name, ...args) => {
    const next = actions[name](state, ...args);
    if (next === state) return state;
    const previous = state;
    state = next;
    listeners.forEach((fn) => fn(state, previous));
    return state;
  };
  return { get: () => state, dispatch, subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); } };
}
