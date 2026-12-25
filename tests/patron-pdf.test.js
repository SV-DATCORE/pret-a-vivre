// Le PDF du patron : un fichier bien formé, à la bonne taille, lisible par tous les lecteurs.
import { inflateSync } from 'node:zlib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AGENCE, composer, PAPIERS } from '../src/patron/dossier.js';
import { imprimer, preparer, ranger } from '../src/patron/index.js';
import { creerPdf, dessiner, enLignes, largeurDe, lisible } from '../src/patron/pdf.js';
import { codeDe, dessinPiece, pageDe, place, TUILE } from '../src/patron/planche.js';
import { corps, mesure, porte } from './patrons.js';

const POINT = 72 / 25.4, latin = (bytes) => Buffer.from(bytes).toString('latin1');
/** Lit un PDF comme un lecteur : par sa table, objet par objet. */
async function lire(blob) {
  const raw = Buffer.from(await blob.arrayBuffer()), text = latin(raw), start = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(text)[1]), count = Number(/^xref\n0 (\d+)\n/.exec(text.slice(start))[1]), rows = text.slice(start).split('\n').slice(3, 2 + count);
  const objects = rows.map((row, i) => {
    const at = Number(row.slice(0, 10)), head = text.slice(at, text.indexOf('endobj', at)); expect(head.startsWith(`${i + 1} 0 obj\n`)).toBe(true);
    const long = /\/Length (\d+)/.exec(head)?.[1]; if (!long) return { dict: head };
    const from = text.indexOf('stream\n', at) + 7, body = raw.subarray(from, from + Number(long)); expect(text.slice(from + Number(long), from + Number(long) + 11)).toBe('\nendstream\n');
    const dict = text.slice(at, from); return { dict, body: dict.includes('/FlateDecode') ? latin(inflateSync(body)) : latin(body) };
  });
  const pages = /\/Kids \[([^\]]*)\]/.exec(objects.find((o) => o.dict.includes('/Type /Pages')).dict)[1].match(/\d+(?= 0 R)/g).map((k) => { const { dict } = objects[k - 1]; return { dict, box: /MediaBox \[0 0 (\S+) ([^\]]+)\]/.exec(dict).slice(1).map((v) => Number(v) / POINT), body: objects[/\/Contents (\d+)/.exec(dict)[1] - 1].body }; });
  return { text, objects, pages };
}
const mots = (body) => [...body.matchAll(/<([0-9a-f]*)> Tj/g)].map((m) => new TextDecoder('windows-1252').decode(Buffer.from(m[1], 'hex'))).join(' ');
const dossier = async (names, id, papier, options = {}) => { const set = ranger(names.map((n) => preparer(porte(n), corps(id))), papier), { blob, pages } = await imprimer(set, { nom: 'Été à Jacmel', taille: { label: 'Élancée', mesures: { stature: 181, poitrine: 86, taille: 62, hanches: 88 } }, papier, ...options }); return { ...(await lire(blob)), set, count: pages }; };
afterEach(() => vi.unstubAllGlobals());

