// De la pièce tracée à la pièce à couper : marges, coins, crans, cols, boutonnages, puis rangement sur le tissu et sur la feuille.
import { describe, expect, it } from 'vitest';
import { colTailleur, MONTANT, PIED, piedDeCol, tombantDeCol } from '../src/patron/cols.js';
import { coupeDe, cransDe, margeDe, parallele } from '../src/patron/marges.js';
import { auPli, boutonne, entiere, filDe, pinceSous, tranche } from '../src/patron/ouvertures.js';
import { bande, cranA, jusqua, pieceA } from '../src/patron/piece.js';
import { feuille, lesDe, metrage, pagesDe, pagesUtiles, placer } from '../src/patron/placement.js';
import { TUILE } from '../src/patron/planche.js';
import { traverses } from '../src/patron/traits.js';
import { tailler } from '../src/patron/vetement.js';
import { aireDe, boiteDe, corps, croise, dedans, mesure, porte } from './patrons.js';

const REGLE = { ourlet: 0.04 }, cm = (path) => path.map((p) => p.map((v) => Math.round(v * 1000) / 10));
/** Un rectangle : ourlet en bas, côté à droite, encolure en haut, pli à gauche. */
const carre = ({ w = 0.2, h = 0.3, gauche = 'pli', penche = 0 } = {}) => [{ role: 'ourlet', points: [[0, 0], [w + penche, 0]] }, { role: 'cote', points: [[w + penche, 0], [w, h]] }, { role: 'encolure', points: [[w, h], [0, h]] }, { role: gauche, points: [[0, h], [0, 0]] }];

describe('marges', () => {
  it('donne à chaque bord sa marge', () => {
    expect(['cote', 'ourlet', 'encolure', 'milieu', 'pli', 'cran'].map((role) => margeDe({ role }, REGLE))).toEqual([0.015, 0.04, 0.01, 0.02, 0, 0.01]);
    expect(margeDe({ role: 'cote' }, { ...REGLE, maille: true })).toBe(0.01); expect(margeDe({ role: 'cote', marge: 0.03 }, REGLE)).toBe(0.03); expect(margeDe({ role: 'couture' }, { ourlet: 0.01, couture: 0.01 })).toBe(0.01);
  });
  it('trace une parallèle à la bonne distance, même autour d’un arc', () => {
    const arc = Array.from({ length: 41 }, (_, k) => { const a = (k / 40) * (Math.PI / 2); return [Math.cos(a), Math.sin(a)]; });
    parallele(arc, 0.015).forEach(([x, y]) => expect(Math.hypot(x, y)).toBeCloseTo(1.015, 4));
  });
  it('ajoute les marges autour d’un rectangle, sans rien ajouter au pli', () => {
    expect(boiteDe(coupeDe(carre(), REGLE)).map((v) => Math.round(v * 1000))).toEqual([0, -40, 215, 310]);
    expect(boiteDe(coupeDe(carre({ gauche: 'milieu' }), REGLE)).map((v) => Math.round(v * 1000))).toEqual([-20, -40, 215, 310]);
  });
  it.each([[0.04], [-0.04]])('un ourlet replié retombe sur les côtés, pente %s', (penche) => {
    const cut = coupeDe(carre({ penche }), REGLE), right = (y) => Math.max(...traverses(cut, y, 1).flat());
    // Sous la ligne de pli, la largeur est la même qu'au-dessus.
    [0.01, 0.02, 0.035].forEach((d) => expect(Math.abs(right(-d) - right(d))).toBeLessThan(0.0006));
  });
  it('coupe les boucles d’un creux serré', () => {
    const creux = [{ role: 'cote', points: [[0, 0], [0.2, 0], [0.2, 0.2]] }, { role: 'epaule', points: [[0.2, 0.2], [0.104, 0.1], [0.1, 0.098], [0.096, 0.1], [0, 0.2]] }, { role: 'couture', points: [[0, 0.2], [0, 0]] }];
    const cut = coupeDe(creux, { ourlet: 0.02, couture: 0.015 }); expect(croise(cut)).toBeNull(); expect(aireDe(cut)).toBeGreaterThan(0.03);
  });
  it('raccorde d’un trait deux bords alignés de marges différentes', () => {
    const bords = [{ role: 'cote', points: [[0, 0], [0.1, 0]] }, { role: 'encolure', points: [[0.1, 0], [0.2, 0]] }, { role: 'cote', points: [[0.2, 0], [0.2, 0.2], [0, 0.2], [0, 0]] }], cut = coupeDe(bords, REGLE);
    expect(croise(cut)).toBeNull(); expect(cm(cut)).toContainEqual([10, -1.5]); expect(cm(cut)).toContainEqual([10, -1]);
  });
  it('trace les crans du bord de la coupe vers la couture', () => {
    const [one, two] = cransDe({ bords: carre(), crans: [{ role: 'cote', at: 0.1, n: 2 }] }, REGLE); expect(cm(one)).toEqual([[20.9, 10], [21.5, 10]]); expect(cm(two)[0][1]).toBe(11);
    expect(cm(cransDe({ bords: carre(), crans: [{ role: 'cote', part: 0.5 }] }, REGLE)[0])[0][1]).toBe(15); expect(cm(cransDe({ bords: carre(), crans: [{ role: 'cote', at: 0.05, fin: true }] }, REGLE)[0])[0][1]).toBe(25);
    expect(cransDe({ bords: carre() }, REGLE)).toEqual([]);
  });
});

