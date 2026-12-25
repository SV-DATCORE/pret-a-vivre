import { smoothstep } from '../core/sdf.js';
import { ATLAS, DRESS, REGION, SPLIT } from './atlas.js';
import { lowerRib } from './col-veste.js';
import { loopsOf } from './couches.js';
import { etoffesFor, isEtoffe, tintOf } from './etoffes.js';
import { isDrapedType, isImported, isMoulded, isWhole, layoutOf, modelOf, ownRetouch, WAIST } from './models.js';
import { recut } from './recoupe.js';
import { dropsOf, handled } from './tombes.js';
import { isVesteType } from './vestes.js';

export const FITS = { droite: 'Droite', cintree: 'Cintrée', ample: 'Ample' };
export const TRIMS = { simple: 'Classique', filet: 'Passepoil', contraste: 'Contraste' };
// `cloth` règle le mouvement. Les vêtements sont livrés déjà tombés dans Blender : `gravity` est la petite part de poids qu'il reste à sentir,
// `hold` la tenue des plis cousus, plus forte dans un tissu raide.
export const WEAVES = {
  chemise: {
    uni: {
      label: 'Popeline', weave: 'popeline', rough: .78, sheen: .30, sheenRough: .56, sheenLift: .22,
      spec: .26, tile: .0085, bump: .22, grain: .045, roughVar: .06, foldAmp: 1.05,
      cloth: { bend: .24, stretch: .97, squash: .68, damp: .978, gravity: .076, follow: .011, hold: .35 },
    },
    mat: {
      label: 'Lin', weave: 'lin', rough: .93, sheen: .18, sheenRough: .78, sheenLift: .14,
      spec: .16, tile: .015, bump: .42, grain: .095, roughVar: .10, foldAmp: 1.22,
      cloth: { bend: .30, stretch: .98, squash: .74, damp: .973, gravity: .086, follow: .010, hold: .42 },
    },
    brillant: {
      label: 'Satin', weave: 'satin', rough: .50, sheen: .92, sheenRough: .34, sheenLift: .34,
      spec: .44, tile: .008, bump: .11, grain: .035, roughVar: .08, foldAmp: .92,
      cloth: { bend: .07, stretch: .95, squash: .46, damp: .985, gravity: .082, follow: .008, hold: .22 },
    },
  },
  maillot: {
    uni: {
      label: 'Jersey', weave: 'jersey', rough: .85, sheen: .46, sheenRough: .68, sheenLift: .18,
      spec: .19, tile: .011, bump: .21, grain: .042, roughVar: .06, foldAmp: .92,
      cloth: { bend: .11, stretch: .89, squash: .50, damp: .980, gravity: .08, follow: .009, hold: .25 },
    },
    mat: {
      label: 'Piqué', weave: 'pique', rough: .89, sheen: .30, sheenRough: .68, sheenLift: .18,
      spec: .22, tile: .01, bump: .44, grain: .085, roughVar: .11, foldAmp: .98,
      cloth: { bend: .21, stretch: .93, squash: .64, damp: .977, gravity: .085, follow: .011, hold: .35 },
    },
    brillant: {
      label: 'Mesh', weave: 'mesh', rough: .62, sheen: .46, sheenRough: .52, sheenLift: .24,
      spec: .32, tile: .015, bump: .38, grain: .110, roughVar: .12, foldAmp: .85,
      cloth: { bend: .08, stretch: .91, squash: .48, damp: .984, gravity: .069, follow: .008, hold: .22 },
    },
  },
};
WEAVES.tee = WEAVES.maillot;
WEAVES.polo = { ...WEAVES.maillot, uni: WEAVES.maillot.mat, mat: WEAVES.maillot.uni };
WEAVES.tunique = {
  ...WEAVES.chemise,
  uni: {
    label: 'Sergé', weave: 'serge', rough: .76, sheen: .36, sheenRough: .54, sheenLift: .22,
    spec: .28, tile: .009, bump: .30, grain: .065, roughVar: .08, foldAmp: 1.08,
    cloth: { bend: .28, stretch: .97, squash: .72, damp: .975, gravity: .091, follow: .012, hold: .40 },
  },
};
// La jupe se balance lentement, comme un pendule de sa longueur.
const SWAY = { gravity: .06, follow: .004, hold: .45 };
WEAVES.robe = Object.fromEntries(Object.entries({
  ...WEAVES.chemise,
  uni: { ...WEAVES.tunique.uni, label: 'Crêpe', rough: .84, sheen: .30, bump: .20, grain: .040, foldAmp: 1.15, cloth: { bend: .20, stretch: .97, squash: .70, damp: .980 } },
}).map(([id, weave]) => [id, { ...weave, cloth: { ...weave.cloth, ...SWAY } }]));
// Une jupe est coupée dans un sergé de laine, un crêpe ou un satin. Même balancement que celle de la robe.
WEAVES.jupe = { uni: WEAVES.robe.uni, mat: { ...WEAVES.robe.mat, label: 'Lainage', weave: 'serge', rough: .87, tile: .009, bump: .32, grain: .065 }, brillant: WEAVES.robe.brillant };
// Une veste est coupée dans un drap de laine, un tweed ou un satin. Un tissu épais bouge moins et tient ses plis.
const HEAVY = { bend: .55, stretch: .99, squash: .90, damp: .966, gravity: .070, follow: .014, hold: .55 };
WEAVES.veste = {
  uni: { ...WEAVES.jupe.mat, label: 'Drap de laine', tile: .010, bump: .26, cloth: HEAVY },
  mat: { ...WEAVES.chemise.mat, label: 'Bouclette', tile: .020, bump: .62, grain: .16, cloth: HEAVY },
  brillant: { ...WEAVES.robe.brillant, label: 'Satin duchesse', cloth: { ...HEAVY, bend: .40, hold: .45 } },
};
/** Matières d'un modèle. Une tenue importée se coupe dans celles de la robe ; un modèle sans fiche prend la popeline de la chemise. */
export const weavesOf = (type) => WEAVES[type] ?? (isDrapedType(type) ? WEAVES.jupe : isVesteType(type) ? WEAVES.veste : isImported(type) ? WEAVES.robe : WEAVES.chemise);
const familyOf = (type) => (isVesteType(type) ? 'veste' : isDrapedType(type) || isWhole(type) || isImported(type) ? 'jupe' : 'haut');
/** Matière d'une pièce : une des trois de son modèle, ou une étoffe de la tissuthèque. @param {{ type: string, tissu?: string }} design */
export const weaveOf = ({ type, tissu }) => { const own = weavesOf(type); return own[tissu] ?? (isEtoffe(tissu) ? etoffesFor(familyOf(type))[tissu] : own.uni); };
/** Matières où l'on peut couper une pièce : celles de son modèle, puis la tissuthèque, sans répéter un nom. @returns {Record<string, object>} */
export const cloths = (type) => { const own = weavesOf(type), named = new Set(Object.values(own).map((w) => w.label)); return { ...own, ...Object.fromEntries(Object.entries(etoffesFor(familyOf(type))).filter(([, w]) => !named.has(w.label))) }; };