describe('écriture', () => {
  it('garde les accents, remplace ou retire ce que la police ne connaît pas', () => { expect(lisible('Été d’hiver — œuvre 12\u202f€')).toBe('Été d’hiver — œuvre 12 €'); expect(lisible('Ștefan 🌺 naïf')).toBe('Stefan naïf'); expect(lisible('🌺')).toBe(''); });
  it('mesure et coupe le texte', () => { expect(largeurDe('AV', 10)).toBeCloseTo(13.34); expect(largeurDe('é', 10)).toBeCloseTo(largeurDe('e', 10)); expect(largeurDe('A', 10, true)).toBeCloseTo(7.22); expect(enLignes('un deux trois', 10, largeurDe('un deux', 10) + 0.1)).toEqual(['un deux', 'trois']); expect(enLignes('mot interminable', 10, 30)).toEqual(['mot', 'interminable'].flatMap((w) => (largeurDe(w, 10) > 30 ? enLignes(w, 10, 30) : [w]))); expect(enLignes('mot interminable', 10, 30).join('')).toBe('motinterminable'); });
  it('dessine un trait, un plein, un texte tourné, une image et un morceau de feuille', () => {
    const out = dessiner([{ trait: [[0, 0], [10, 0]], tirets: [3, 1.6] }, { trait: [[0, 0], [1, 0], [1, 1]], ferme: true, plein: 0.5 }, { trait: [[0, 0], [1, 0], [1, 1]], ferme: true, plein: 1, epais: 0.2 }, { texte: 'ab', x: 10, y: 10, taille: 3, angle: 90, aligne: 'centre' }, { image: 'I0', x: 1, y: 2, w: 3, h: 4 }, { forme: 'F1', x: 5, y: 6, cadre: { x: 0, y: 0, w: 7, h: 8 } }]).split('\n');
    expect(out[0]).toMatch(/\[3 1\.6\] 0 d .* 0 0 m 10 0 l S Q$/); expect(out[1]).toMatch(/h f Q$/); expect(out[2]).toMatch(/h B Q$/); expect(out[3]).toMatch(/0 1 -1 0 10 .* Tm <6162> Tj ET$/); expect(out[4]).toBe('q 3 0 0 4 1 2 cm /I0 Do Q'); expect(out[5]).toBe('q 0 0 7 8 re W n 1 0 0 1 5 6 cm /F1 Do Q');
  });
  it('écrit un document que l’imprimante ne rétrécit pas', async () => {
    const pdf = creerPdf({ titre: 'Été', auteur: 'Prêt-à-Vivre' }), photo = pdf.image(Uint8Array.of(255, 216, 255, 217), 2, 1); pdf.page([210, 297], [{ image: photo, x: 0, y: 0, w: 10, h: 5 }], [{ x: 10, y: 20, w: 30, h: 5, url: AGENCE }]);
    const { text, pages, objects } = await lire(await pdf.fini()); expect(text).toContain('/PrintScaling /None'); expect(text).toContain('/Lang (fr)'); expect(text).toContain('/Title <FEFF00c9007400e9>'); expect(pages[0].box.map(Math.round)).toEqual([210, 297]);
    expect(objects.find((o) => o.dict.includes('/DCTDecode')).body).toHaveLength(4); expect(text).toContain(`/URI (${AGENCE})`); expect(pages[0].body.startsWith('2.835 0 0 2.835 0 0 cm') || pages[0].body.startsWith('2.8346')).toBe(true);
  });
  it('se passe de compression si le navigateur n’en a pas', async () => { vi.stubGlobal('CompressionStream', undefined); const pdf = creerPdf({ titre: 'x' }); pdf.page([10, 10], [{ trait: [[0, 0], [1, 1]] }]); const { pages, text } = await lire(await pdf.fini()); expect(text).not.toContain('FlateDecode'); expect(pages[0].body).toContain('0 0 m 1 1 l'); });
});

