// Les bas souples du vestiaire : jupes, pantalons, combinaison. Chacun a son fichier (src/assets/vestiaire), chargé quand on le choisit, et bouge comme un tissu.
import { HITS } from '../body/skeleton.js';
import { createLayout, REGION } from './atlas.js';

export const WAIST_TOP = 1.049; // bord supérieur de la ceinture, le même que celui des pantalons (tools/couture/corps.py)
const FAR = 9;

/**
 * `hem` : hauteur moyenne de l'ourlet, `low` : son point le plus bas s'il est en biais ; `bare` : hauteur au-dessous de laquelle le corps reste entier, pour qu'on le voie par l'ouverture ;
 * `follow` : part des jambes dans le mouvement, forte pour une jupe étroite ; `swing` : liberté de l'ourlet, en mètres ;
 * `wide` : trop ample pour qu'un manteau tombe dessus.
 */
export const JUPES = {
  crayon: { label: 'Crayon', detail: 'Droite, sous le genou, fendue au dos', hem: .47, bare: .60, follow: .35, swing: .035 },
  plissee: { label: 'Plissée', detail: 'Trente-six plis marqués au fer', hem: .47, bare: .84, follow: .22, swing: .16, wide: true },
  godets: { label: 'À godets', detail: 'Ajustée aux hanches, neuf panneaux évasés', hem: .48, bare: .84, follow: .18, swing: .18, wide: true },
  etages: { label: 'À étages', detail: 'Un empiècement, trois volants froncés', hem: .19, bare: .84, follow: .16, swing: .22, wide: true },
  sirene: { label: 'Sirène', detail: 'Moulée jusqu’au genou, évasée au sol', hem: .05, bare: .66, follow: .22, swing: .14 },
  asymetrique: { label: 'Asymétrique', detail: 'Ourlet en biais, mousseline', hem: .45, low: .24, bare: .84, follow: .18, swing: .20, wide: true },
  traine: { label: 'À traîne', detail: 'Longue, posée au sol derrière', hem: .02, bare: .84, follow: .14, swing: .30, floor: true, wide: true },
};
/** Pantalons souples. `legs` : une jambe de tissu par jambe ; `file` : fichier partagé avec un autre bas. */
export const PANTALONS = {
  cigarette: { label: 'Cigarette', detail: 'Étroit, coupé à la cheville', hem: .15, bare: .24, follow: 1, swing: .010, legs: true },
  large: { label: 'Large', detail: 'Taille ajustée, jambe ample qui frôle le sol', hem: .044, bare: 0, follow: 1, swing: .055, legs: true, shoes: 'derby' },
  combinaison: { label: 'Combinaison', detail: 'Le haut et un pantalon large dans le même tissu, ceinture assortie', hem: .044, bare: 0, follow: 1, swing: .055, legs: true, shoes: 'derby', file: 'large' },
};
export const SOUPLES = { ...JUPES, ...PANTALONS };
export const isDraped = (bottom) => typeof bottom === 'string' && Object.hasOwn(SOUPLES, bottom);
/** Fichier d'un bas souple. @param {string} kind */
export const fileOf = (kind) => SOUPLES[kind].file ?? kind;
/** Nom d'un bas sur une fiche. */
export const nameOf = (kind) => (JUPES[kind] ? `Jupe ${JUPES[kind].label.toLowerCase()}` : kind === 'combinaison' ? 'Combinaison' : `Pantalon ${PANTALONS[kind].label.toLowerCase()}`);

/** Feuille de patron d'un bas souple, à la taille que ses pièces demandent. On n'y pose pas de logo. @param {string} kind @param {number} size côté, en mètres */
export const drapedLayout = (kind, size) => createLayout({ name: `bas-${kind}`, size, trunk: FAR, pieces: [
  { id: REGION.skirt, name: nameOf(kind), hits: HITS.buste | HITS.cuisses | HITS.mollets, box: [-FAR, -FAR, FAR, FAR] },
] });
