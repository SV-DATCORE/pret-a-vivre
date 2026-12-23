// La fiche de coupe : ce que le dessin demande, en mètres, sur le corps du mannequin. Les croquis de mode mentent sur les proportions :
// les longueurs se lisent donc entre deux repères du corps, jamais en pixels.
import { clamp, lerp, smoothstep } from '../core/sdf.js';
import { runAt } from './contour.js';
import { BODY } from './reperes.js';

export const STEP = 0.01; // pas du profil, en mètres
export const FLOOR = 0.02, NECKLINES = { rond: 'Ronde', v: 'En V', carre: 'Carrée', bateau: 'Bateau' }, EDGES = { droit: 'Droit', coeur: 'Cœur' };
const CAP = 0.034; // hauteur de la tête de manche au-dessus de l'articulation de l'épaule : même valeur dans tools/couture/fiches.py
const LEAST = { hem: 0.12, sleeve: 0.05, strap: 0.018 }, SMOOTH = 2; // plus courte jupe sous la taille, plus courte manche, plus fine bretelle ; lissage du profil, en pas
/** Longueurs qui ont un nom, et leur hauteur d'ourlet. */
export const HEMS = [{ id: 'mini', label: 'Mini', y: 0.72 }, { id: 'genou', label: 'Genou', y: 0.52 }, { id: 'midi', label: 'Midi', y: 0.36 }, { id: 'cheville', label: 'Cheville', y: 0.12 }];

const HIDDEN = [0.07, 0.16]; // écart entre les deux moitiés d'une jupe, en part de sa largeur, à partir duquel l'une passe pour cachée
const mid = (a, b) => (a + b) / 2, far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Fonction qui passe par des points `[x, y]` et continue tout droit au-delà. */
export const through = (knots) => (x) => {
  const i = clamp(knots.findIndex(([k]) => k > x) < 0 ? knots.length - 1 : knots.findIndex(([k]) => k > x), 1, knots.length - 1), [a, b] = [knots[i - 1], knots[i]];
  return a[1] + ((x - a[0]) * (b[1] - a[1])) / (b[0] - a[0] || 1);
};
const blurred = (list, reach) => list.map((_, i) => { let sum = 0, n = 0; for (let k = -reach * 2; k <= reach * 2; k++) if (list[i + k] !== undefined) { const g = Math.exp(-0.5 * (k / reach) ** 2); sum += list[i + k] * g; n += g; } return sum / n; });

/** Forme de l'encolure, d'après la ligne du haut de la tenue entre les deux épaules. */
function necklineOf({ mask, w, pins, bustier, k }) {
  const { encolureG: [xa], encolureD: [xb], creux: [, yc] } = pins, depth = [];
  for (let x = Math.ceil(xa); x <= xb; x++) { let y = Math.floor(Math.min(pins.encolureG[1], pins.encolureD[1])) - 2; while (y < yc + 40 && !mask[Math.max(0, y) * w + x]) y++; depth.push(y); }
  if (depth.length < 6) return { forme: bustier ? 'droit' : 'rond', lu: false };
  const high = Math.min(...depth), low = Math.max(...depth), span = low - high, middle = depth[Math.round(depth.length / 2)];
  if (bustier) return { forme: (middle - high) * k > 0.012 ? 'coeur' : 'droit', lu: true };
  // Le creux du dos, dessiné derrière, ne dit rien du devant.
  if (span * k < 0.02 || Math.abs(low - yc) > Math.max(4, span * 0.3)) return { forme: 'rond', lu: false };
  const full = depth.reduce((s, y) => s + (y - high) / span, 0) / depth.length;
  return { forme: span * k < 0.045 ? 'bateau' : full < 0.63 ? 'v' : full > 0.88 ? 'carre' : 'rond', lu: true };
}

export const STATIONS = 12; // mesures prises le long d'une manche dessinée
const BROAD = 0.42; // une manche plus large que cette part de sa longueur a débordé sur le buste
/**
 * Une manche du dessin : son milieu et sa demi-largeur, de l'épaule au poignet, en pixels de part et d'autre de la ligne épaule-poignet. Positif : vers l'extérieur du bras.
 * @param {{ encre?: Uint8Array }} drawing `encre` : les traits, qui séparent une manche du buste quand le bras le touche
 * @param {number[]} pit aisselle : la manche ne va pas plus loin vers le buste
 */