const STEP = 2e-5; // pas des écarts entre deux façons de porter un haut, en mètres : même valeur dans tools/couture/fabrique.py
// Liberté du tissu juste au-dessus de la ceinture, quand le haut est rentré.
const TUCKED_SLACK = { droite: .020, ample: .026, cintree: .014 };

/**
 * Creux du tissu, de 0 à 1 : un point plus bas que ses voisins est au fond d'un pli, donc à l'ombre.
 * @param {Float32Array} position @param {Uint32Array} tris
 */
export function hollows(position, tris) {
  const n = position.length / 3, normal = new Float32Array(position.length), sum = new Float32Array(n), count = new Uint8Array(n);
  const edges = [];
  for (let t = 0; t < tris.length; t += 3) {
    const [a, b, c] = [tris[t], tris[t + 1], tris[t + 2]], at = (i, k) => position[3 * i + k];
    const u = [0, 1, 2].map((k) => at(b, k) - at(a, k)), v = [0, 1, 2].map((k) => at(c, k) - at(a, k));
    const face = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const i of [a, b, c]) for (let k = 0; k < 3; k++) normal[3 * i + k] += face[k];
    edges.push(a, b, b, c, c, a);
  }
  for (let e = 0; e < edges.length; e += 2) for (const [i, j] of [[edges[e], edges[e + 1]], [edges[e + 1], edges[e]]]) {
    const d = [0, 1, 2].map((k) => position[3 * j + k] - position[3 * i + k]), N = normal.subarray(3 * i, 3 * i + 3);
    sum[i] += (d[0] * N[0] + d[1] * N[1] + d[2] * N[2]) / ((Math.hypot(...d) * Math.hypot(...N)) || 1);
    count[i]++;
  }
  return sum.map((v, i) => Math.min(1, Math.max(0, (v / (count[i] || 1) - .015) * 5)));
}

