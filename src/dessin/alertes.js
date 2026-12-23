// Ce que l'atelier ne sait pas encore couper : on le dit avant de coudre, pas après.
import { distance, hexToRgb } from '../core/color.js';
import { flooded, frameOf } from './grille.js';

const TWIN = 0.8, POSED = 0.6, LACE = 0.05, LEAN = 0.16, KIN = 60; // ressemblance des deux moitiés, moindre pour quelqu'un qui pose ; part ajourée ; pente des épaules ; écart entre deux teintes parentes

export const ALERTES = {
  asymetrique: 'Cette tenue n’est pas la même à gauche et à droite. Décochez « Symétrique » pour garder la différence ; un drapé qui part d’une seule épaule sera simplifié.',
  ajouree: 'Des jours traversent le tissu. Ils seront remplis : la dentelle se dessine, elle ne se découpe pas encore.',
  combinaison: 'Une combinaison devient un haut et un pantalon assortis.',
  penchee: 'La tenue est penchée ou prise de biais. Une vue bien de face donnera une coupe plus juste.',
};

/** Ressemblance entre une forme et son reflet. */
function twin(mask, w, h, axis) {
  let both = 0, any = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = mask[y * w + x], m = Math.round(2 * axis - x), b = m >= 0 && m < w ? mask[y * w + m] : 0;
    both += a & b; any += a | b;
  }
  return any ? both / any : 1;
}
/** Part de jours dans la tenue. */
function pierced(mask, w, h) {
  const around = flooded(mask, w, h, frameOf(w, h));
  let holes = 0, cloth = 0;
  for (let i = 0; i < mask.length; i++) { if (mask[i]) cloth++; else if (!around[i]) holes++; }
  return cloth ? holes / cloth : 0;
}

/**
 * @param {{ mask: Uint8Array, w: number, h: number, pins: Record<string, number[]>, legs?: { hex: string }|null, swatches: object[], photo?: boolean }} seen
 * @returns {string[]} clés de `ALERTES`
 */
export function alertesOf({ mask, w, h, pins, legs = null, swatches, photo = false }) {
  const axis = (pins.encolureG[0] + pins.encolureD[0]) / 2, across = Math.abs(pins.epauleD[0] - pins.epauleG[0]) || 1, main = swatches.filter((s) => s.on).sort((a, b) => b.share - a.share)[0];
  const found = {
    combinaison: Boolean(legs && main && distance(hexToRgb(legs.hex), hexToRgb(main.hex)) < KIN), penchee: Math.abs(pins.epauleD[1] - pins.epauleG[1]) / across > LEAN,
    asymetrique: twin(mask, w, h, axis) < (photo ? POSED : TWIN), ajouree: pierced(mask, w, h) > LACE,
  };
  return Object.keys(found).filter((k) => found[k]);
}