function sleeveOn({ mask, encre, w, h }, tip, cuff, pit, side) {
  const long = far(tip, cuff) || 1, out = [(side * (cuff[1] - tip[1])) / long, (-side * (cuff[0] - tip[0])) / long];
  const deep = Math.max(long * 0.12, -((pit[0] - tip[0]) * out[0] + (pit[1] - tip[1]) * out[1])) * 1.05;
  const spans = Array.from({ length: STATIONS }, (_, k) => {
    const at = [0, 1].map((c) => lerp(tip[c], cuff[c], Math.min(0.96, k / (STATIONS - 1)))), cell = (d) => { const [x, y] = [0, 1].map((c) => Math.round(at[c] + out[c] * d)); return x >= 0 && y >= 0 && x < w && y < h ? y * w + x : -1; };
    const on = (d) => mask[cell(d)] === 1, seam = (d) => encre?.[cell(d)] === 1 && d < -long * 0.05;
    // La ligne peut passer un peu hors d'un bras plié : on cherche la manche tout près.
    let start = 0;
    while (!on(start) && Math.abs(start) < long * 0.2) start = start <= 0 ? 1 - start : -start;
    if (!on(start)) return null;
    let a = start, b = start;
    while (on(a - 1) && a > -deep && !seam(a)) a--;
    while (on(b + 1) && b < long) b++;
    // Bras contre le corps : le bord extérieur est sûr, l'autre se perd dans le buste.
    return [Math.max(a, b - Math.max(long * BROAD, deep)), b, a > -deep];
  });
  // Près de l'épaule, la mesure traverse le buste : la manche y garde la largeur du milieu du bras.
  const free = spans.slice(Math.floor(STATIONS / 3)).filter(Boolean), usual = free.length ? free.reduce((s, [a, b]) => s + b - a, 0) / free.length : long * 0.2, first = spans.findIndex((s) => s && s[1] - s[0] < usual * 1.5);
  const known = spans.map((s, k) => (s && k >= first && s[1] - s[0] < usual * 2 ? s : spans.slice(k).find((q) => q && q[1] - q[0] < usual * 1.5) ?? [-usual / 2, usual / 2]));
  return { tip, cuff, side, libre: spans.filter((s) => s?.[2]).length / STATIONS, middle: known.map(([a, b]) => (a + b) / 2), half: known.map(([a, b]) => Math.max(1, (b - a) / 2)) };
}

const CLEAR = 0.45, CLOSE = 0.6; // part de la manche dégagée du buste qui la rend sûre ; une manche dégagée à moins de cette part de l'autre est collée
/** Les deux manches. Si l'une est collée au corps et l'autre dégagée, celle-ci sert de modèle aux deux : `colle` dit quel côté (-1, 1 ou 0). */
function sleevesOf(drawing, pins, symetrie) {
  const gauche = sleeveOn(drawing, pins.epauleG, pins.poignetG, pins.aisselleG, -1), droite = sleeveOn(drawing, pins.epauleD, pins.poignetD, pins.aisselleD, 1);
  const best = gauche.libre > droite.libre ? gauche : droite, other = best === gauche ? droite : gauche;
  return symetrie && best.libre >= CLEAR && other.libre < best.libre * CLOSE ? { gauche: best, droite: best, colle: other.side } : { gauche, droite, colle: 0 };
}

/**
 * @param {{ mask: Uint8Array, encre?: Uint8Array, w: number, h: number, bustier: boolean, manches: boolean, pins: Record<string, number[]> }} read la tenue seule et ses repères
 * @param {{ sol?: number|null, symetrie?: boolean, ampleur?: number, ourlet?: number, encolure?: string }} [wish] `sol` : ligne des pieds de la figurine, en pixels ;
 *   `piece` : 'haut' ou 'robe' si on le sait ; les autres remplacent ce qui est lu
 * @returns {object} fiche de coupe ; largeurs et hauteurs en mètres, x négatif à gauche de l'image
 */