describe('pièces', () => {
  it('place un cran à une hauteur, ou aucun si le bord n’y passe pas', () => { expect(jusqua([[0, 0], [0, 1]], 0.4)).toBeCloseTo(0.4); expect(jusqua([[0, 0], [0, 1]], 2)).toBeNull(); expect(cranA(carre(), 'cote', 0.12)[0].at).toBeCloseTo(0.12); expect(cranA(carre(), 'cote', 3)).toEqual([]); expect(cranA(carre(), 'cote', null)).toEqual([]); });
  it('garde le droit-fil dans la pièce', () => {
    const col = auPli(piedDeCol(0.2, 0.015, PIED)), [low, high] = filDe(col, 0.02); expect(dedans(col.flatMap((b) => b.points), low) && dedans(col.flatMap((b) => b.points), high)).toBe(true); expect(filDe(carre())[0][0]).toBeCloseTo(0.1);
  });
  it('rend une pièce au pli prête à imprimer', () => { const p = pieceA('Dos', carre(), { regle: REGLE }); expect([p.pli, p.quantite, p.miroir, p.entoile]).toEqual([true, 1, false, false]); expect(p.boite[0]).toBeCloseTo(0); });
  it('un devant boutonné dépasse du milieu, et sa parementure suit l’encolure une fois repliée', () => {
    const half = [{ role: 'ourlet', points: [[0, 0], [0.2, 0]] }, { role: 'cote', points: [[0.2, 0], [0.2, 0.3]] }, { role: 'encolure', points: [[0.2, 0.3], [0.1, 0.26], [0, 0.24]] }], made = boutonne(half, -0.015), xs = made.flatMap((b) => b.points.map((p) => p[0]));
    expect(Math.min(...xs)).toBeCloseTo(-0.045); expect(made.at(-1).role).toBe('parementure');
    const neck = made.filter((b) => b.role === 'encolure').flatMap((b) => b.points), at = (x) => neck.reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a))[1]; expect(at(-0.045)).toBeCloseTo(at(0.015), 2);
  });
  it('sépare un empiècement et raccourcit une pince', () => {
    const [low, high] = [tranche(carre(), 0.2, false), tranche(carre(), 0.2, true)]; expect(boiteDe(low.flatMap((b) => b.points))[3]).toBeCloseTo(0.2); expect(boiteDe(high.flatMap((b) => b.points))[1]).toBeCloseTo(0.2);
    expect(mesure(low, 'couture')).toBeCloseTo(mesure(high, 'couture')); expect(entiere(carre().slice(0, 3))).toHaveLength(6);
    expect(cm(pinceSous({ points: [[0.05, 0.1], [0.06, 0], [0.07, 0.1]] }, 0.05).points)).toEqual([[5.5, 5], [6, 0], [6.5, 5]]);
  });
});

