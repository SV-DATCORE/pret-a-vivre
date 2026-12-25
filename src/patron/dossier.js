// Compose le PDF : une couverture avec les mesures et le métrage, ce qu'il faut couper, le montage, le plan de coupe, puis la feuille à l'échelle 1.
import { NAME, SIGNATURE } from '../config.js';
import { creerPdf, enLignes, largeurDe, lisible } from './pdf.js';
import { codeDe, combien, DEBORD, dessinPiece, pageDe, place, TUILE } from './planche.js';

export const AGENCE = 'https://svdatcore.com';
export const PAPIERS = {
  a4: { label: 'A4', detail: 'Feuilles ordinaires, 21 × 29,7 cm', taille: [210, 297] }, lettre: { label: 'Lettre', detail: 'Feuilles ordinaires, 8,5 × 11 pouces', taille: [215.9, 279.4] },
  grand: { label: 'Grand format', detail: 'D’une pièce, pour un traceur en 90 cm', taille: [210, 297], rouleau: 0.88 },
};
const MARGE = 18, GRIS = 0.42, FILET = 0.78, ENCRE = [0.6, 0.04, 0.1]; // garance de la maison, pour les titres
const PHOTO = { w: 60, h: 80 };
const nombre = (v, digits = 1) => v.toFixed(digits).replace('.', ',').replace(/,0$/, ''), cm = (m) => `${nombre(100 * m)} cm`;

/** Une suite de pages où le texte coule du haut vers le bas. @param {[number, number]} size @param {boolean} photo la première page en garde la place, en haut à droite */
function fluide([w, h], photo) {
  const pages = []; let y = 0;
  const page = () => pages.at(-1), next = () => { pages.push({ items: [], liens: [] }); y = h - MARGE; }, aside = () => (photo && pages.length === 1 && y > h - MARGE - PHOTO.h - 6 ? PHOTO.w + 8 : 0), room = () => w - 2 * MARGE - aside();
  const need = (tall) => { if (y - tall < MARGE + 8) next(); };
  const text = (words, { taille = 3.5, gras = false, gris = 0, retrait = 0, avant = 0, puce = '' } = {}) => {
    y -= avant;
    enLignes(words, taille, room() - retrait, gras).forEach((texte, i) => { need(taille * 1.42); y -= taille * 1.42; if (puce && !i) page().items.push({ texte: puce, x: MARGE + retrait - 2, y, taille, aligne: 'droite', gris: GRIS }); page().items.push({ texte, x: MARGE + retrait, y, taille, gras, gris }); });
  };
  next();
  return {
    pages, next, text, haut: h, large: w - 2 * MARGE,
    /** Reste-t-il cette hauteur sur la page ? @param {number} tall */
    tient: (tall) => y - tall >= MARGE + 8,
    /** Descend au moins jusqu'à cette hauteur. */
    sous(low) { y = Math.min(y, low); },
    titre(words, tall = 24) { need(tall); text(words, { taille: 5.4, gras: true, gris: ENCRE, avant: 6 }); y -= 1.6; page().items.push({ trait: [[MARGE, y], [MARGE + room(), y]], epais: 0.25, gris: FILET }); },
    /** Réserve une hauteur et y dessine. @param {number} tall @param {(x: number, y: number) => object[]} draw */
    bloc(tall, draw) { need(tall); page().items.push(...draw(MARGE, y)); y -= tall; },
    lignes(cells, rows, { taille = 3.2 } = {}) {
      const each = (row, bold, gris) => { const wrapped = row.map((c, i) => enLignes(c, taille, cells[i] - 3, bold)), tall = Math.max(...wrapped.map((l) => l.length)) * taille * 1.38 + 1.6; need(tall); let x = MARGE; wrapped.forEach((lines, i) => { lines.forEach((texte, k) => page().items.push({ texte, x, y: y - taille * (1.2 + 1.38 * k), taille, gras: bold || i === 0, gris })); x += cells[i]; }); y -= tall; page().items.push({ trait: [[MARGE, y], [MARGE + cells.reduce((a, b) => a + b, 0), y]], epais: 0.15, gris: FILET }); };
      const [head, ...body] = rows; y -= 2; each(head, false, GRIS); body.forEach((row) => each(row, false, 0));
    },
  };
}

