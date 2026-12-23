// Les vestes et manteaux du vestiaire, portés par-dessus un haut. Chacun a son fichier (src/assets/vestiaire), chargé quand on le choisit.
import { HITS } from '../body/skeleton.js';
import { createLayout, REGION } from './atlas.js';

const FAR = 9, SIDE = 2; // côté de la feuille de patron, en mètres
const LOW = .44, SLEEVES = 1.10, SPLIT = 1.085, CX = [.5, 1.5]; // bas du devant et du dos, haut des manches, séparation, et milieu des pièces sur la feuille
const TRUNK = HITS.buste | HITS.cuisses;

/** Feuille de patron d'une veste : devant et dos en bas, manches au-dessus. On n'y pose pas de logo. @param {string} kind */
const sheetOf = (kind) => createLayout({ name: `veste-${kind}`, size: SIDE, trunk: .28, pieces: [
  { id: REGION.front, name: 'Devant', hits: TRUNK, box: [-FAR, -FAR, .5, SPLIT / SIDE] },
  { id: REGION.back, name: 'Dos', hits: TRUNK, box: [.5, -FAR, FAR, SPLIT / SIDE] },
  { id: REGION.sleeveL, name: 'Manche gauche', hits: HITS.brasG, box: [-FAR, SPLIT / SIDE, .5, FAR] },
  { id: REGION.sleeveR, name: 'Manche droite', hits: HITS.brasD, box: [.5, SPLIT / SIDE, FAR, FAR] },
] });

/** Hauteur, en part de la feuille, au-dessus de laquelle les manches sont rangées, poignet en haut. */
export const UPSIDE_DOWN = SPLIT / SIDE;
/** Point d'une pièce sur la feuille. @param {number} piece rang de `REGION`, de 0 à 3 @param {number} u écart au milieu @param {number} h hauteur du patron, ou longueur le long du bras */
export const vesteUV = (piece, u, h) => {
  const x = CX[piece % 2] + (piece === REGION.back || piece === REGION.sleeveR ? -u : u);
  return [x / SIDE, (piece < REGION.sleeveL ? h - LOW : SLEEVES + h + .05) / SIDE];
};

/**
 * `upper` : part de la hauteur, en haut, qu'un nouvel ourlet laisse en place, revers et bouton compris ;
 * `sleeve`, `cuff` : longueur de bras couverte et bord de la manche ; `closed` : hauteurs où les deux devants se croisent, dans le repère du patron ;
 * `sway` : liberté de l'ourlet, en mètres ; `long` : descend sur les cuisses et s'écarte à chaque pas ; `shins` : tient compte de toute la jambe ; `follow` : part des jambes dans le mouvement ; `pockets` : hauteur, écart et largeur des poches.
 */
export const VESTES = {
  blazer: { label: 'Blazer', detail: 'Col tailleur, un bouton, coins arrondis', hem: .80, upper: .66, sleeve: .52, cuff: .545, closed: [1.045, 1.165], sway: .030, pockets: { at: .955, off: .135, width: .125 }, chest: true },
  manteau: { label: 'Manteau', detail: 'Col châle, au-dessus du genou', hem: .48, upper: .57, sleeve: .53, cuff: .555, closed: [.930, 1.100], sway: .085, long: true, around: true, shins: true, follow: .12, pockets: { at: .900, off: .165, width: .145 } },
};
export const isVeste = (kind) => typeof kind === 'string' && Object.hasOwn(VESTES, kind);
/** Nom d'une veste parmi les pièces simulées. */
export const vesteType = (kind) => `veste-${kind}`;
export const isVesteType = (type) => typeof type === 'string' && type.startsWith('veste-');
/** Fiches des vestes en tant que pièces simulées, par nom. */
export const VESTE_TYPES = Object.fromEntries(Object.entries(VESTES).map(([kind, sheet]) => [vesteType(kind), Object.freeze({ ...sheet, bottoms: null, layer: true, lapel: true, layout: sheetOf(kind) })]));
