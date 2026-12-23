// Ce que la fiche designer écrit d'une tenue : son titre, sa palette et sa construction.
import { PATTERNS } from '../garment/fabric.js';
import { bottomsOf, drapedDesign, isImported, isWhole, MODELS, partsOf, vesteDesign, vesteOf, VESTES } from '../garment/models.js';
import { isDraped, nameOf, SOUPLES } from '../garment/souples.js';
import { TRIMS, weaveOf } from '../garment/tailoring.js';

const BOTTOMS = { shorts: 'Short', trousers: 'Pantalon', ...Object.fromEntries(Object.keys(SOUPLES).map((id) => [id, nameOf(id)])) };
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const listed = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} et ${names.at(-1)}` : names[0]);
const MAKING = {
  chemise: (d) => `Boutons dorés  ·  ${d.poche ? 'Poche côté cœur' : 'Sans poche'}`,
  tee: () => 'Manches courtes, ourlet surpiqué',
  polo: () => 'Patte courte, deux boutons ton sur ton',
  tunique: () => 'Boutonnage asymétrique, bas arrondi',
  robe: () => 'Jupe d’un seul tenant, longueur genou',
  maillot: (d) => (d.nom || d.numero ? `Flocage dos  ·  ${[d.nom, d.numero].filter(Boolean).join('  /  ')}  ·  ${d.encre.toUpperCase()}` : 'Sans flocage nominatif'),
};

/**
 * @param {object} d création complète, telle que la rend `resolveDesign`
 * @returns {{ title: string, palette: { part: string, title: string, cloth: string }[], details: string[] }} la première ligne de `details` est mise en avant
 */
export function describe(d) {
  const model = MODELS[d.type], drawn = isImported(d.type), kind = bottomsOf(d), bottom = BOTTOMS[kind], veste = VESTES[vesteOf(d)], draped = isDraped(kind) && SOUPLES[kind];
  // La palette est serrée : le nom complet du bas est déjà dans le titre. Une combinaison est taillée dans le tissu du haut, déjà nommé.
  const parts = { corps: ['Corps', weaveOf(d).label], second: ['Accent', ''], ...(model.cuff && { manches: ['Manches', ''] }), ...(bottom && kind !== 'combinaison' && { bas: [bottom.split(' ')[0], draped ? weaveOf(drapedDesign(d)).label : ''] }), ...(veste && { surtout: [veste.label, weaveOf(vesteDesign(d)).label] }) };
  const worn = isWhole(d.type) ? 'Corsage baleiné, fermeture au dos' : d.port === 'rentre' ? 'Porté rentré  ·  Ceinture 32 mm' : 'Porté sorti';
  return {
    title: listed([veste?.label, model.label, bottom].filter(Boolean).map((name, i) => (i ? lower(name) : name))),
    palette: Object.keys(parts).filter((part) => partsOf(d.type, d).includes(part)).map((part) => ({ part, title: parts[part][0], cloth: parts[part][1] })),
    details: [
      `${drawn ? 'Motif importé' : PATTERNS[d.motif].label}   /   ${drawn ? 'teintes et traits du dessin' : TRIMS[d.galon]}`,
      model.detail,
      drawn ? (model.dosLu ? 'Dos d’après son dessin' : 'Dos supposé, à vérifier avec le designer') : worn,
      MAKING[d.type]?.(d),
      draped && `${bottom}  ·  ${lower(draped.detail)}`,
      veste && `${veste.label}  ·  ${lower(veste.detail)}`,
    ].filter(Boolean),
  };
}