export function tailler({ mask, encre, w, h, bustier, manches, pins }, { sol = null, symetrie = true, ampleur = 1, ourlet = null, encolure = null, piece = null } = {}) {
  const top = bustier ? mid(pins.aisselleG[1], pins.aisselleD[1]) : mid(pins.epauleG[1], pins.epauleD[1]), waist = Math.max(top + 4, mid(pins.tailleG[1], pins.tailleD[1])), low = Math.max(waist + 4, pins.basG[1], pins.basD[1]);
  const high = bustier ? BODY.armpit : BODY.shoulder, chested = bustier || !manches, across = (chested ? pins.aisselleD[0] - pins.aisselleG[0] : pins.epauleD[0] - pins.epauleG[0]) / 2;
  // L'échelle vient de la carrure, ou de la poitrine quand rien ne couvre le bout des épaules, tempérée par la hauteur du buste quand les deux se contredisent peu.
  const wide = (chested ? BODY.bust : BODY.tip) / Math.max(across, 2), deep = (high - BODY.waist) / (waist - top), k = deep / wide > 0.75 && deep / wide < 1.33 ? Math.sqrt(wide * deep) : wide;
  const standing = sol !== null && sol > low + (low - waist) * 0.04, read = standing ? BODY.waist * ((sol - low) / (sol - waist)) : BODY.waist - (low - waist) * k;
  const hem = clamp(ourlet ?? read, FLOOR, BODY.waist - LEAST.hem), height = through([[top, high], [waist, BODY.waist], [low, hem]]), row = through([[hem, low], [BODY.waist, waist], [high, top]]);

  const axis = mid(pins.encolureG[0], pins.encolureD[0]), count = Math.max(2, Math.round((BODY.armpit - hem) / STEP)), rows = Array.from({ length: count + 1 }, (_, i) => hem + ((BODY.armpit - hem) * i) / count);
  let last = axis;
  const spans = [...rows].reverse().map((y) => { const run = runAt(mask, w, clamp(row(y), 0, h - 1), last, Math.round(w / 40)); if (run) last = mid(...run) * 0.3 + last * 0.7; return run; }).reverse();
  const known = spans.map((run, i) => run ?? spans.slice(i).find(Boolean) ?? spans.slice(0, i).reverse().find(Boolean) ?? [axis - across, axis + across]);
  const { colle, ...bras } = (manches && sleevesOf({ mask, encre, w, h }, pins, symetrie)) || { colle: 0 };
  // Une main ou un sac cache parfois un côté de la jupe : si les deux moitiés ne s'accordent pas, la plus large parle pour les deux.
  const middle = through([[hem, mid(pins.basG[0], pins.basD[0])], [BODY.waist, mid(pins.tailleG[0], pins.tailleD[0])]]), whole = known.map(([a, b], i) => {
    const m = middle(Math.min(rows[i], BODY.waist)), [l, r] = [m - a, b - m];
    // À côté d'une manche collée au corps, c'est l'autre bord qui dit la largeur.
    if (colle && row(rows[i]) < pins[colle < 0 ? 'poignetG' : 'poignetD'][1]) { const free = colle < 0 ? r : l; return [m - free, m + free]; }
    const hidden = symetrie && rows[i] < BODY.waist ? smoothstep(...HIDDEN, Math.abs(l - r) / Math.max(1, l + r)) : 0, reach = Math.max(l, r);
    return [lerp(a, m - reach, hidden), lerp(b, m + reach, hidden)];
  });
  const center = symetrie ? blurred(whole.map((run) => mid(...run)), SMOOTH * 3) : known.map(() => axis), half = (side) => blurred(whole.map(([a, b], i) => Math.max(1, symetrie ? (b - a + 1) / 2 : side < 0 ? center[i] - a : b - center[i])), SMOOTH);
  // Une manche collée au corps élargirait la mesure : entre l'aisselle et la taille, le buste s'arrête aux repères.
  const pit = clamp(height(mid(pins.aisselleG[1], pins.aisselleD[1])), BODY.waist + 0.03, BODY.armpit), chest = through([[BODY.waist, (pins.tailleD[0] - pins.tailleG[0]) / 2], [pit, (pins.aisselleD[0] - pins.aisselleG[0]) / 2]]);
  const held = (list) => (manches ? blurred(list.map((v, i) => (rows[i] > BODY.waist ? Math.min(v, Math.max(chest(Math.min(rows[i], pit)), 1) * 1.02) : v)), SMOOTH * 2) : list);
  const [left, right] = [held(half(-1)), held(half(1))];

  const line = necklineOf({ mask, w, pins, bustier, k }), forme = encolure && encolure in (bustier ? EDGES : NECKLINES) ? encolure : line.forme;
  const tip = clamp(((pins.epauleD[0] - pins.epauleG[0]) / 2) * k, 0.09, 0.2), neck = clamp(((pins.encolureD[0] - pins.encolureG[0]) / 2) * k, 0.062, tip - LEAST.strap);
  const long = manches ? mid(far(bras.gauche.tip, bras.gauche.cuff), far(bras.droite.tip, bras.droite.cuff)) * k : 0, reach = clamp(long, LEAST.sleeve, BODY.reach + CAP);
  const breadth = (t) => { const at = Math.round(t * (STATIONS - 1)); return mid(bras.gauche.half[at], bras.droite.half[at]) * k; };
  return {
    piece: piece ?? (pins.basG[1] - waist > (waist - top) * 0.4 && hem < 0.86 ? 'robe' : 'haut'), bustier, ampleur,
    ourlet: hem, taille: BODY.waist, epaule: tip,
    encolure: { forme, largeur: neck, creux: clamp(height(pins.creux[1]), BODY.waist + 0.03, bustier ? 1.4 : BODY.shoulder) },
    manches: manches ? { longueur: reach - CAP, milieu: breadth(0.55), poignet: breadth(0.93) } : null,
    profil: { bas: hem, haut: BODY.armpit, gauche: left.map((v) => v * k * ampleur), droite: right.map((v) => v * k * ampleur) },
    // Pour retrouver un point du corps sur le dessin.
    dessin: { k, bras: manches ? bras : null, axe: axis, centre: center, gauche: left, droite: right, lignes: [[hem, low], [BODY.waist, waist], [high, top]] },
    sources: {
      longueur: ourlet !== null ? 'corrigé' : standing ? 'lu d’après les pieds' : 'lu d’après le buste', encolure: encolure ? 'corrigé' : line.lu ? 'lu' : 'supposé',
      largeur: ampleur === 1 ? 'lu' : 'corrigé', manches: 'lu', dos: 'supposé',
    },
  };
}

