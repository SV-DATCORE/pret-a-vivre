// Tenues nées d'un dessin : le studio les range à côté des modèles de la maison et n'en garde que les dernières. Les autres attendent dans la mémoire de l'appareil, d'où elles reviennent quand on les porte.
import { designOf } from '../dessin/registre.js';
import { enroll, forward, MODELS } from '../garment/models.js';
import { cutFrom, isDrawn, modelFrom, newDrawn } from '../vestiaire/patron.js';

const KEPT = 3;
const NOWHERE = { hold() {}, holds: () => false, forget() {}, open: async () => { throw new Error('Cette tenue dessinée n’est plus là.'); } };

/**
 * @param {{ geo: { garments: Record<string, object> }, garments: Record<string, object>, open: (type: string) => void, cuts?: object }} studio
 *   `open` : prépare un vêtement à son premier essayage ; `cuts` : la mémoire des tenues dessinées (vestiaire/coupes.js)
 */
export function createImported({ geo, garments, open, cuts = NOWHERE }) {
  let kept = [], worn = () => null;
  const pieces = new Map(), asked = new Map(), made = (type) => { const own = Object.getOwnPropertyDescriptor(garments, type); return own && 'value' in own ? own.value : null; };
  // Seule la dernière reste sur la carte graphique ; les autres sont refaites si « Annuler » les rappelle.
  const fold = (type, spared) => { const garment = made(type); if (garment && garment !== spared) { garment.dispose(); open(type); } };
  function retire(type, to) {
    cuts.forget(type); pieces.delete(type); forward(type, to);
    Object.defineProperty(geo.garments, type, { configurable: true, enumerable: false, get: () => geo.garments[to] });
    Object.defineProperty(garments, type, { configurable: true, enumerable: false, get: () => garments[to] });
  }
  /** Rend sa place : il n'en reste que la fiche. */
  function shelve(type) {
    made(type)?.dispose(); delete garments[type]; delete geo.garments[type]; pieces.delete(type);
    enroll(type, modelFrom(cutFrom(MODELS[type])));
  }
  /** Au-delà de trois, les plus anciennes s'en vont, sauf celle du mannequin. */
  function trim() {
    while (kept.length > KEPT) {
      const type = kept.slice(0, -1).find((old) => !made(old) || made(old) !== worn()), next = kept[kept.indexOf(type) + 1];
      if (cuts.holds(type)) shelve(type); else retire(type, next);
      kept = kept.filter((k) => k !== type);
    }
  }
  function store(type, model, { geo: own, ...piece }) { enroll(type, model); geo.garments[type] = own; open(type); pieces.set(type, piece); }
  const missing = (type) => isDrawn(type) && Object.hasOwn(MODELS, type) && !Object.hasOwn(geo.garments, type);
  async function fetch(type) {
    const { images, ...piece } = await cuts.open(type);
    store(type, { ...modelFrom(cutFrom(MODELS[type])), ...images }, piece); kept = [...kept, type]; trim();
  }
  return {
    /**
     * Range une tenue cousue. Les précédentes restent là jusqu'à `keep`.
     * @param {{ type?: string, geo: object, model: object, bas: object|null, coupe: object, recette: object, suite?: string|null }} piece
     *   `coupe` : de quoi la tailler sur la table lumineuse ; `recette` : le dessin et ses réglages ; `suite` : la tenue qu'elle retouche
     * @returns {object} changements à faire dans la création
     */
    add({ type = newDrawn(), model, bas, ...piece }) {
      store(type, model, piece); cuts.hold(type, { ...piece, model });
      return designOf(type, model, bas);
    },
    /** Juste avant de porter cette tenue : les précédentes sont repliées. @param {string} type @param {object|null} [spared] vêtement à laisser en place, s'il doit rester sur le mannequin encore un moment */
    keep(type, spared = null) { kept.forEach((old) => fold(old, spared)); kept = [...kept, type]; trim(); },
    /** Dit quel vêtement est sur le mannequin : celui-là ne se range pas. @param {() => object|null} now */
    guard(now) { worn = now; },
    /** Cette tenue dessinée attend-elle dans la mémoire ? */
    missing,
    /** Va la chercher. */
    bring(type) {
      if (!missing(type)) return Promise.resolve();
      if (!asked.has(type)) asked.set(type, fetch(type).finally(() => asked.delete(type)));
      return asked.get(type);
    },
    /** Sa coupe et sa recette, si l'atelier l'a sous la main. @returns {{ coupe: object, recette: object }|null} */
    kept: (type) => pieces.get(type) ?? null,
  };
}
