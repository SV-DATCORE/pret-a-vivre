// Une version de la tenue : ce qui la fait, et ce qui la sépare d'une autre. Le corps, la salle et la pose n'en sont pas.
export const VERSION = ['design', 'placements', 'logo'];
export const versionOf = (state) => Object.fromEntries(VERSION.map((k) => [k, state[k]]));

/** Même contenu, quel que soit l'ordre des champs ; un champ sans valeur compte pour absent. */
function equal(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => equal(a[k], b[k]));
}
export const alike = (a, b) => VERSION.every((k) => equal(a[k], b[k]));

const ASPECTS = [
  ['pièces', ['type', 'bottom', 'port', 'veste']], ['mesures', ['retouches']], ['finitions', ['garnitures', 'galon', 'poche']], ['tissu', ['tissu', 'toile', 'drap', 'coupon']],
  ['couleurs', ['corps', 'second', 'manches', 'bas', 'surtout', 'motif']], ['griffe', ['zones', 'finition']], ['flocage', ['nom', 'numero']],
], OTHER = 'coupe';
/** Ce qui change d'une version à l'autre, en mots. @param {object} a @param {object} b @returns {string[]} */
export function differences(a, b) {
  const moved = [...new Set([...Object.keys(a.design), ...Object.keys(b.design)])].filter((k) => !equal(a.design[k], b.design[k])), named = new Set(moved.map((k) => ASPECTS.find(([, fields]) => fields.includes(k))?.[0] ?? OTHER));
  if (!equal(a.placements, b.placements) || !equal(a.logo, b.logo)) named.add('griffe');
  return [...ASPECTS.map(([name]) => name), OTHER].filter((name) => named.has(name));
}