describe('dossier', () => {
  it('une chemise et une jupe en A4 : mesures, métrage, pièces, montage, puis chaque page de la feuille', async () => {
    const { pages, set, count, text } = await dossier(['chemise', 'crayon'], 'elancee', 'a4'), tiles = set.feuille.pages.length, front = mots(pages[0].body), all = pages.slice(0, -tiles).map((p) => mots(p.body)).join(' ');
    expect(pages).toHaveLength(count); expect(pages.every((p) => Math.abs(p.box[0] - 210) < 0.01 && Math.abs(p.box[1] - 297) < 0.01)).toBe(true);
    expect(front).toMatch(/Été à Jacmel/); expect(front).toMatch(/Patron indicatif/); expect(front).toMatch(/Poitrine 86, taille 62, hanches 88 cm/); expect(front).toMatch(/Métrage : 1,5 m en 140 cm/); expect(front).toContain(`${tiles} pages de patron`);
    for (const words of ['Tombant de col', 'Panneau milieu dos', 'Poignet', 'plan de coupe', 'Assemblage des pages', '10 cm × 10 cm']) expect(all).toContain(words);
    expect(pages.slice(0, -tiles).every((p) => mots(p.body).includes('Powered by SV DATCORE') && p.dict.includes('/Annots'))).toBe(true); expect(text.match(/\/URI \(https:\/\/svdatcore\.com\)/g)).toHaveLength(pages.length - tiles);
    // La feuille n'est écrite qu'une fois ; chaque page en montre son morceau.
    expect(text.match(/\/Subtype \/Form/g)).toHaveLength(1); expect(new Set(pages.slice(-tiles).map((p) => /page (\w+), \d+ sur \d+/.exec(mots(p.body))[1])).size).toBe(tiles);
  });
  it('le carré de contrôle fait dix centimètres', async () => {
    const { pages } = await dossier(['tee'], 'elancee', 'lettre'), body = pages.map((p) => p.body).find((b) => mots(b).includes('10 cm × 10 cm')); expect(pages[0].box.map((v) => Math.round(10 * v) / 10)).toEqual([215.9, 279.4]);
    const scale = Number(/^(\S+) 0 0/.exec(body)[1]) * (25.4 / 72); expect(Math.abs(scale - 1)).toBeLessThan(2e-4);
    expect([...body.matchAll(/(\S+) (\S+) m (\S+) (\S+) l (\S+) (\S+) l \S+ \S+ l h/g)].map((m) => m.slice(1).map(Number)).some(([x0, y0, x1, y1, , y2]) => Math.abs(x1 - x0 - 100) < 1e-6 && y0 === y1 && Math.abs(y1 - y2 - 100) < 1e-6)).toBe(true);
  });
  it.each([[['tee'], 'elancee'], [['chemise', 'crayon'], 'elancee'], [['chemise', 'trousers'], 'costaud'], [['chemise', 'traine', 'blazer'], 'sablier']])('le carré de contrôle de %s sur %s partage une page', async (names, id) => {
    for (const papier of ['a4', 'lettre']) { const { pages } = await dossier(names, id, papier), found = pages.map((p) => mots(p.body)).filter((words) => words.includes('10 cm × 10 cm')); expect(found).toHaveLength(1); expect(found[0]).toMatch(/Métrage|Assemblage/); }
  });
  it.each([['cigarette', 'elancee'], ['blazer', 'elance'], ['raglan', 'athletique'], ['shorts', 'ronde'], ['robe', 'ronde']])('la feuille de %s sur %s ne rogne aucun trait', async (name, id) => {
    const { set, text } = await dossier([name], id, 'a4'), [, w, high] = /\/Subtype \/Form \/BBox \[0 0 (\S+) ([^\]]+)\]/.exec(text).map(Number), points = set.vetements.flatMap((v) => v.pieces).flatMap((p, i) => p.coupe.map(([x, y]) => [1000 * (x + set.feuille.poses[i].dx), 1000 * (y + set.feuille.poses[i].dy)]));
    expect(points.filter(([x, y]) => x < 0 || y < 0 || x > w || y > high)).toEqual([]);
  });
  it('un nom sans espace se coupe au lieu de déborder', () => { const lines = enLignes('W'.repeat(60), 9.5, 90, true); expect(lines.length).toBeGreaterThan(1); expect(lines.join('')).toBe('W'.repeat(60)); expect(Math.max(...lines.map((l) => largeurDe(l, 9.5, true)))).toBeLessThanOrEqual(90); expect(enLignes('Été à Jacmel', 9.5, 200, true)).toEqual(['Été à Jacmel']); });
  it('en grand format, chaque feuille est d’une pièce et porte le carré', async () => {
    const { pages, set } = await dossier(['trousers', 'blazer'], 'costaud', 'grand'), rolls = pages.filter((p) => p.box[0] > 500); expect(rolls).toHaveLength(set.feuille.hauts.length); expect(rolls[0].box[0]).toBeCloseTo(1000 * PAPIERS.grand.rouleau + 20, 1); expect(rolls.every((p) => p.box[1] < 5080)).toBe(true); expect(mots(rolls[0].body)).toContain('10 cm × 10 cm'); expect(mots(pages[0].body)).toContain('rouleau de 90 cm');
  });
  it('une jupe plissée se trace sur le tissu : aucune page de patron', async () => { const { pages, set } = await dossier(['plissee'], 'elancee', 'a4'); expect(set.feuille).toBeNull(); expect(mots(pages[0].body)).toContain('elles se tracent sur le tissu'); expect(pages.map((p) => mots(p.body)).join()).not.toContain('Assemblage'); });
  it('garde la place de la photo, et donne un nom à une création qui n’en a pas', async () => {
    const { pages, text } = await dossier(['tee'], 'elancee', 'a4', { nom: '🌺', photo: { jpeg: Uint8Array.of(255, 216, 255, 217), w: 600, h: 800 } }); expect(mots(pages[0].body)).toContain('Votre création'); expect(pages[0].body).toMatch(/q 60 0 0 80 132 199 cm \/I0 Do Q/); expect(text).toContain('/Width 600');
  });
  it('dit de raccorder un motif et prévient quand aucune laize ne suffit', async () => {
    const v = preparer(porte('tee', { motif: 'rayures' }), corps('elancee')), set = ranger([{ ...v, motif: true, metrages: [null] }], 'a4'), { blob } = await composer({ ...set, metrages: [[null]], nom: 'x', taille: { label: 'x', mesures: {} }, papier: 'a4' }), { pages } = await lire(blob); expect(mots(pages[0].body)).toMatch(/laize de 150 cm ou plus/); expect(mots(pages[0].body)).toMatch(/15 % de plus/);
  });
});

