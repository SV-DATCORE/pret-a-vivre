// Dessine les pièces sur la grande feuille, puis les pages qui la montrent morceau par morceau. Tout est en millimètres, l'origine en bas à gauche.
import { longueur, pointA } from './contours.js';
import { enLignes, largeurDe } from './pdf.js';
import { boite, traverses } from './traits.js';

export const TUILE = [190, 254]; // ce qu'une page montre de la feuille : tient sur une A4 comme sur une page Lettre
/** La page montre un peu plus que son cadre, en millimètres. */
export const DEBORD = 4;
const LOSANGE = 5; // demi-côté des repères d'assemblage
const TEXTES = { nom: 5.5, vetement: 3.4, coupe: 4, note: 3 }, INTERLIGNE = 1.32, MINI = 0.45; // hauteurs des écritures, et ce qu'on accepte de les réduire
const GRIS = 0.45, PALE = 0.7;

const mm = ([x, y]) => [1000 * x, 1000 * y];
export const combien = ({ quantite, miroir, pli }) => `couper ${quantite}${pli ? ' au pli' : ''}${miroir ? ', en miroir' : ''}`;
/** Le plus long trait horizontal qui reste dans un tour, vers le milieu de sa hauteur. @returns {{ x: number, y: number, large: number, haut: number }} */
export function place(path) {
  const [x0, y0, x1, y1] = boite([{ points: path }]);
  const spots = Array.from({ length: 21 }, (_, k) => y0 + (y1 - y0) * (0.3 + 0.02 * k)).flatMap((y) => traverses(path, y, 1).map(([a, b]) => ({ x: (a + b) / 2, y, large: b - a, rang: (b - a) * (1 - 0.4 * Math.abs(y - (y0 + y1) / 2) / (y1 - y0)) })));
  const best = spots.reduce((a, b) => (b.rang > a.rang ? b : a), { x: (x0 + x1) / 2, y: (y0 + y1) / 2, large: x1 - x0, rang: -1 }), column = traverses(path, best.x, 0).find(([a, b]) => a <= best.y && b >= best.y) ?? [y0, y1];
  return { x: best.x, y: Math.min(Math.max(best.y, (column[0] + column[1]) / 2 - (column[1] - column[0]) * 0.15), (column[0] + column[1]) / 2 + (column[1] - column[0]) * 0.15), large: best.large, haut: column[1] - column[0] };
}
/** Une étiquette au milieu d'une pièce, réduite si la pièce est étroite. */
function etiquette(path, rows) {
  const spot = place(path), room = spot.large * 0.84, deep = spot.haut * 0.8, fit = (list, k) => list.flatMap((r) => (r.note ? enLignes(r.texte, r.taille * k, room, r.gras) : [r.texte]).map((texte) => ({ ...r, texte, taille: r.taille * k }))), high = (list) => list.reduce((s, r) => s + r.taille * INTERLIGNE, 0), broad = (list) => Math.max(...list.map((r) => largeurDe(r.texte, r.taille, r.gras)));
  const tries = [rows, rows.filter((r) => !r.note), rows.filter((r) => r.gras || r.utile)].flatMap((kept) => [1, 0.85, 0.7, 0.58, MINI].map((k) => fit(kept, k))), list = tries.find((l) => high(l) <= deep && broad(l) <= room) ?? tries.at(-1), tall = high(list), half = broad(list) / 2 + 1.5;
  let y = spot.y + tall / 2;
  return [{ trait: [[spot.x - half, spot.y - tall / 2 - 1], [spot.x + half, spot.y - tall / 2 - 1], [spot.x + half, spot.y + tall / 2 + 1], [spot.x - half, spot.y + tall / 2 + 1]], ferme: true, plein: 1 }, ...list.map((r) => { y -= r.taille * INTERLIGNE; return { texte: r.texte, x: spot.x, y: y + r.taille * 0.3, taille: r.taille, gras: r.gras, aligne: 'centre', gris: r.gris ?? 0 }; })];
}
const fleche = ([x, y], [dx, dy], size) => ({ trait: [[x, y], [x - dx * size - dy * size * 0.45, y - dy * size + dx * size * 0.45], [x - dx * size + dy * size * 0.45, y - dy * size - dx * size * 0.45]], ferme: true, plein: 0 });

/** Traits qu'on dessine à l'intérieur d'une pièce. */
function trace({ genre, points, texte }) {
  const path = points.map(mm), [x, y] = path[0];
  if (genre === 'bouton') return [{ trait: [[x - 4, y], [x + 4, y]], epais: 0.3 }, { trait: [[x, y - 4], [x, y + 4]], epais: 0.3 }];
  const dash = { pliure: [6, 2, 1.2, 2], milieu: [10, 3], fente: [], repere: [2, 1.6] }[genre], [a, b] = [path[0], path[1]], upright = Math.abs(a[0] - b[0]) < 1, low = Math.min(a[1], b[1]);
  const words = !texte ? [] : genre === 'repere' ? [{ texte, x: Math.min(...path.map((p) => p[0])) + 1, y: Math.min(...path.map((p) => p[1])) - 3.6, taille: 2.8, gris: GRIS }] : [{ texte, x: a[0] - 1.2, y: upright ? low + (genre === 'fente' ? 4 : 40) : a[1] - 3.6, taille: 2.8, gris: GRIS, angle: upright ? 90 : 0 }];
  return [{ trait: path, epais: genre === 'fente' ? 0.5 : 0.25, tirets: dash, gris: genre === 'fente' ? 0 : GRIS }, ...words];
}

/**
 * Une pièce sur la feuille.
 * @param {object} piece @param {{ numero: number, vetement: string }} mark @param {{ dx: number, dy: number }} pose en mètres @returns {object[]} éléments pour `dessiner`
 */