// Place des trois coupes sur le curseur de la taille : entre deux, le tissu tombe entre ce que Blender a simulé pour l'une et pour l'autre.
export const FULLNESS = { cintree: -1, droite: 0, ample: 1 };
/** Le tissu tel que Blender l'a simulé, dans la coupe, le porté et la main demandés. @param {number} [taille] place de la taille, de -1 (cintrée) à 1 (ample) : elle l'emporte sur la coupe */
function draped({ position, drapes: own, simTris }, design, taille = FULLNESS[design.coupe] ?? 0) {
  const { port = 'libre' } = design, simulated = dropsOf(design), drapes = simulated ?? own;
  const shares = [[taille < 0 ? 'cintree' : 'ample', Math.abs(taille)], ['droite', 1 - Math.abs(taille)]].flatMap(([name, share]) => { const drape = drapes?.[`${name}-${port}`]; return drape && share ? [[drape, share * STEP]] : []; });
  const worn = shares.length ? position.map((v, i) => shares.reduce((s, [drape, share]) => s + drape[i] * share, v)) : position;
  return simulated ? worn : handled(worn, simTris, design);
}

const LEGS_JOIN = .17; // part d'un pantalon, en haut, où les deux jambes n'en font qu'une : un ourlet n'y touche pas
const FLARE = ({ id }) => id === REGION.skirt;
const HEM_ROOM = 0.012; // tissu gardé sous l'ourlet sur la feuille
/** Part d'un allongement que la feuille ne peut pas suivre : sous `floor`, elle porte déjà une autre pièce, ou finit. @param {number} floor en mètres */
const above = (floor) => (heights, by) => 1 - Math.min(1, Math.max(0, heights.reduce((low, v) => Math.min(low, v), Infinity) - floor - HEM_ROOM) / by);
/** Ce que la coupe d'une pièce impose à ses retouches (voir `recut`). */
function shapeOf(type) {
  const model = modelOf(type);
  if (isVesteType(type)) return { flip: true, from: model.upper, keep: above(0) };
  if (isDrapedType(type)) return { keep: 1, from: model.legs ? LEGS_JOIN : 0 };
  if (isWhole(type)) return { keep: 1, hem: FLARE, disc: (panel) => (FLARE(panel) ? DRESS.skirt.at : null) };
  return isMoulded(type) ? { keep: 1, from: model.upper } : { keep: above(SPLIT * ATLAS) };
}

const necks = new WeakMap();
/** Points du bord de l'encolure : le plus haut des bords libres. */
function neckOf({ position, simTris }) {
  if (!necks.has(simTris)) {
    const height = (loop) => loop.reduce((s, i) => s + position[3 * i + 1], 0) / loop.length;
    necks.set(simTris, loopsOf(simTris).reduce((top, loop) => (height(loop) > height(top) ? loop : top)));
  }
  return necks.get(simTris);
}

/** Applique les retouches. `flat` : la pièce d'avant, sur laquelle un logo a sa vraie taille. */
function altered(part, type, { taille: _, ...cuts }) {
  if (!Object.keys(cuts).length) return part;
  const out = recut(part, layoutOf(type), cuts, shapeOf(type));
  return { ...out, flat: part.position, ...(cuts.col && part.collar && { scooped: neckOf(part), collar: lowerRib(part.collar, part, out, neckOf(part)) }) };
}

