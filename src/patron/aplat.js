// Pose à plat une pièce de la tenue portée : ses morceaux sur la feuille, dans leurs longueurs vraies, et ce que la coupe, le dessin et la silhouette leur ajoutent en largeur.
import { DRESS, REGION } from '../garment/atlas.js';
import { isImported, layoutOf, ownRetouch } from '../garment/models.js';
import { panelsOf } from '../garment/recoupe.js';
import { fitPattern, trueLengths } from '../garment/tailoring.js';
import { facteurs, releve, reunis } from './mesures.js';

export const MANCHES = [REGION.sleeveL, REGION.sleeveR];
const TAILLE = 0.012; // bande de tissu, de part et d'autre de la taille, où l'on lit sa hauteur sur la feuille

/** Le pantalon droit et le short sont d'un seul maillage cousu : ses points jumeaux sont remis ensemble. @param {{ position: Float32Array, index: Uint32Array, uv: Float32Array }} part */
function recousu(part) {
  if (part.simIndex) return part;
  const known = new Map(), first = [], simIndex = Uint32Array.from({ length: part.position.length / 3 }, (_, i) => {
    const key = [0, 1, 2].map((k) => Math.round(part.position[3 * i + k] * 1e5)).join();
    if (!known.has(key)) { known.set(key, first.length); first.push(i); }
    return known.get(key);
  });
  // Le revers de l'ourlet, replié sous la jambe, se lit à l'envers sur la feuille : il ne fait pas partie de la pièce à couper.
  const { uv, index: all } = part, turn = (t) => { const [a, b, c] = [all[t], all[t + 1], all[t + 2]].map((i) => [uv[2 * i], uv[2 * i + 1]]); return Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])); };
  const root = Int32Array.from({ length: uv.length / 2 }, (_, i) => i), top = (i) => { while (root[i] !== i) { root[i] = root[root[i]]; i = root[i]; } return i; }, sides = new Map(), list = Array.from({ length: all.length / 3 }, (_, k) => 3 * k);
  list.forEach((t) => { root[top(all[t + 1])] = top(all[t]); root[top(all[t + 2])] = top(all[t]); });
  list.forEach((t) => sides.set(top(all[t]), (sides.get(top(all[t])) ?? 0) + turn(t)));
  const index = Uint32Array.from(list.filter((t) => turn(t) * sides.get(top(all[t])) > 0).flatMap((t) => [all[t], all[t + 1], all[t + 2]]));
  return { index, uv, simIndex, simTris: index.map((i) => simIndex[i]), position: Float32Array.from(first.flatMap((i) => Array.from(part.position.subarray(3 * i, 3 * i + 3)))) };
}

/**
 * @param {{ source: object, type: string, design: object, silhouette: { clothe: Function } }} piece `source` : la pièce telle qu'elle est cousue ; `design` : la pièce vue seule ; `silhouette` : le corps qui la porte
 * @returns {object} `panneaux` : morceaux, avec leur rang ; `lu(i)` : place d'un point, en mètres ; `mesure(rangs, options)` : étirements d'un groupe ; `taille` : hauteur de la taille sur la feuille
 */
export function aPlat({ source, type, design, silhouette }) {
  const layout = layoutOf(type), { size } = layout, { panels } = panelsOf(source, layout), drawn = isImported(type), cuts = drawn ? {} : ownRetouch(design), flat = trueLengths(source, type, cuts);
  const fitted = drawn ? source.position : fitPattern(source, { ...design, type, tissu: 'uni', port: 'libre', retouche: cuts }).position, worn = silhouette.clothe({ position: fitted, simTris: source.simTris });
  return posee({ part: flat, layout, panels, fitted, worn, temoin: drawn ? null : flat.position });
}
/** La même chose pour un bas droit, taillé d'une seule façon. @param {{ part: object, silhouette: { worn: Function } }} piece */
export function basAPlat({ part, silhouette }) {
  const sewn = recousu(part), layout = { name: 'bas-droit', size: 1, find: () => ({ id: 0 }) }, moved = silhouette.worn(part).position, worn = Float32Array.from(sewn.position);
  if (sewn !== part) moved.forEach((v, i) => { worn[3 * sewn.simIndex[Math.floor(i / 3)] + (i % 3)] = v; }); else worn.set(moved);
  return posee({ part: sewn, layout, panels: panelsOf(sewn, layout).panels, fitted: sewn.position, worn, temoin: sewn.position });
}

function posee({ part, layout, panels, fitted, worn, temoin }) {
  const { uv, simIndex } = part, { size } = layout, down = new Set(layout.name.startsWith('veste-') ? panels.filter((p) => MANCHES.includes(p.id)).flatMap((p) => p.points) : []);
  // Les manches d'une veste sont rangées poignet en haut : on les remet dans le sens du bras. Un morceau rangé à l'envers est retourné : on trace toujours l'endroit du tissu.
  const read = (i) => { const [x, y] = [uv[2 * i] * size, uv[2 * i + 1] * size]; return down.has(i) ? [x, -y] : [x, y]; };
  const wrong = new Set(panels.filter((p) => p.faces.reduce((s, f) => { const [a, b, c] = [0, 1, 2].map((k) => read(part.index[f + k])); return s + (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); }, 0) < 0).flatMap((p) => p.points));
  const lu = (i) => { const [x, y] = read(i); return wrong.has(i) ? [-x, y] : [x, y]; };
  const panneaux = panels.map((panel, rang) => {
    const at = panel.points.map(lu), [x0, y0, x1, y1] = at.reduce(([a, b, c, d], [x, y]) => [Math.min(a, x), Math.min(b, y), Math.max(c, x), Math.max(d, y)], [Infinity, Infinity, -Infinity, -Infinity]), center = layout.pieces?.find((p) => p.id === panel.id)?.center;
    const place = [0, 1, 2].map((k) => panel.points.reduce((s, i) => s + fitted[3 * simIndex[i] + k], 0) / panel.points.length);
    return { rang, id: panel.id, faces: panel.faces, points: panel.points, axe: Number.isFinite(center) ? center * size * (wrong.has(panel.points[0]) ? -1 : 1) : (x0 + x1) / 2, bas: y0, haut: y1, place };
  });
  /** @param {object[]} group morceaux mesurés ensemble @param {{ repere?: (p: number[], panneau: object) => number[] }} [options] `repere` : `[travers, hauteur]` d'un point */
  const mesure = (group, { repere = (p) => p } = {}) => {
    const take = (temoinDe) => facteurs(reunis(group.map((p) => releve(part, p.faces, (i) => repere(lu(i), p), worn, temoinDe))));
    // La coupe élargit ; la silhouette, elle, allonge aussi. Un dessin se mesure tout entier contre la feuille.
    return { large: take(temoin).large, haut: take(temoin && fitted).haut };
  };
  const near = panneaux.filter((p) => !MANCHES.includes(p.id) && p.id !== REGION.skirt).flatMap((p) => p.points.filter((i) => Math.abs(fitted[3 * simIndex[i] + 1] - DRESS.waist) < TAILLE).map((i) => lu(i)[1])).sort((a, b) => a - b);
  return { part, layout, panneaux, lu, mesure, taille: near.length ? near[Math.floor(near.length / 2)] : null, worn, dessin: !temoin };
}