export function dessinPiece(piece, { numero, vetement }, { dx, dy }) {
  const cut = piece.coupe.map(mm), fold = piece.bords.find((b) => b.role === 'pli'), items = [{ trait: cut, ferme: true, epais: 0.5 }];
  piece.bords.filter((b) => b.role !== 'pli').forEach((b) => items.push({ trait: b.points.map(mm), epais: 0.2, tirets: [3, 1.6], gris: GRIS }));
  piece.crans.forEach((c) => items.push({ trait: c.map(mm), epais: 0.7 })); piece.pinces.forEach((d) => items.push({ trait: d.points.map(mm), ferme: !d.ouverte, epais: 0.3, tirets: [3, 1.6] })); piece.traits.forEach((t) => items.push(...trace(t)));
  piece.bords.filter((b) => b.couture).forEach((b) => {
    const long = longueur(b.points), p = mm(pointA(b.points, long * 0.32)), q = mm(pointA(b.points, long * 0.34)), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, at = [p[0] - ((q[1] - p[1]) / l) * 6, p[1] + ((q[0] - p[0]) / l) * 6];
    items.push({ texte: String(b.couture), x: at[0], y: at[1] - 1.6, taille: 4.6, gras: true, aligne: 'centre', gris: GRIS });
  });
  if (piece.fil) { const [a, b] = piece.fil.map(mm), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], size = Math.min(4, l / 5); items.push({ trait: [a, b], epais: 0.3 }, fleche(b, d, size), fleche(a, [-d[0], -d[1]], size)); if (l > 60) items.push({ texte: 'droit-fil', x: a[0] - 1.4, y: a[1] + 9, taille: 2.8, angle: 90, gris: GRIS }); }
  if (fold) {
    const [top, low] = fold.points.map(mm), tall = top[1] - low[1], [a, b] = [low[1] + tall * 0.12, low[1] + tall * 0.88], x = top[0] + 7;
    items.push({ trait: [[top[0] + 1, a], [x, a], [x, b], [top[0] + 1, b]], epais: 0.3 }, fleche([top[0] + 0.6, a], [-1, 0], 2.6), fleche([top[0] + 0.6, b], [-1, 0], 2.6)); if (tall > 60) items.push({ texte: 'pli du tissu', x: x + 3.4, y: a + 4, taille: 3, angle: 90, gris: GRIS });
  }
  items.push(...etiquette(cut, [{ texte: `${numero}. ${piece.nom}`, taille: TEXTES.nom, gras: true }, { texte: vetement, taille: TEXTES.vetement, gris: GRIS }, { texte: combien(piece), taille: TEXTES.coupe, utile: true }, ...[...(piece.entoile ? ['à entoiler'] : []), ...piece.notes].map((texte) => ({ texte, taille: TEXTES.note, gris: GRIS, note: true }))]));
  const shift = ([x, y]) => [x + 1000 * dx, y + 1000 * dy];
  return items.map((it) => (it.trait ? { ...it, trait: it.trait.map(shift) } : { ...it, x: it.x + 1000 * dx, y: it.y + 1000 * dy }));
}

const LETTRES = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', lettres = (k) => (k < 26 ? LETTRES[k] : `${LETTRES[Math.floor(k / 26) - 1]}${LETTRES[k % 26]}`); // après Z, AA
/** Nom d'une page : sa rangée, du haut vers le bas, puis sa colonne. */
export const codeDe = ({ rang, colonne }, rangs) => `${lettres(rangs - 1 - rang)}${colonne + 1}`;
/**
 * Une page de la feuille : son cadre, ses repères d'assemblage et son nom.
 * @param {{ rang: number, colonne: number }} tile @param {{ forme: string, rangs: number, papier: [number, number], voisins: Set<string>, sur: string }} sheet `voisins` : noms des pages imprimées
 */
export function pageDe(tile, { forme, rangs, papier: [pw, ph], voisins, sur }) {
  const [w, h] = TUILE, [x, y] = [(pw - w) / 2, (ph - h) / 2], { rang, colonne } = tile, code = codeDe(tile, rangs), mark = (cx, cy, r, c, flat) => {
    if (!voisins.has(codeDe({ rang: r, colonne: c }, rangs)) || r < 0 || c < 0) return [];
    // Le même nom des deux côtés du joint : celui des deux pages.
    const pair = [code, codeDe({ rang: r, colonne: c }, rangs)].sort().join('-');
    return [{ trait: [[cx - LOSANGE, cy], [cx, cy - LOSANGE], [cx + LOSANGE, cy], [cx, cy + LOSANGE]], ferme: true, epais: 0.3, gris: GRIS, plein: 0.92 }, { texte: pair, x: flat ? cx + LOSANGE + 1 : cx - 1.6, y: flat ? cy + 1 : cy + LOSANGE + 1, taille: 2.4, gris: GRIS, angle: flat ? 0 : 90 }];
  };
  return [
    { forme, x: x - colonne * w, y: y - rang * h, cadre: { x: x - DEBORD, y: y - DEBORD, w: w + 2 * DEBORD, h: h + 2 * DEBORD } }, { trait: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], ferme: true, epais: 0.2, gris: PALE },
    ...mark(x, y + h / 2, rang, colonne - 1, false), ...mark(x + w, y + h / 2, rang, colonne + 1, false), ...mark(x + w / 2, y, rang - 1, colonne, true), ...mark(x + w / 2, y + h, rang + 1, colonne, true),
    { texte: code, x: x + 5, y: y + h - 12, taille: 9, gras: true, gris: 0.8 }, { texte: sur, x: x + w, y: y - DEBORD - 3.4, taille: 2.6, gris: GRIS, aligne: 'droite' },
  ];
}
