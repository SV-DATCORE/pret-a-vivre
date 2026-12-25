// Trace un haut ou une robe à épaules : devant et dos coupés au pli, manche, et les pinces qui cintrent la taille.
import { REGION } from '../garment/atlas.js';
import { clamp, lerp } from '../core/sdf.js';
import { MANCHES } from './aplat.js';
import { contoursOf, longueur } from './contours.js';
import { courbe, hauteurs } from './mesures.js';
import { decale, entre, joints, lisse, miroir, moitie, xA } from './traits.js';

const PAS = 0.01, BASSIN = 0.2; // sous la taille, là où le vêtement retrouve toute sa largeur
const COTE = { part: 0.4, plus: 0.024 }, PINCE = { moins: 0.008, plus: 0.032 }; // ce que la couture de côté reprend d'une taille cintrée ; le reste va dans des pinces, ni trop maigres ni trop grosses
const AISANCE = [0, 0.045]; // aisance gardée dans une tête de manche, en part de l'emmanchure
const LIBRES = ['ourlet', 'encolure']; // bords qu'un dessin rend en petites dents
const RAIDE = 0.03; // une fente d'encolure descend au moins d'autant

/** Donne un rôle à chaque bord d'un demi-buste, du milieu en bas au milieu en haut. @param {object[]} bords @param {(rang: number|null) => unknown} idDe */
function nommes(bords, idDe) {
  const ids = bords.map((b) => (b.avec === null ? null : idDe(b.avec))), body = (id) => id !== null && !MANCHES.includes(id) && id !== REGION.skirt;
  let seen = 'ourlet', sewn = false;
  return bords.map((b, i) => {
    const id = ids[i];
    if (id === REGION.skirt) return { ...b, role: 'taille' };
    if (MANCHES.includes(id)) { seen = 'emmanchure'; sewn = true; } else if (body(id)) seen = seen === 'ourlet' || seen === 'cote' ? 'cote' : 'epaule';
    // Un bord libre au-dessus du côté : l'emmanchure d'un haut sans manches s'il y a encore une épaule, sinon le haut d'un bustier.
    else if (seen === 'cote') seen = ids.slice(i).some(body) ? 'emmanchure' : 'encolure';
    else if (seen === 'epaule' || (seen === 'emmanchure' && sewn)) seen = 'encolure';
    return { ...b, role: seen };
  });
}
/** L'encolure d'une chemise ou d'un polo est fendue : le patron la referme jusqu'au milieu, la fente se fera au montage. */
function refermee(bords, axe) {
  const neck = bords.findIndex((b) => b.role === 'encolure');
  if (neck < 0) return bords;
  const list = bords.slice(neck), cut = list.findIndex((b, i) => i && b.points[0][1] - b.points.at(-1)[1] > RAIDE && Math.abs(b.points[0][0] - axe) < 0.03);
  if (cut < 0) return bords;
  const last = list[cut - 1], end = last.points.at(-1);
  return [...bords.slice(0, neck), ...list.slice(0, cut - 1), { ...last, points: [...last.points, [axe, end[1]]] }];
}

/** Le demi-buste, milieu en x = 0 : la moyenne de ses deux moitiés, qu'un dessin ne rend pas toujours égales. */
function demi(contour, idDe, axe, dessin) {
  const half = (bords, at) => joints(refermee(nommes(moitie(bords, at), idDe), at));
  const right = half(contour.bords, axe), left = half([...contour.bords].reverse().map((b) => ({ ...b, points: miroir(b.points, axe) })), axe), same = right.length === left.length && right.every((b, i) => b.role === left[i].role);
  const dessine = (path, role) => (dessin && LIBRES.includes(role) ? lisse(path) : path), gap = same ? Math.max(...right.map((b, i) => Math.abs(longueur(b.points) - longueur(left[i].points)))) : 0;
  return { biais: gap, bords: right.map((b, i) => ({ role: b.role, points: decale(dessine(same ? entre(b.points, left[i].points) : b.points, b.role), -axe, 0) })) };
}

/**
 * Partage ce que la coupe retire à la taille entre la couture de côté et des pinces. Une maille se cintre toute par les côtés.
 * Un corsage s'arrête à la taille : ses pinces s'y ouvrent.
 */
function cintre(half, { large, haut: top, bas, taille, corsage }, maille) {
  const none = { cote: large, pince: () => 0, combien: 0 };
  if (!corsage && (taille === null || taille > top - 0.06 || taille < bas + 0.03)) return none;
  const from = top - 0.02, to = corsage ? bas : Math.max(bas, taille - BASSIN), rows = [];
  for (let h = to; h <= from; h += PAS) { const miss = half(h) * Math.max(0, (corsage ? large(from) : lerp(large(to), large(from), (h - to) / (from - to))) - large(h)), side = maille ? miss : Math.min(COTE.part * miss, COTE.plus); rows.push({ h, v: miss - side }); }
  const deepest = Math.max(...rows.map((r) => r.v));
  if (deepest < PINCE.moins) return none;
  const read = courbe(rows), pince = (h) => (h < to || h > from ? 0 : read(h));
  return { pince, combien: Math.ceil(deepest / PINCE.plus), de: to, a: from, ouverte: corsage, cote: (h) => large(h) + pince(h) / half(h) };
}
/** Pinces en losange, ou en pointe si elles s'ouvrent à la taille, à égale distance entre le milieu et le côté. */
function pincesDe({ pince, combien, de, a, ouverte }, half, large, Y) {
  return Array.from({ length: combien }, (_, k) => {
    const middle = half((de + a) / 2) * large((de + a) / 2) * ((k + 1) / (combien + 1)) * (combien === 1 ? 0.86 : 1), rows = [];
    for (let h = de; h <= a; h += PAS) { const v = pince(h) / combien / 2; if (v > 0.0012) rows.push([h, v]); }
    const high = rows.at(-1)[0] + PAS, right = rows.map(([h, v]) => [middle + v, Y(h)]), left = rows.toReversed().map(([h, v]) => [middle - v, Y(h)]);
    return { role: 'pince', ouverte: Boolean(ouverte), points: [...(ouverte ? [] : [[middle, Y(rows[0][0] - PAS)]]), ...right, [middle, Y(high)], ...left] };
  });
}

