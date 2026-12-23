// État de l'application : un objet immuable, remplacé à chaque changement.
import { PASSAGES } from './collection.js';
import { THREADS } from './config.js';
import { fitWidth, isFull, placed, resolvePlacements, wrapAngle, ZONES } from './garment/design.js';
import { layoutOf, partsOf, tucks } from './garment/models.js';

export const INITIAL = {
  step: 'accueil', design: PASSAGES[0].design, logo: PASSAGES[0].logo, placements: {}, animation: 'poser', set: 'travail', mannequin: 'blanc', silhouette: 'elancee', part: 'corps', tab: 'couleurs', logoId: null, window: false, sound: true,
};
const PARTS = ['corps', 'second', 'manches', 'bas', 'surtout'], LAPEL = 'noir'; // couleur d'une veste qu'on vient de choisir
const withZones = (s, zones) => ({ ...s, design: { ...s.design, zones } });
const known = (id) => THREADS.some((t) => t.id === id);

export const actions = {
  setDesign: (s, patch) => {
    const next = { ...s.design, ...patch, ...(patch.bottom === 'combinaison' ? { port: 'rentre' } : {}), ...(patch.veste && !(patch.surtout ?? s.design.surtout) ? { surtout: LAPEL } : {}) }, design = tucks(next.type) ? next : { ...next, port: 'libre' }; // une robe ne se rentre pas
    return { ...s, design, ...(partsOf(next.type, next).includes(s.part) ? {} : { part: 'corps' }), ...(design.type !== 'maillot' && s.tab === 'flocage' ? { tab: 'logo' } : {}) };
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
    return isFull(s.design, s.placements) ? s : { ...withZones(s, [...s.design.zones, id]), logoId: id };
  },
  // Logo libre, posé là où la personne a touché le tissu.
  addLogo: (s, at) => {
    if (isFull(s.design, s.placements)) return s;
    let n = 1;
    while (s.design.zones.includes(`libre-${n}`)) n += 1;
    const id = `libre-${n}`;
    return { ...withZones(s, [...s.design.zones, id]), placements: { ...s.placements, [id]: placed(undefined, { at }, s.design.type) }, logoId: id };
  },
  removeLogo: (s, id) => {
    const zones = s.design.zones.filter((z) => z !== id), { [id]: _, ...placements } = s.placements;
    // Le suivant doit se voir sur la tenue portée.
    return { ...withZones(s, zones), placements, logoId: s.logoId === id ? resolvePlacements({ ...s.design, zones }, placements).at(-1)?.id ?? null : s.logoId };
  },
  selectLogo: (s, id) => (id === s.logoId || (id && !s.design.zones.includes(id)) ? s : { ...s, logoId: id }),
  // `patch` : { at, width, angle }. La taille reste dans ce que la pièce de tissu permet.
  adjustLogo: (s, id, patch) => {
    const spot = resolvePlacements(s.design, s.placements).find((p) => p.id === id);
    if (!spot) return s;
    const { at, width, angle } = { ...spot, ...patch }, layout = layoutOf(s.design.type);
    return { ...s, placements: { ...s.placements, [id]: placed(s.placements[id], { at, width: fitWidth(at, width, layout), angle: wrapAngle(angle) }, s.design.type) } };
  },
  setLettering: (s, { nom, numero }) => ({
    ...s, design: {
      ...s.design,
      ...(nom === undefined ? {} : { nom: nom.toUpperCase().replace(/[^\p{L}\p{N} .'-]/gu, '').slice(0, 14) }),
      ...(numero === undefined ? {} : { numero: numero.replace(/\D/g, '').slice(0, 2) }),
    },
  }),
  applyExample: (s, id) => {
    const e = PASSAGES.find((x) => x.id === id);
    if (!e) return s;
    return actions.adopt(s, { design: { ...e.design }, logo: { ...e.logo }, placements: {} });
  },
  // Une création entière prend la place de l'autre : les réglages ouverts doivent exister pour la nouvelle pièce.
  adopt: (s, creation) => {
    const { type } = creation.design, tab = type !== 'maillot' && s.tab === 'flocage' ? 'logo' : s.tab, part = partsOf(type, creation.design).includes(s.part) ? s.part : 'corps';
    return { ...s, ...creation, logoId: null, tab, part };
  },
  // Une pièce choisie n'a pas pu être chargée : on garde celle qui est portée. `key` : type, bottom ou veste.
  // Le short ne se porte que sous un haut sorti : une combinaison absente le rend comme il était.
  refuse: (s, key, asked, worn) => (s.design[key] === asked ? { ...s, design: { ...s.design, [key]: worn ?? undefined, ...(key === 'bottom' && worn === 'shorts' && { port: 'libre' }) } } : s),
  set: (s, patch) => ({ ...s, ...patch }),
  // La silhouette choisie n'a pas pu être chargée : on garde celle qui est portée. L'historique l'oublie.
  withdraw: (s, silhouette) => ({ ...s, silhouette }),
};

export function createStore(initial = INITIAL) {
  let state = initial;
  const listeners = new Set();
  const dispatch = (name, ...args) => {
    const next = actions[name](state, ...args);
    if (next === state) return state;
    const previous = state;
    state = next;
    listeners.forEach((fn) => fn(state, previous, name));
    return state;
  };
  return { get: () => state, dispatch, subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); } };
}
