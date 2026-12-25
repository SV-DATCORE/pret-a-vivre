// Trace ce qui est fait de panneaux cousus côte à côte : jupes à godets, sirène, traîne, bustier, corsage baleiné. Les panneaux pareils n'en font qu'un, à couper plusieurs fois.
import { REGION } from '../garment/atlas.js';
import { contoursOf, longueur } from './contours.js';
import { hauteurs } from './mesures.js';
import { boite, joints, lisse, miroir, reparti, tour } from './traits.js';

const PAREIL = 0.004, PRISES = 14; // deux panneaux qui se superposent à moins de ça n'en font qu'un ; points comparés par bord
const HAUT = 0.03; // un bord libre à moins de ça du sommet est la taille
const LIEUX = [[28, 'milieu devant'], [78, 'devant côté'], [112, 'côté'], [152, 'dos côté'], [181, 'milieu dos']]; // place d'un panneau autour du corps, en degrés depuis le devant

const centre = (path) => { const [x0, y0, x1, y1] = boite([{ points: path }]); return [(x0 + x1) / 2, (y0 + y1) / 2]; };
/** Commence le tour par le bas : deux panneaux pareils se lisent alors dans le même ordre. */
const rangee = (bords) => { const k = Math.max(0, bords.findIndex((b, i) => b.role === 'ourlet' && bords.at(i - 1).role !== 'ourlet')); return joints([...bords.slice(k), ...bords.slice(0, k)]); };
const retourne = (bords) => rangee([...bords].reverse().map((b) => ({ ...b, points: miroir(b.points) })));
function ecart(a, b) {
  if (a.length !== b.length || a.some((x, i) => x.role !== b[i].role)) return Infinity;
  const [p, q] = [centre(tour(a)), centre(tour(b))];
  return Math.max(...a.map((x, i) => { const u = reparti(x.points, PRISES), v = reparti(b[i].points, PRISES); return Math.max(...u.map(([m, n], k) => Math.hypot(m - p[0] - v[k][0] + q[0], n - p[1] - v[k][1] + q[1]))); }));
}
const lieuDe = ([x, , z]) => { const turn = Math.abs(Math.atan2(x, z)) * (180 / Math.PI); return LIEUX.find(([most]) => turn <= most)[1]; };

/** Bords cousus ensemble, d'un panneau à l'autre : le même numéro de chaque côté de la couture. */
function numerotes(kept, own) {
  const root = new Map(), top = (k) => { while (root.has(k) && root.get(k) !== k) k = root.get(k); return k; }, join = (a, b) => { const [p, q] = [top(a), top(b)]; if (p !== q) root.set(q, p); };
  own.forEach(({ bords, rep, ordre }) => bords.forEach((b, i) => b.paires?.forEach((cle) => { const other = own.find((o) => o.bords.some((c) => c.cles.includes(cle))); if (other) join(`${rep}.${ordre[i]}`, `${other.rep}.${other.ordre[other.bords.findIndex((c) => c.cles.includes(cle))]}`); })));
  const ranks = new Map(), rank = (k) => { const t = top(k); if (!ranks.has(t)) ranks.set(t, ranks.size + 1); return ranks.get(t); };
  return kept.map((piece, r) => ({ ...piece, bords: piece.bords.map((b, i) => (b.role === 'couture' ? { ...b, couture: rank(`${r}.${i}`) } : b)) }));
}

/**
 * @param {ReturnType<import('./aplat.js').aPlat>} piece @param {{ panneaux?: object[], profond?: boolean, nom?: string }} [options] `panneaux` : ceux qu'on trace ; `profond` : hauteurs comptées sous le sommet de chacun ; `nom` : début de leur nom
 * @returns {{ pieces: object[], ordre: { rep: number, miroir: boolean }[], tour: number }} pièces différentes, et suite des panneaux autour du corps ; `tour` : largeur cousue en haut
 */
