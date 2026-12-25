// Tenues importées : le studio les range à côté des modèles de la maison et n'en garde que les dernières.
import { designOf } from '../dessin/registre.js';
import { enroll, forward } from '../garment/models.js';

const KEPT = 3;

/**
 * @param {{ geo: { garments: Record<string, object> }, garments: Record<string, object>, open: (type: string) => void }} studio
 *   `open` : prépare un vêtement à son premier essayage
 */
export function createImported({ geo, garments, open }) {
  let made = 0, kept = [];
  // Seule la dernière reste sur la carte graphique ; les autres sont refaites si « Annuler » les rappelle.
  const fold = (type, worn) => { const own = Object.getOwnPropertyDescriptor(garments, type); if (own && 'value' in own && own.value !== worn) { own.value.dispose(); open(type); } };
  function retire(type, to) {
    forward(type, to);
    Object.defineProperty(geo.garments, type, { configurable: true, enumerable: false, get: () => geo.garments[to] });
    Object.defineProperty(garments, type, { configurable: true, enumerable: false, get: () => garments[to] });
  }
  return {
    /**
     * Range une tenue cousue. Les précédentes restent là jusqu'à `keep`.
     * @param {{ geo: object, model: object, bas: object|null }} piece @returns {object} changements à faire dans la création
     */
    add(piece) {
      const type = `dessin-${++made}`;
      enroll(type, piece.model); geo.garments[type] = piece.geo; open(type);
      return designOf(type, piece.model, piece.bas);
    },
    /** Juste avant de porter cette tenue : les précédentes sont repliées. @param {string} type @param {object|null} [worn] vêtement à laisser en place, s'il doit rester sur le mannequin encore un moment */
    keep(type, worn = null) {
      kept.forEach((old) => fold(old, worn));
      kept = [...kept, type];
      while (kept.length > KEPT) { const [oldest, next] = kept; retire(oldest, next); kept = kept.slice(1); }
    },
  };
}