const TEST = 100; // le carré à mesurer après impression, en millimètres
const carre = (x, y) => [{ trait: [[x, y], [x + TEST, y], [x + TEST, y - TEST], [x, y - TEST]], ferme: true, epais: 0.4 }, { texte: '10 cm × 10 cm', x: x + TEST / 2, y: y - TEST / 2, taille: 6, gras: true, aligne: 'centre' }, { texte: 'À mesurer après impression', x: x + TEST / 2, y: y - 8 - TEST / 2, taille: 3.4, aligne: 'centre', gris: GRIS }];
function couverture(flux, { nom, taille, vetements, metrages, papier, pages, photo }) {
  const { items } = flux.pages[0], right = MARGE + flux.large;
  if (photo) items.push({ image: photo, x: right - PHOTO.w, y: flux.haut - MARGE - PHOTO.h, w: PHOTO.w, h: PHOTO.h });
  flux.text(`${NAME} — patron à l’échelle 1`, { taille: 3.2, gris: GRIS }); flux.text(nom, { taille: 9.5, gras: true, avant: 2 });
  flux.text('Patron indicatif. Il est tiré de la tenue en 3D : cousez une toile d’essai avant de couper votre tissu.', { taille: 3.5, gris: GRIS, avant: 2 });
  flux.text(`Taille : mannequin « ${taille.label} », ${taille.mesures.stature} cm. Poitrine ${taille.mesures.poitrine}, taille ${taille.mesures.taille}, hanches ${taille.mesures.hanches} cm.`, { gras: true, avant: 3 });
  flux.text(!pages ? 'Toutes les pièces sont des bandes droites : elles se tracent sur le tissu, sans rien imprimer d’autre.' : papier.rouleau ? 'Demandez une impression à 100 %, sans mise à l’échelle, sur un rouleau de 90 cm. Mesurez le carré de 10 cm avant de couper.' : `Imprimez à 100 %, « taille réelle », sans ajuster à la page : ${pages} pages de patron, après celles-ci. Mesurez le carré de 10 cm avant de couper.`, { avant: 3 });
  if (pages && !papier.rouleau) flux.text('Coupez chaque page sur son cadre, en bas et à droite, puis collez-la sur la suivante : les losanges de même nom se rejoignent.');
  if (pages) flux.text('Trait plein : coupe, marges comprises. Tirets : couture. Traits courts en travers du bord : crans.', { avant: 1 });
  if (photo) flux.sous(flux.haut - MARGE - PHOTO.h - 4);
  vetements.forEach((v, i) => {
    flux.titre(v.nom, 46);
    flux.text(`Tissu : ${v.tissu}.`, { avant: 1 });
    const own = metrages[i].filter(Boolean), extra = v.motif ? ' Motif à raccorder : comptez 15 % de plus.' : '';
    flux.text(`Métrage : ${own.length ? own.map((m) => `${nombre(m.metres)} m en ${Math.round(100 * m.laize)} cm de large${m.coutures.length ? ` (avec une couture au milieu : ${m.coutures.join(', ').toLowerCase()})` : ''}`).join(', ou ') : 'demandez une laize de 150 cm ou plus'}.${extra}`, { gras: true });
    flux.text(`Mesures du vêtement fini : ${v.mesures.map(([k, m]) => `${k.toLowerCase()} ${nombre(m)}`).join(', ')} cm.`); flux.text(`Fournitures : ${v.fournitures.join(', ')}.`); v.notes.forEach((t) => flux.text(t, { gris: GRIS }));
  });
}
function atelier(flux, vetements) {
  vetements.forEach((v) => {
    if (v.pieces.length) { flux.titre(`${v.nom} : pièces à couper`, 40); flux.lignes([12, 62, 46, flux.large - 120], [['N°', 'Pièce', 'Combien', 'À savoir'], ...v.pieces.map((p) => [String(p.numero), p.nom, combien(p).replace('couper ', ''), [...(p.entoile ? ['à entoiler'] : []), ...p.notes].join(', ')])]); }
    if (v.bandes.length) { flux.titre(`${v.nom} : à tracer sur le tissu`, 40); flux.lignes([62, 18, 48, flux.large - 128], [['Bande', 'Combien', 'Mesures, coutures comprises', 'À savoir'], ...v.bandes.map((b) => [b.nom, String(b.quantite), `${cm(b.long)} × ${cm(b.large)}`, [...(b.tissu === 'principal' ? [] : [b.tissu]), ...(b.entoile ? ['à entoiler'] : []), b.note].filter(Boolean).join(', ')])]); }
    flux.titre(`${v.nom} : montage`, 30); v.etapes.forEach((e, i) => flux.text(e, { retrait: 7, puce: `${i + 1}.`, avant: 0.8 }));
  });
}
/** Le tissu, couché sur la page, avec les pièces posées dessus. */
function plans(flux, vetements, metrages) {
  vetements.forEach((v, i) => {
    const m = metrages[i].find(Boolean);
    if (!m) return;
    const long = Math.max(...m.poses.flatMap((p) => p.tours.flatMap((t) => t.map(([, y]) => y)))), k = Math.min(flux.large / m.metres, 78 / m.laize), [w, h] = [m.metres * k, m.laize * k], lay = (x, y) => ([a, b]) => [x + (long - b) * k, y - 4 - h + a * k];
    flux.titre(`${v.nom} : plan de coupe, ${nombre(m.metres)} m en ${Math.round(100 * m.laize)} cm`, h + 30);
    flux.bloc(h + 10, (x, y) => [{ trait: [[x, y - 4], [x + w, y - 4], [x + w, y - 4 - h], [x, y - 4 - h]], ferme: true, epais: 0.3, gris: FILET, plein: 0.96 }, ...m.poses.flatMap((p) => {
      const paths = p.tours.map((t) => t.map(lay(x, y))), number = v.pieces.find((q) => q.nom === p.nom)?.numero, spot = place(paths[0]), size = Math.min(3.4, spot.large * 0.3, spot.haut * 0.6);
      return [...paths.map((trait) => ({ trait, ferme: true, epais: 0.2, plein: 1 })), ...(number && size > 1.4 ? [{ texte: String(number), x: spot.x, y: spot.y - size * 0.35, taille: size, gras: true, aligne: 'centre' }] : [])];
    }), { texte: 'lisières en haut et en bas, droit-fil dans la longueur ; une seule épaisseur, endroit vers vous', x, y: y - h - 8, taille: 2.6, gris: GRIS }]);
  });
}
/** Où va chaque page, sur une réduction de la feuille. `mesure` : le carré de contrôle tient sur la même page, à côté ou dessous. */
function assemblage(flux, { feuille, pieces, mesure }) {
  const [tw, th] = TUILE, w = feuille.colonnes * tw, h = feuille.rangs * th, full = Math.min(flux.large / w, 190 / h, 0.32), beside = Math.min(full, (flux.large - 10 - TEST) / w), under = Math.min(full, (flux.haut - 2 * MARGE - TEST - 46) / h), k = mesure ? Math.max(beside, under) : full, aside = mesure && beside >= under, tall = Math.max(h * k, aside ? TEST : 0), printed = new Set(feuille.pages.map((p) => codeDe(p, feuille.rangs)));
  flux.titre('Assemblage des pages', tall + 30 + (mesure && !aside ? TEST + 6 : 0));
  flux.bloc(tall + 10, (x, y) => {
    const at = ([a, b]) => [x + a * k, y - 4 - h * k + b * k];
    return [
      ...Array.from({ length: feuille.rangs * feuille.colonnes }, (_, i) => ({ rang: Math.floor(i / feuille.colonnes), colonne: i % feuille.colonnes })).flatMap((t) => { const code = codeDe(t, feuille.rangs), on = printed.has(code), [a, b] = [t.colonne * tw, t.rang * th]; return [{ trait: [[a, b], [a + tw, b], [a + tw, b + th], [a, b + th]].map(at), ferme: true, epais: 0.15, gris: FILET, plein: on ? 1 : 0.92 }, { texte: on ? code : 'vide', x: at([a + tw / 2, 0])[0], y: at([0, b + th / 2])[1] - 1.2, aligne: 'centre', taille: on ? 3.4 : 2.4, gras: on, gris: on ? ENCRE : GRIS }]; }),
      ...(aside ? carre(x + flux.large - TEST, y - 4) : []),
      ...pieces.map((p, i) => ({ trait: p.coupe.map(([a, b]) => at([1000 * (a + feuille.poses[i].dx), 1000 * (b + feuille.poses[i].dy)])), ferme: true, epais: 0.25 })),
    ];
  });
  if (mesure && !aside) flux.bloc(TEST + 6, (x, y) => carre(x, y - 4));
}