export function tracerPanneaux(piece, { panneaux = piece.panneaux, profond = false, nom = 'Panneau' } = {}) {
  const { part, layout, lu, mesure } = piece, zero = (p) => (profond ? p.haut : 0), repere = ([x, y], p) => [x, y - zero(p)], { large, haut } = mesure(panneaux, { repere });
  const span = [Math.min(...panneaux.map((p) => p.bas - zero(p))), Math.max(...panneaux.map((p) => p.haut - zero(p)))], Y = hauteurs(haut, span, span[1]), flat = contoursOf(part, layout, lu), chosen = new Set(panneaux.map((p) => p.rang));
  const drawn = panneaux.map((p) => {
    const at = ([x, y]) => [(x - p.axe) * large(y - zero(p)), Y(y - zero(p))];
    const bords = flat[p.rang].bords.map((b) => {
      const ys = b.points.map((q) => q[1]), [first, last] = [b.points[0], b.points.at(-1)], steep = Math.abs(last[1] - first[1]) > 2 * Math.abs(last[0] - first[0]);
      const role = b.avec !== null && chosen.has(b.avec) ? 'couture' : b.avec !== null ? 'bas' : Math.min(...ys) > p.haut - HAUT || (first[0] > last[0] && Math.max(...ys) > p.haut - HAUT) ? 'taille' : steep ? 'fente' : 'ourlet';
      return { role: role === 'bas' ? 'ourlet' : role, cousu: role === 'bas', points: lisse(b.points.map(at)), cles: [b.cle], paires: role === 'couture' ? b.paires : [] };
    });
    return { bords: rangee(bords), lieu: lieuDe(p.place), angle: Math.atan2(p.place[0], p.place[2]) };
  });
  const kept = [], own = drawn.map((panel) => {
    for (const [rep, known] of kept.entries()) {
      if (ecart(known.bords, panel.bords) < PAREIL) { known.places.push({ miroir: false }); return { ...panel, rep, miroir: false, ordre: panel.bords.map((_, i) => i) }; }
      const back = retourne(panel.bords);
      if (ecart(known.bords, back) < PAREIL) { known.places.push({ miroir: true }); return { ...panel, rep, miroir: true, ordre: panel.bords.map((b) => back.findIndex((c) => c.cles[0] === b.cles[0])) }; }
    }
    kept.push({ bords: panel.bords, lieu: panel.lieu, places: [{ miroir: false }] });
    return { ...panel, rep: kept.length - 1, miroir: false, ordre: panel.bords.map((_, i) => i) };
  });
  // Un panneau cousu à son propre reflet touche le milieu du dos ; trois panneaux pareils ou plus font tout le devant.
  const spotOf = ({ places, lieu, rep }) => (places.length > 2 ? 'devant' : lieu.startsWith('dos') && own.some((o) => o.rep === rep && o.bords.some((b) => b.paires.some((cle) => own.some((q) => q.rep === rep && q !== o && q.miroir !== o.miroir && q.bords.some((c) => c.cles.includes(cle)))))) ? 'milieu dos' : lieu);
  const pieces = numerotes(kept, own).map(({ places, lieu, bords }, rep) => ({ nom: kept.length === 1 ? nom : `${nom} ${spotOf({ places, lieu, rep })}`, quantite: places.length, miroir: places.some((p) => p.miroir), bords: bords.map(({ role, points, couture, cousu }) => ({ role, points, ...(couture && { couture }), ...(cousu && { cousu }) })) }));
  const named = pieces.map((p, i) => (pieces.filter((q) => q.nom === p.nom).length > 1 ? { ...p, nom: `${p.nom} ${'ABCDEFGH'[pieces.slice(0, i).filter((q) => q.nom === p.nom).length]}` } : p));
  return { pieces: named, ordre: own.toSorted((a, b) => a.angle - b.angle).map(({ rep, miroir: over }) => ({ rep, miroir: over })), tour: own.reduce((s, p) => s + p.bords.filter((b) => b.role === 'taille').reduce((t, b) => t + longueur(b.points), 0), 0) };
}

/** Une jupe en bandes : une ceinture ou un empiècement, puis des bandes droites plissées ou froncées. @param {ReturnType<import('./aplat.js').aPlat>} piece @returns {{ long: number, large: number, haut: number, bords: object[] }[]} de haut en bas ; `large` : au bas de la bande, `haut` : à son sommet */
export function tracerBandes(piece) {
  const { part, layout, panneaux, lu, mesure } = piece, flat = contoursOf(part, layout, lu);
  return panneaux.map((p) => {
    const { large, haut } = mesure([p]), middle = (p.bas + p.haut) / 2, wide = (large(p.bas + 0.02) + large(middle) + large(p.haut - 0.02)) / 3, tall = haut(middle), free = flat[p.rang].bords;
    const level = (b) => (b.points[0][1] + b.points.at(-1)[1]) / 2, flatEdges = free.filter((b) => Math.abs(b.points[0][0] - b.points.at(-1)[0]) > 0.3).sort((a, b) => level(b) - level(a)), [up, down] = flatEdges.map((b) => longueur(b.points) * wide);
    return { long: (p.haut - p.bas) * tall, haut: up, large: down };
  });
}
/** Un morceau du corsage, et non de la jupe d'une robe. */
export const estCorsage = (p) => p.id !== REGION.skirt;