/**
 * Une pièce dans ses longueurs vraies, feuille comprise : la feuille peinte, elle, manque parfois de place sous un ourlet descendu. Les largeurs ne changent pas.
 * @param {object} source pièce cousue @param {string} type @param {{ long?: number, manche?: number, col?: number }} cuts @returns {object}
 */
export const trueLengths = (source, type, { long = 0, manche = 0, col = 0 }) => (long || manche || col ? recut(source, layoutOf(type), { long, manche, col }, { ...shapeOf(type), keep: 0 }) : source);

/**
 * Le haut dans sa coupe et sa façon d'être porté, tel que Blender l'a simulé, puis retouché. Rentré, le pan est tenu par la ceinture.
 * @param {object} source pièce de geometrie.bin ; `drapes` : écarts avec la coupe droite sortie, par « coupe-port »
 * @param {{ type: string, coupe?: string, port?: string, retouches?: object, retouche?: object }} design
 */
export function fitPattern(source, design) {
  const { coupe = 'droite', port = 'libre' } = design, { trunk } = layoutOf(design.type), cuts = ownRetouch(design);
  const part = altered({ ...source, position: draped(source, design, cuts.taille) }, design.type, cuts), { position } = part, fold = hollows(position, source.simTris);
  // Baleiné, un bustier fait corps avec le buste : s'il flottait, fût-ce d'un millimètre, la poitrine passerait au travers en marchant.
  if (isMoulded(design.type)) return { ...part, fold, slack: part.slack.map((free, i) => free * (1 - smoothstep(0, .03, position[3 * i + 1] - WAIST))) };
  if (port !== 'rentre') return { ...part, fold };
  const slack = part.slack.map((free, i) => {
    const h = position[3 * i + 1] - WAIST;
    if (h >= .34 || Math.abs(source.position[3 * i]) > trunk) return free;
    if (h <= .016) return 0;
    // Tenu sous la ceinture, le tissu se libère peu à peu jusqu'au buste.
    const upper = smoothstep(.18, .34, h);
    return Math.min(free, TUCKED_SLACK[coupe] * smoothstep(.016, .20, h) * (1 - upper) + free * upper);
  });
  const buttons = source.buttons?.filter((_, i) => position[source.buttons[i - (i % 3)] * 3 + 1] > WAIST + .033);
  return { ...part, slack, buttons, fold };
}

/** Pose une matière : reflets, armure à l’échelle de la feuille de patron, et profondeur des plis. */
export function applyWeave({ material, collarMaterial, uniforms, detailFor }, design) {
  const weave = weaveOf(design);
  for (const m of [material, collarMaterial]) {
    m.roughness = weave.rough;
    m.sheen = weave.sheen;
    m.sheenRoughness = weave.sheenRough ?? weave.rough;
    if ('specularIntensity' in m && weave.spec != null) m.specularIntensity = weave.spec;
    m.sheenColor.set(design.corps).lerp(white, weave.sheenLift ?? .18);
    m.metalness = weave.metal ?? 0;
  }
  uniforms.uDetailScale.value = layoutOf(design.type).size / weave.tile;
  uniforms.uDetailAmp.value = weave.bump;
  if (uniforms.uDetail && detailFor) uniforms.uDetail.value = detailFor(weave.weave);
  if (uniforms.uWeaveGrain) uniforms.uWeaveGrain.value = weave.grain ?? .05;
  if (uniforms.uRoughVar) uniforms.uRoughVar.value = weave.roughVar ?? .07;
  if (uniforms.uFoldAmp) uniforms.uFoldAmp.value = weave.foldAmp ?? 1.0;
  const tint = tintOf(design);
  if (uniforms.uTint) { uniforms.uTinted.value = tint ? 1 : 0; if (tint) uniforms.uTint.value.set(tint); }
}
const white = { r: 1, g: 1, b: 1 };