/** La signature, seule cliquable sur le nom de l'agence. */
function signer({ items, liens }, [w], numero) {
  const [before, agency] = [SIGNATURE.slice(0, SIGNATURE.indexOf('SV')), SIGNATURE.slice(SIGNATURE.indexOf('SV'))], taille = 3, total = largeurDe(before, taille) + 0.278 * taille + largeurDe(agency, taille, true), x = (w - total) / 2, at = x + total - largeurDe(agency, taille, true);
  items.push({ texte: before, x, y: 9, taille, gris: GRIS }, { texte: agency, x: at, y: 9, taille, gras: true }, { texte: numero, x: w - MARGE, y: 9, taille: 2.8, gris: GRIS, aligne: 'droite' });
  liens.push({ x: at, y: 7.6, w: largeurDe(agency, taille, true), h: 4.4, url: AGENCE });
}

/**
 * Le PDF entier.
 * @param {{ nom: string, taille: { label: string, mesures: Record<string, number> }, vetements: object[], metrages: (object|null)[][], feuille: object|null, papier: string, photo?: { jpeg: Uint8Array, w: number, h: number }|null }} patron `vetements` : pièces numérotées ; `feuille` : rangement des pièces, `null` si tout se trace sur le tissu
 * @returns {Promise<{ blob: Blob, pages: number }>}
 */