describe('planche', () => {
  it('nomme les pages comme on les lit', () => { expect([codeDe({ rang: 2, colonne: 0 }, 3), codeDe({ rang: 0, colonne: 2 }, 3)]).toEqual(['A1', 'C3']); expect(codeDe({ rang: 0, colonne: 0 }, 28)).toBe('AB1'); });
  it('écrit sur chaque pièce son nom, sa quantité et son numéro, à l’intérieur de la coupe', () => {
    const made = preparer(porte('chemise'), corps('elancee')); made.pieces.forEach((p, i) => { const items = dessinPiece(p, { numero: i + 1, vetement: 'Chemise' }, { dx: 0, dy: 0 }), words = items.filter((it) => it.texte).map((it) => it.texte).join(' '); expect(words).toContain(`${i + 1}. ${p.nom}`); expect(words).toContain(`couper ${p.quantite}`); if (mesure(p.bords, 'pli') > 0.0601) expect(words).toContain('pli du tissu'); const spot = place(p.coupe); expect(spot.large).toBeGreaterThan(0.02); });
  });
  it('deux pages voisines portent le même losange', () => {
    const voisins = new Set(['A1', 'A2']), draw = (colonne) => pageDe({ rang: 0, colonne }, { forme: 'F0', rangs: 1, papier: [210, 297], voisins, sur: 'x' }), marks = (list) => list.filter((it) => it.texte === 'A1-A2'); expect(marks(draw(0))).toHaveLength(1); expect(marks(draw(1))).toHaveLength(1);
    // Le même point de la feuille tombe sur le bord droit de l'une et le bord gauche de l'autre.
    const [a, b] = [draw(0)[0], draw(1)[0]]; expect(TUILE[0] + a.x - 10).toBeCloseTo(TUILE[0]); expect(TUILE[0] + b.x - 10).toBeCloseTo(0);
  });
});