/** Lit une valeur du profil à une hauteur. */
export const readAt = (list, { bas, haut }, y) => { const at = clamp((y - bas) / (haut - bas), 0, 1) * (list.length - 1), i = Math.min(list.length - 2, Math.floor(at)); return lerp(list[i], list[i + 1], at - i); };

/**
 * Endroit du dessin qui correspond à un point du corps vu de face, en pixels. Au-dessus des aisselles, les largeurs ne sont plus celles du
 * profil mais celles du corps. `half(side, y)` : demi-largeur du vêtement cousu.
 */
export function onDrawing({ dessin, profil }, half) {
  const row = through(dessin.lignes), middle = (y) => readAt(dessin.centre, profil, y);
  return (x, y) => {
    const side = x < 0 ? 'gauche' : 'droite', drawn = readAt(dessin[side], profil, y), sewn = Math.max(half(side, Math.min(y, profil.haut)), 1e-3), free = smoothstep(profil.haut - 0.02, profil.haut + 0.05, y);
    return [middle(y) + x * lerp(drawn / sewn, 1 / dessin.k, free), row(y)];
  };
}
/** Nom de la longueur la plus proche. */
export const hemName = (y) => HEMS.reduce((best, m) => (Math.abs(m.y - y) < Math.abs(best.y - y) ? m : best)).label;