describe('cols', () => {
  it.each([[0.19, 0.015, PIED], [0.24, 0, MONTANT]])('un pied de col se coud sur une demi-encolure de %s', (demi, croisure, haut) => { const col = piedDeCol(demi, croisure, haut); expect(mesure(col, 'encolure')).toBeCloseTo(demi + croisure, 3); expect(croise(auPli(col).flatMap((b) => b.points.slice(0, -1)))).toBeNull(); });
  it('le tombant se coud sur le pied sans la croisure', () => { expect(mesure(tombantDeCol(0.2), 'couture')).toBeCloseTo(0.2, 3); });
  it('le bord d’un col de tailleur est plus long que son encolure', () => { const col = colTailleur(0.18, () => 0.07, 0.17); expect(mesure(col, 'encolure')).toBeCloseTo(0.18, 3); expect(mesure(col, 'bout')).toBeGreaterThan(0.19); });
  it.each([['blazer', 'elancee'], ['blazer', 'ronde'], ['manteau', 'costaud']])('le col du %s sur %s va avec son devant', (name, id) => {
    const made = tailler(porte(name), corps(id)), piece = (nom) => made.pieces.find((p) => p.nom === nom), [front, facing, back] = ['Devant', 'Parementure', 'Dos'].map(piece), collar = piece('Col');
    expect(mesure(front.bords, 'bord')).toBeCloseTo(mesure(facing.bords, 'bord'), 4); expect(mesure(front.bords, 'epaule')).toBeCloseTo(mesure(back.bords, 'epaule'), 2);
    if (collar) expect(mesure(collar.bords, 'encolure')).toBeCloseTo(mesure(front.bords, 'encolure') + mesure(back.bords, 'encolure'), 2); else expect(mesure(front.bords, 'milieu-col')).toBeGreaterThan(0.06);
  });
});

describe('ouvertures et garnitures', () => {
  it.each(['cigarette', 'large'])('un volant au bas du modèle %s se coupe pour chaque jambe', (name) => {
    const made = tailler(porte(name, { trims: { ourlet: 'volant' } }), corps('elancee')), rim = made.bandes.find((b) => b.nom.startsWith('Volant')), hem = made.mesures.find(([k]) => k === 'Bas de jambe')[1] / 100; expect(rim.quantite).toBe(2); expect(rim.long / hem).toBeGreaterThan(1.7);
    expect(tailler(porte('crayon', { trims: { ourlet: 'volant' } }), corps('elancee')).bandes.find((b) => b.nom.startsWith('Volant')).quantite).toBe(1);
  });
  it.each([['crayon', 'ourlet'], ['large', 'ourlet'], ['blazer', 'poignets'], ['chemise', 'encolure']])('les perles de %s s’achètent aussi', (name, at) => { const list = (trims) => tailler(porte(name, { trims }), corps('elancee')).fournitures.join(); expect(list({ [at]: 'perles' })).toMatch(/perles/i); expect(list({})).not.toMatch(/perles/i); });
  const noms = (made) => made.pieces.map((p) => p.nom);
  it('la chemise a tout ce qu’il lui faut', () => {
    const made = tailler(porte('chemise'), corps('elancee')); expect(noms(made)).toEqual(['Devant', 'Dos', 'Empiècement dos', 'Manche', 'Pied de col', 'Tombant de col', 'Poche']); expect(made.bandes.map((b) => b.nom)).toEqual(['Poignet']);
    const [front, back, yoke, , stand] = made.pieces, neck = 2 * (mesure(front.bords.filter((b) => b.role === 'encolure'), 'encolure') - 0.045) + 2 * mesure([...back.bords, ...yoke.bords], 'encolure');
    expect(Math.abs(2 * mesure(stand.bords, 'encolure') - 0.03 - neck)).toBeLessThan(0.03); expect(noms(tailler(porte('chemise', { poche: false }), corps('elancee')))).not.toContain('Poche');
  });
  it('un homme boutonne à droite, une femme à gauche', () => { const note = (id) => tailler(porte('chemise'), corps(id)).pieces[0].notes[0]; expect(note('elancee')).toMatch(/^boutonnières à droite/); expect(note('costaud')).toMatch(/^boutonnières à gauche/); });
  it('la tunique s’ouvre de côté : deux devants différents et un col décalé', () => { const made = tailler(porte('tunique'), corps('elancee')); expect(noms(made).slice(0, 2)).toEqual(['Devant du dessus', 'Devant du dessous']); expect(made.pieces.find((p) => p.nom === 'Col officier').pli).toBe(false); });
  it('une glissière coupe le milieu en deux', () => {
    const dos = tailler(porte('tee', { trims: { fermeture: 'dos' } }), corps('elancee')), devant = tailler(porte('polo', { trims: { fermeture: 'devant' } }), corps('elancee'));
    expect(dos.pieces.find((p) => p.nom === 'Dos')).toMatchObject({ quantite: 2, miroir: true, pli: false }); expect(devant.pieces[0]).toMatchObject({ quantite: 2, miroir: true }); expect(devant.bandes.map((b) => b.nom)).not.toContain('Patte de boutonnage'); expect(dos.fournitures.join()).toMatch(/fermeture à glissière/);
  });
  it('compte les volants et le nœud en bandes', () => {
    const made = tailler(porte('bustier', { trims: { ourlet: 'volant', noeud: 'dos' } }), corps('elancee')), named = Object.fromEntries(made.bandes.map((b) => [b.nom, b])); expect(named['Volant à l’ourlet'].long).toBeGreaterThan(1.2); expect(named['Pans du nœud'].quantite).toBe(2);
  });
  it('prévient quand un modèle de maille est coupé dans un tissu raide', () => { expect(tailler(porte('tee', { tissu: 'satin' }), corps('elancee')).tissu).toMatch(/pensé pour une maille/); expect(tailler(porte('tee'), corps('elancee')).tissu).toMatch(/extensible/); });
});