export async function composer({ nom, taille, vetements, metrages, feuille, papier, photo = null }) {
  const paper = PAPIERS[papier], title = lisible(nom) || 'Votre création', pdf = creerPdf({ titre: `${title} — patron`, auteur: NAME }), pieces = vetements.flatMap((v) => v.pieces.map((p) => ({ ...p, vetement: v.nom }))), flux = fluide(paper.taille, Boolean(photo));
  couverture(flux, { nom: title, taille, vetements, metrages, papier: paper, pages: feuille?.pages.length ?? 0, photo: photo && pdf.image(photo.jpeg, photo.w, photo.h) });
  // Le carré de contrôle va sur la couverture s'il y tient, sinon près du plan d'assemblage.
  const cover = Boolean(feuille) && !paper.rouleau && flux.tient(TEST + 12);
  if (cover) flux.bloc(TEST + 12, (x, y) => carre(x, y - 10));
  flux.next(); atelier(flux, vetements); plans(flux, vetements, metrages);
  if (feuille && !paper.rouleau) assemblage(flux, { feuille, pieces, mesure: !cover });
  flux.pages.forEach((page, i) => { signer(page, paper.taille, `${i + 1} / ${flux.pages.length}`); pdf.page(paper.taille, page.items, page.liens); });
  if (!feuille) return { blob: await pdf.fini(), pages: pdf.pages };
  const drawn = feuille.hauts.map((_, s) => pieces.flatMap((p, i) => (feuille.poses[i].feuille === s ? dessinPiece(p, p, feuille.poses[i]) : [])));
  if (paper.rouleau) { drawn.forEach((items, s) => { const [w, h] = [1000 * paper.rouleau + 20, 1000 * feuille.hauts[s] + 20], more = s ? 0 : TEST + 10; pdf.page([w, h + more], [{ forme: pdf.forme(w - 20, h - 20, items), x: 10, y: 10, cadre: { x: 0, y: 0, w, h } }, ...(s ? [] : carre(10, h + TEST))]); }); return { blob: await pdf.fini(), pages: pdf.pages }; }
  // Un coin peut dépasser la dernière rangée : la page du dessous le montre dans son débord.
  const forme = pdf.forme(feuille.colonnes * TUILE[0] + DEBORD, feuille.rangs * TUILE[1] + DEBORD, drawn[0]), voisins = new Set(feuille.pages.map((p) => codeDe(p, feuille.rangs)));
  feuille.pages.forEach((p, i) => pdf.page(paper.taille, pageDe(p, { forme, rangs: feuille.rangs, papier: paper.taille, voisins, sur: `${title} · page ${codeDe(p, feuille.rangs)}, ${i + 1} sur ${feuille.pages.length}` })));
  return { blob: await pdf.fini(), pages: pdf.pages };
}
