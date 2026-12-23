// Ce que la fiche designer écrit d'une tenue : son titre, sa palette, sa construction et ce qu'on y a changé à l'établi.
import { couponAt } from '../garment/design.js';
import { PATTERNS } from '../garment/fabric.js';
import { bottomsOf, drapedDesign, isImported, isWhole, MODELS, partsOf, retouchOf, trimsOf, vesteDesign, vesteOf, VESTES } from '../garment/models.js';
import { named } from '../garment/garnitures.js';
import { noted } from '../garment/retouches.js';
import { isDraped, nameOf, SOUPLES } from '../garment/souples.js';
import { TRIMS, weaveOf } from '../garment/tailoring.js';

const BOTTOMS = { shorts: 'Short', trousers: 'Pantalon', ...Object.fromEntries(Object.keys(SOUPLES).map((id) => [id, nameOf(id)])) };
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
/** Des mentions réunies en une phrase. */
const sentence = (list) => list.map((s, i) => (i ? lower(s) : s)).join(', ');
const listed = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} et ${names.at(-1)}` : names[0]);
/** Le visiteur a choisi ses boutons, ou une fermeture à leur place. */
const buttoned = (d) => { const { boutons, fermeture } = trimsOf(d, 'haut'); return Boolean(boutons) || fermeture === 'devant'; };
const MAKING = {
  chemise: (d) => `${buttoned(d) ? '' : 'Boutons dorés  ·  '}${d.poche ? 'Poche côté cœur' : 'Sans poche'}`,
  tee: () => 'Manches courtes, ourlet surpiqué',
  polo: (d) => `Patte courte${buttoned(d) ? '' : ', deux boutons ton sur ton'}`,
  tunique: () => 'Boutonnage asymétrique, bas arrondi',
  robe: (d) => `Jupe d’un seul tenant${retouchOf(d, 'haut').long ? '' : ', longueur genou'}`,
  maillot: (d) => (d.nom || d.numero ? `Flocage dos  ·  ${[d.nom, d.numero].filter(Boolean).join('  /  ')}  ·  ${d.encre.toUpperCase()}` : 'Sans flocage nominatif'),
};

/**
 * @param {object} d création complète, telle que la rend `resolveDesign`
 * @returns {{ title: string, palette: { part: string, title: string, cloth: string, coupon: object|null }[], details: string[], bench: { name: string, notes: string[] }[] }}
 *   la première ligne de `details` est mise en avant ; `bench` : mesures et finitions choisies, pièce par pièce
 */
export function describe(d) {
  const model = MODELS[d.type], drawn = isImported(d.type), kind = bottomsOf(d), bottom = BOTTOMS[kind], veste = VESTES[vesteOf(d)], draped = isDraped(kind) && SOUPLES[kind];
  // La palette est serrée : le nom complet du bas est déjà dans le titre. Une combinaison est taillée dans le tissu du haut, déjà nommé.
  const parts = { corps: ['Corps', weaveOf(d).label], second: ['Accent', ''], ...(model.cuff && { manches: ['Manches', ''] }), ...(bottom && kind !== 'combinaison' && { bas: [bottom.split(' ')[0], draped ? weaveOf(drapedDesign(d)).label : ''] }), ...(veste && { surtout: [veste.label, weaveOf(vesteDesign(d)).label] }) };
  const worn = isWhole(d.type) ? `Corsage baleiné, fermeture ${trimsOf(d, 'haut').fermeture === 'devant' ? 'devant' : 'au dos'}` : d.port === 'rentre' ? 'Porté rentré  ·  Ceinture 32 mm' : 'Porté sorti';
  return {
    title: listed([veste?.label, model.label, bottom].filter(Boolean).map((name, i) => (i ? lower(name) : name))),
    palette: Object.keys(parts).filter((part) => partsOf(d.type, d).includes(part)).map((part) => ({ part, title: parts[part][0], cloth: parts[part][1], coupon: couponAt(d, part) })),
    details: [
      `${drawn ? 'Motif importé' : PATTERNS[d.motif].label}   /   ${drawn ? 'teintes et traits du dessin' : TRIMS[d.galon]}`,
      model.detail,
      drawn ? (model.dosLu ? 'Dos d’après son dessin' : 'Dos supposé, à vérifier avec le designer') : worn,
      MAKING[d.type]?.(d),
      draped && `${bottom}  ·  ${lower(draped.detail)}`,
      veste && `${veste.label}  ·  ${lower(veste.detail)}`,
    ].filter(Boolean),
    bench: [['haut', model.label], ['bas', bottom], ['veste', veste?.label]].filter(([, name]) => name).map(([piece, name]) => ({ name, notes: [noted(retouchOf(d, piece)), named(trimsOf(d, piece))].filter((list) => list.length).map(sentence) })).filter(({ notes }) => notes.length),
  };
}
