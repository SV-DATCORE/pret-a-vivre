// Le stock de l'atelier : ses fichiers, commandés dès la visite de la maison et rangés à mesure qu'ils arrivent.
import GEOMETRY from '../assets/geometrie.bin?pieces';
import MOTION from '../assets/mouvements.bin?pieces';
import TOOLS from '../assets/accessoires.glb?pieces';
import SKY from '../assets/atelier.exr?pieces';
import { parseGeometry } from '../core/geometry.js';
import { createDelivery } from '../core/livraison.js';
import { joined } from '../core/plis.js';
import { line } from '../core/reprise.js';
import { addWeave } from '../garment/fabric.js';
import { createReserve } from './reserve.js';

const { echantillons: _, ...PIECES } = GEOMETRY, { outils, decor, ...RELIEFS } = TOOLS;
// Morceaux du décor en route derrière le rideau : personne ne peut encore rien choisir, et le navigateur, occupé à monter l'atelier, tarde à demander les suivants.
const HIDDEN = 4;

/**
 * @param {{ onProgress?: (share: number) => void }} [options] `onProgress` : part reçue de ce qui est commandé, de 0 à 1
 * @returns {object} le stock ; il sert encore si le montage de l'atelier échoue et recommence
 */
export function createStock({ onProgress } = {}) {
  const geo = { garments: {}, bottoms: {}, shoes: {} }, delivery = createDelivery({ onProgress }), reserve = createReserve({ files: PIECES, take: delivery.take, geo, weave: addWeave });
  let decorated = false;
  const late = createDelivery({ onProgress: (share) => { decorated = share >= 1; }, bring: line.spare }); // à part : le rideau ne l'attend pas, et toute pièce choisie passe devant
  return {
    geo, reserve,
    /** Commande d'avance tout ce qu'il faut pour ouvrir l'atelier sur cette tenue. @param {object} design */
    order(design) { delivery.order([...(geo.body ? [] : [PIECES.body]), MOTION.mouvements, outils, SKY.atelier, ...reserve.filesFor(design)]); },
    motion: async () => joined(parseGeometry(await delivery.take(MOTION.mouvements))),
    tools: () => delivery.take(outils),
    sky: () => delivery.take(SKY.atelier),
    /** Commande les grands outils du décor, une fois arrivé tout ce qui ouvre l'atelier. */
    orderDecor() { line.widen(HIDDEN); late.order([decor]); },
    /** Le rideau se lève, le visiteur peut choisir : le décor se fait plus petit sur la ligne. */
    curtainUp() { line.widen(); },
    decor: () => late.take(decor),
    /** Le visiteur attend le décor : ce qui reste en route ne cède plus la place. */
    hurryDecor() { line.hurry(decor); },
    /** Le décor est-il déjà arrivé ? */
    get decorated() { return decorated; },
    /** Les gros reliefs des outils, par nom d'image : ils n'arrivent qu'une fois l'atelier ouvert. */
    reliefs: RELIEFS,
  };
}
