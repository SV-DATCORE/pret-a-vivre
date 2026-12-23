// Fiche d'atelier d'une tenue cousue d'après un dessin : ce que le studio doit savoir d'elle pour l'habiller, la colorer et la griffer.
import { armReach } from '../body/surface.js';
import { onPattern } from '../body/proportions.js';
import { THREADS } from '../config.js';
import { distance, hexToRgb } from '../core/color.js';
import { REGION } from '../garment/atlas.js';
import { ZONES } from '../garment/design.js';
import { hemName } from './fiche.js';
import { PATRONS } from './patron.js';

const UNDER_CUFF = 0.05, LOW_NECK = 1.42; // bras caché jusqu'à cinq centimètres du poignet ; encolure sous laquelle la poitrine se voit
const CLEAR = 0.03; // au-dessus de la taille, un bord est celui d'une emmanchure ou d'une encolure
const SHORT = 0.24, THREE_QUARTERS = 0.45; // longueurs de manche, en mètres
const NECKS = { rond: 'encolure ronde', v: 'encolure en V', carre: 'encolure carrée', bateau: 'encolure bateau' }, EDGES = { droit: 'bustier droit', coeur: 'bustier cœur' };

/** Le fil de l'atelier le plus proche d'une couleur. @param {string} hex @returns {string} */
export const threadFor = (hex) => THREADS.reduce((best, t) => (distance(hexToRgb(t.hex), hexToRgb(hex)) < distance(hexToRgb(best.hex), hexToRgb(hex)) ? t : best)).id;

/** « Robe midi, encolure ronde, manches courtes. » */
export function detailOf({ piece, ourlet, bustier, encolure, manches }) {
  const sleeve = manches ? `manches ${manches.longueur < SHORT ? 'courtes' : manches.longueur < THREE_QUARTERS ? 'trois-quarts' : 'longues'}` : bustier ? null : 'sans manches';
  return [piece === 'robe' ? `Robe ${hemName(ourlet).toLowerCase()}` : 'Haut', (bustier ? EDGES : NECKS)[encolure.forme], sleeve].filter(Boolean).join(', ');
}

/** Point de la feuille le plus proche d'un endroit du corps, sur une pièce donnée. */
function sheetPoint({ position, simIndex, uv }, layout, region, [x, y]) {
  let best = null, far = Infinity;
  for (let i = 0; i < simIndex.length; i++) {
    const s = 3 * simIndex[i], away = Math.hypot(position[s] - x, position[s + 1] - y);
    if (away >= far || layout.find([uv[2 * i], uv[2 * i + 1]])?.id !== region) continue;
    far = away; best = [uv[2 * i], uv[2 * i + 1]];
  }
  return best;
}

/** Emplacements proposés pour la griffe, là où cette coupe a du tissu. */
function zonesOf(geo, layout, { encolure, manches, epaule, taille }) {
  const chest = Math.min(1.31, encolure.creux - 0.035), middle = Math.min(1.24, encolure.creux - 0.12), arm = manches && Math.min(0.1, manches.longueur * 0.5);
  const spots = {
    coeur: { region: REGION.front, at: [0.08, chest], width: 0.07 }, torse: { region: REGION.front, at: [0, Math.max(taille + 0.05, middle)], width: 0.15 }, dos: { region: REGION.back, at: [0, 1.29], width: 0.16 },
    ...(manches && Object.fromEntries([['manche', REGION.sleeveL, 1], ['manche2', REGION.sleeveR, -1]].map(([id, region, side]) => [id, { region, at: [side * (epaule + arm * 0.7), 1.46 - arm * 0.7], width: 0.06 }]))),
  };
  return Object.fromEntries(Object.entries(spots).flatMap(([id, { region, at, width }]) => {
    const point = sheetPoint(geo, layout, region, at), center = layout.pieces.find((p) => p.id === region)?.center;
    return point ? [[id, { label: ZONES[id].label, shot: ZONES[id].shot, at: at[0] ? point : [center, point[1]], width }]] : [];
  }));
}

/** Longueur de bras couverte par la manche la plus courte, mesurée comme le corps la lit. */
function armCovered({ position, simIndex, uv }, layout) {
  const far = { [REGION.sleeveL]: 0, [REGION.sleeveR]: 0 };
  simIndex.forEach((s, i) => { const region = layout.find([uv[2 * i], uv[2 * i + 1]])?.id; if (region in far) far[region] = Math.max(far[region], armReach([position[3 * s], position[3 * s + 1]])); });
  return Math.min(...Object.values(far));
}
/** Points du bord du tissu : ceux d'une arête portée par un seul triangle. */
function rimOf(tris) {
  const edges = new Map();
  for (let t = 0; t < tris.length; t += 3) for (let k = 0; k < 3; k++) { const [a, b] = [tris[t + k], tris[t + ((k + 1) % 3)]], key = a < b ? `${a}_${b}` : `${b}_${a}`; edges.set(key, edges.has(key) ? null : [a, b]); }
  return [...new Set([...edges.values()].filter(Boolean).flat())];
}
/** Hauteur où le tissu s'ouvre : point le plus bas du bord supérieur, tout autour du buste. Au-dessus, le mannequin doit se voir. */
function openFrom({ position, simTris }, { bustier, encolure, manches, epaule, taille }) {
  if (manches) return encolure.creux < LOW_NECK || epaule < 0.15 ? encolure.creux : null;
  const rim = rimOf(simTris).map((i) => position[3 * i + 1]).filter((y) => y > taille + CLEAR);
  return Math.min(...rim, bustier ? Infinity : encolure.creux) - 0.005;
}

/**
 * @param {{ geo: object, toile: string, fiche: object, teintes: string[], bas?: { hex: string }|null, dosLu?: boolean }} made ce que rend l'établi ; `dosLu` : le dos vient de son propre dessin
 * @param {{ feuille: HTMLCanvasElement, vignette?: string, planche?: HTMLCanvasElement|null }} images tissu teint, rappel du dessin, et dessin redressé pour le comparateur
 * @returns {object} modèle à inscrire dans le registre (garment/models.js)
 */
export function modelOf({ geo, toile, fiche, teintes, bas = null, dosLu = false }, { feuille, vignette = '', planche = null }) {
  const { layout } = PATRONS[toile], top = openFrom(geo, fiche), cuff = fiche.manches ? armCovered(geo, layout) - 0.01 : 0;
  return {
    label: fiche.piece === 'robe' ? 'Votre robe' : 'Votre haut', detail: `${detailOf(fiche)}, d’après votre dessin`, hem: onPattern([0, fiche.ourlet, 0])[1], layout, feuille, vignette, planche, dosLu,
    ...(cuff > 0 && { cuff, sleeve: Math.max(0.01, cuff - UNDER_CUFF) }), ...(top !== null && { top }), ...(fiche.piece === 'robe' && { bottoms: null }),
    teintes: teintes.map((hex) => ({ hex, fil: threadFor(hex) })), ...(bas && { bas: { hex: bas.hex, fil: threadFor(bas.hex) } }), zones: zonesOf(geo, layout, fiche),
  };
}

/** Ce que la tenue change dans la création en cours : sa pièce, ses fils, et le bas dessiné avec elle. */
export function designOf(type, { teintes }, bas) {
  const [corps, second = corps] = teintes.map((t) => t.fil);
  return { type, corps, second, manches: corps, motif: 'uni', galon: 'simple', coupe: 'droite', port: 'libre', tissu: 'uni', ...(bas && { bas: threadFor(bas.hex), bottom: bas.court ? 'shorts' : 'trousers' }) };
}