describe('rangement', () => {
  const inside = (path) => { const [x0, y0, x1, y1] = boiteDe(path), list = []; for (let x = x0 + 0.004; x < x1; x += 0.012) for (let y = y0 + 0.004; y < y1; y += 0.012) if (dedans(path, [x, y])) list.push([x, y]); return list; };
  const moved = (path, { dx, dy }) => path.map(([x, y]) => [x + dx, y + dy]);
  it.each([['chemise', 'elancee'], ['manteau', 'costaud'], ['traine', 'elancee']])('aucune pièce du modèle %s ne se chevauche', (name, id) => {
    const made = tailler(porte(name), corps(id));
    for (const laize of [1.4, 1.1]) { const found = metrage(made, laize), paths = found.poses.map((p) => p.tours), boxes = paths.map((t) => boiteDe(t.flat())); boxes.forEach(([a, b, c, d]) => { expect(a).toBeGreaterThanOrEqual(-1e-6); expect(b).toBeGreaterThanOrEqual(-1e-6); expect(c).toBeLessThanOrEqual(laize + 1e-6); expect(d).toBeLessThanOrEqual(found.metres + 1e-6); });
      paths.forEach((t, i) => t.forEach((path) => inside(path).forEach((q) => paths.forEach((u, j) => { if (j !== i && q[0] > boxes[j][0] && q[0] < boxes[j][2] && q[1] > boxes[j][1] && q[1] < boxes[j][3]) expect(u.some((other) => dedans(other, q)), `${found.poses[i].nom} sur ${found.poses[j].nom}`).toBe(false); })))); }
    const sheet = feuille(made.pieces, { page: TUILE.map((v) => v / 1000), colonnes: [3, 4, 5, 6, 7] }), laid = made.pieces.map((p, i) => moved(p.coupe, sheet.poses[i]));
    laid.forEach((path, i) => inside(path).forEach((q) => laid.forEach((other, j) => { if (j !== i) expect(dedans(other, q)).toBe(false); })));
    // Tout ce qui est dessiné tombe sur une page imprimée.
    const pages = new Set(sheet.pages.map((p) => `${p.colonne}_${p.rang}`)); laid.flat().forEach(([x, y]) => expect(pages.has(`${Math.floor((x * 1000) / TUILE[0])}_${Math.floor((y * 1000) / TUILE[1])}`)).toBe(true));
  });
  it('coupe en deux une pièce au pli trop large, et refuse ce qui n’entre pas', () => {
    const wide = pieceA('Jupe devant', carre({ w: 0.6, h: 0.5 }), { regle: REGLE }); expect(metrage({ pieces: [wide], bandes: [] }, 1.4).coutures).toEqual([]); expect(metrage({ pieces: [wide], bandes: [] }, 1.1).coutures).toEqual(['Jupe devant']);
    expect(metrage({ pieces: [], bandes: [bande('Volant', 3, 1.2)] }, 1.1)).toBeNull(); expect(metrage({ pieces: [], bandes: [] }, 1.4)).toBeNull(); expect(metrage({ pieces: [], bandes: [bande('Col', 0.4, 0.1, { tissu: 'bord-côte' })] }, 1.4)).toBeNull();
  });
  it('assemble une bande trop longue en plusieurs lés', () => { const list = lesDe({ long: 3, large: 0.1 }, 1.39); expect(list).toHaveLength(3); expect(list.reduce((s, [w]) => s + w, 0) - 2 * 0.03).toBeCloseTo(3); expect(lesDe({ long: 1, large: 0.1 }, 1.39)).toEqual([[1, 0.1]]); });
  it('passe à une autre feuille quand la première est pleine', () => { const square = [[[0, 0], [0.4, 0], [0.4, 0.4], [0, 0.4]]], found = placer([square, square, square], 0.5, { long: 0.9 }); expect(found.hauts).toHaveLength(2); expect(found.poses.map((p) => p.feuille)).toEqual([0, 0, 1]); expect(placer([square], 0.3)).toBeNull(); });
  it('n’imprime pas une page vide', () => { const found = placer([[[[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]]]], 0.6); expect(pagesDe(found, 3, [0.2, 0.2])).toEqual([{ feuille: 0, colonne: 0, rang: 0 }]); });
  it.each([['robe', 'ronde'], ['chemise', 'elancee'], ['traine', 'sablier'], ['trousers', 'costaud'], ['blazer', 'sablier']])('%s sur %s : chaque trait de coupe se lit sur une page gardée', (name, id) => {
    const { pieces } = tailler(porte(name), corps(id)), [w, h] = TUILE.map((v) => v / 1000), sheet = feuille(pieces, { page: [w, h], colonnes: [3, 4, 5] }), extra = 0.004;
    // Une page garde son débord en haut et à gauche ; en bas et à droite, elle est coupée sur son cadre.
    const shown = ([x, y]) => sheet.pages.some(({ colonne, rang }) => x >= colonne * w - extra && x <= (colonne + 1) * w + 1e-9 && y >= rang * h - 1e-9 && y <= (rang + 1) * h + extra);
    const lost = pieces.flatMap((p, i) => { const path = moved(p.coupe, sheet.poses[i]); return path.flatMap((a, k) => { const b = path[(k + 1) % path.length], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.001); return Array.from({ length: n }, (_, j) => [a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]); }); }).filter((p) => !shown(p));
    expect(lost).toEqual([]); expect(sheet.rangs).toBe(1 + Math.max(...sheet.pages.map((p) => p.rang)));
  });
  it('ne garde pas une page pour un coin que sa voisine montre déjà', () => {
    const tile = [0.19, 0.254], page = (colonne, rang) => ({ feuille: 0, colonne, rang }), tip = [[0.02, 0.1], [0.12, 0.1], [0.07, 0.2555]], both = [page(0, 1), page(0, 0)];
    expect(pagesUtiles(both, [{ path: tip, feuille: 0 }], tile)).toEqual([page(0, 0)]); expect(pagesUtiles([page(0, 1)], [{ path: tip, feuille: 0 }], tile)).toEqual([page(0, 1)]);
    expect(pagesUtiles(both, [{ path: tip.map(([x, y]) => [x, y + 0.01]), feuille: 0 }], tile)).toEqual(both); expect(pagesUtiles([page(0, 0), page(1, 0)], [{ path: [[0.188, 0.1], [0.3, 0.1], [0.3, 0.2]], feuille: 0 }], tile)).toEqual([page(1, 0)]);
  });
  it('dit quand une pièce est plus grande que la feuille', () => { expect(() => feuille([pieceA('Cape', carre({ w: 2, h: 0.2 }), { regle: REGLE })], { page: [0.19, 0.254], colonnes: [2, 3] })).toThrow(/plus grande/); });
});