/** Tête de manche : on règle sa hauteur pour qu'elle entre dans l'emmanchure avec son aisance. */
function manche(piece, contour, { devant, dos }, wanted) {
  const { panneaux, mesure } = piece, sleeves = panneaux.filter((p) => MANCHES.includes(p.id)), own = sleeves[0], { large, haut } = mesure(sleeves);
  const caps = contour.bords.filter((b) => b.avec === devant || b.avec === dos), pit = Math.min(...caps.flatMap((b) => [b.points[0][1], b.points.at(-1)[1]])), Y = hauteurs(haut, [own.bas, own.haut], pit), axe = own.axe;
  const lay = (v) => ([x, y]) => [(x - axe) * large(y), y > pit ? pit + (Y(y) - pit) * v : Y(y)], long = (v) => caps.reduce((s, b) => s + longueur(b.points.map(lay(v))), 0);
  let low = 0.4, high = 1.8;
  for (let k = 0; k < 40; k++) { const v = (low + high) / 2; if (long(v) < wanted) low = v; else high = v; }
  const at = lay((low + high) / 2);
  return joints(contour.bords.map((b) => ({ ...b, points: b.points.map(at), role: b.avec === devant ? 'tete-devant' : b.avec === dos ? 'tete-dos' : b.avec !== null && b.avec !== contour.rang ? 'poignet' : b.avec === null ? (Math.max(...b.points.map((p) => p[1])) > pit ? 'encolure' : 'poignet') : b.points.every((p) => p[1] > pit - 0.01) ? 'pince-epaule' : 'dessous' })));
}

/**
 * @param {ReturnType<import('./aplat.js').aPlat>} piece @param {{ maille: boolean }} etoffe une maille s'étire : elle se passe de pinces
 * @returns {{ devant: object, dos: object, manche: object|null, taille: number|null, biais: number, pose: (p: number[]) => number[] }} demi-pièces, milieu en x = 0 ;
 *   `biais` : plus grand écart entre les deux moitiés du dessin ; `pose` : place sur le devant tracé d'un point de la feuille, compté depuis son milieu
 */
export function tracerHaut(piece, { maille }) {
  const { part, layout, panneaux, lu, mesure } = piece, idDe = (rang) => panneaux[rang].id, front = panneaux.find((p) => p.id === REGION.front), back = panneaux.find((p) => p.id === REGION.back), trunk = [front, back];
  const flat = contoursOf(part, layout, lu), named = trunk.map((p) => demi(flat[p.rang], idDe, p.axe, piece.dessin)), sides = named.map(({ bords }) => bords.find((b) => b.role === 'cote').points);
  const top = Math.max(...sides.flat().map((p) => p[1])), low = Math.min(...sides.flat().map((p) => p[1])), half = (h) => sides.reduce((s, path) => s + xA(path, clamp(h, low, top)), 0) / 2;
  const { large, haut } = mesure(trunk), Y = hauteurs(haut, [Math.min(front.bas, back.bas), Math.max(front.haut, back.haut)], top), fit = cintre(half, { large, haut: top, bas: low, taille: piece.taille, corsage: named[0].bords.some((b) => b.role === 'taille') }, maille);
  const at = ([x, y]) => [x * fit.cote(y), Y(y)], pinces = fit.combien ? pincesDe(fit, half, large, Y) : [], [devant, dos] = named.map(({ bords }) => ({ bords: bords.map((b) => ({ ...b, points: b.points.map(at) })), pinces }));
  const sleeve = panneaux.find((p) => p.id === REGION.sleeveL), holes = [devant, dos].flatMap(({ bords }) => bords.filter((b) => b.role === 'emmanchure').map((b) => b.points));
  const before = named.flatMap(({ bords }) => bords.filter((b) => b.role === 'emmanchure').map((b) => longueur(b.points))).reduce((s, v) => s + v, 0);
  const cap = sleeve && flat[sleeve.rang].bords.filter((b) => b.avec === front.rang || b.avec === back.rang).reduce((s, b) => s + longueur(b.points), 0);
  const made = sleeve && manche(piece, flat[sleeve.rang], { devant: front.rang, dos: back.rang }, holes.reduce((s, p) => s + longueur(p), 0) * (1 + clamp(cap / before - 1, ...AISANCE)));
  return { devant, dos, manche: made ? { bords: made } : null, taille: piece.taille === null ? null : Y(piece.taille), biais: Math.max(...named.map((n) => n.biais)), pose: at };
}
