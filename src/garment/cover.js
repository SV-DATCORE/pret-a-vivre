// Ce que la tenue cache du corps. Le mannequin s'efface d'après ces mesures, jamais d'après une hauteur écrite d'avance.
import { armReach, UNDER_CROP } from '../body/surface.js';
import { level } from '../body/proportions.js';
import { isDraped, SOUPLES, WAIST_TOP } from './souples.js';
import { bottomsOf, hemOf, MODELS, retouchOf, vesteOf, VESTES, WAIST } from './models.js';

// Ourlet du short : celui de tools/couture/fiches.py.
// Un peu de jambe reste sous l'ourlet : le tissu bouge, la peau ne doit pas s'arrêter juste au bord.
const UNDER_SHORTS = 0.07, UNDER_DRESS = 0.09, SHORTS_HEM = 0.70;
// Le corps se voit au-dessus d'un bustier, et continue un peu sous son bord.
const UNDER_TOP = 0.02, NO_TOP = 9;
// Sous une veste, l'épaule nue ne se voit plus : l'encolure s'arrête bien avant. Sans cela, elle percerait à la couture de la manche.
const INSIDE = 0.03; // une manche raccourcie s'arrête souvent au coude, qui se plie : la peau ne reparaît qu'à cette distance du bord
const UNDER_JACKET = 0.13, NO_SIDE = 9;
// Le corps descend un peu dans la ceinture du bas (haut du bas : level(.99)).
const WAISTBAND = 1.02;
// Sous une jupe raccourcie, la jambe reste entière un peu plus haut que l'ourlet, sans jamais atteindre les hanches.
const UNDER_SKIRT = 0.13, HIGHEST = 0.86;
// Bas d'une encolure ouverte, si le modèle n'en dit rien : au-dessus, la poitrine se voit entre les deux bords.
const OPEN = 1.352;

/** Ce qu'une manche retouchée couvre du bras, et où elle finit. */
const armOf = ({ sleeve = 0, cuff = 0 }, { manche = 0 }) => (sleeve ? { sleeve: (manche < 0 ? Math.max(sleeve, cuff - INSIDE) : sleeve) + manche, cuff: cuff + manche } : { sleeve: 0, cuff: 0 });

/**
 * @param {{ type: string, port?: string, bottom?: string }} design
 * @returns {{ hem: number[], crop: boolean, sleeve: number, cuff: number, shut: boolean, scoop: number, open: number, skirt: boolean, legs: number, waist: number, top: number, wide: number, socks: boolean }}
 *   `hem` : ourlet du haut et son arrondi, `crop` : il s'arrête au-dessus du bas et laisse voir la taille ; `sleeve` : longueur de bras couverte, `cuff` : bord de la manche ;
 *   `shut` : haut fermé jusqu'au cou, sans col ouvert sur la poitrine, `scoop` : ce dont son encolure a été descendue ; `open` : sinon, bas de l'ouverture ;
 *   `skirt` : le bas laisse voir la jambe par son ouverture ;
 *   `legs` : hauteur sous laquelle la jambe se voit (0 : elle est entièrement cachée) ;
 *   `waist` : hauteur jusqu'où le bas cache le corps, même sans le haut (0 : pas de bas) ;
 *   `top` : hauteur au-dessus de laquelle le corps se voit toujours (hors d'atteinte si la tenue couvre les épaules) ;
 *   `wide` : au-dessus de `top`, écart du milieu au-delà duquel une veste le cache quand même (hors d'atteinte sans veste).
 */
export function coverOf(design) {
  const hem = hemOf(design), bottom = bottomsOf(design), { collar = false, open = OPEN, top: edge, ...own } = MODELS[design.type], top = edge ? edge - UNDER_TOP : NO_TOP;
  // La manche de la veste cache tout le bras, même au-dessus d'une manche courte ou d'un bustier ; raccourcie, elle laisse voir celle du haut, qui le cache à son tour.
  const veste = vesteOf(design), arms = [armOf(own, retouchOf(design, 'haut')), ...(veste ? [armOf(VESTES[veste], retouchOf(design, 'veste'))] : [])], { sleeve, cuff } = arms.reduce((a, b) => (b.sleeve > a.sleeve ? b : a));
  const crop = Boolean(bottom) && design.port !== 'rentre' && retouchOf(design, 'haut').long < 0 && hem[0] > WAIST_TOP, waist = crop ? WAIST_TOP - 0.006 : WAISTBAND, { long = 0 } = retouchOf(design, 'bas');
  const worn = { hem, crop, sleeve, cuff, shut: !collar, scoop: retouchOf(design, 'haut').col ?? 0, open, top, wide: veste ? UNDER_JACKET : NO_SIDE, skirt: bottom !== 'trousers' };
  if (bottom === 'trousers') return { ...worn, legs: 0, waist, socks: false };
  if (bottom === 'shorts') return { ...worn, legs: SHORTS_HEM + UNDER_SHORTS, waist, socks: true };
  if (isDraped(bottom)) return { ...worn, legs: Math.max(SOUPLES[bottom].bare, Math.min(HIGHEST, SOUPLES[bottom].hem - long + UNDER_SKIRT) * (long < 0)), waist, socks: false };
  return { ...worn, legs: hem[0] + UNDER_DRESS, waist: 0, socks: false };
}

const BELT_FOOT = WAIST - 0.03; // bas de la ceinture
/** La veste descend-elle sur la ceinture ? Alors on n'en garde que la boucle. @param {object} design */
export const beltHidden = (design) => {
  const veste = vesteOf(design);
  return Boolean(veste) && level(VESTES[veste].hem) - (retouchOf(design, 'veste').long ?? 0) < BELT_FOOT;
};

// Au-dessus de cette hauteur, le buste peut se voir dans une encolure.
const NECKLINE = 1.38;

/**
 * Dit si un point du corps au repos se voit sous la tenue, pour les fichiers où le corps caché est retiré.
 * @param {ReturnType<typeof coverOf>} cover
 * @returns {(p: number[]) => boolean}
 */
export const bareUnder = (cover) => (p) => {
  const reach = armReach(p);
  // Sans manches, tout le bras se voit, jusqu'en haut de l'épaule où `reach` vaut zéro.
  if (reach >= 0) return !cover.sleeve || reach > cover.sleeve;
  if (cover.crop && p[1] > cover.waist - 0.02 && p[1] < cover.hem[0] + UNDER_CROP) return true;
  return (p[1] > Math.min(NECKLINE - cover.scoop, cover.top) && !(p[1] > cover.top && Math.abs(p[0]) > cover.wide)) || p[1] < cover.legs;
};
