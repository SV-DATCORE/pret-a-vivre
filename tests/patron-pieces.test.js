// Le patron de chaque pièce du vestiaire : ce qui se coud ensemble doit mesurer pareil, dans toutes les coupes et sur plusieurs corps.
import { describe, expect, it } from 'vitest';
import { aPlat, basAPlat } from '../src/patron/aplat.js';
import { tracerHaut } from '../src/patron/haut.js';
import { tracerJupe } from '../src/patron/jupe.js';
import { estCorsage, tracerPanneaux } from '../src/patron/panneaux.js';
import { tracerPantalon } from '../src/patron/pantalon.js';
import { tailler } from '../src/patron/vetement.js';
import { aireDe, boiteDe, corps, croise, dedans, mesure, porte } from './patrons.js';

const HAUTS = ['tee', 'polo', 'maillot', 'chemise', 'tunique', 'chemisier', 'blouse', 'raglan'], JUPES = ['crayon', 'godets', 'sirene', 'asymetrique', 'traine'], VESTES = ['blazer', 'manteau'];
const TOUT = [...HAUTS, 'bustier', 'robe', 'trousers', 'shorts', 'cigarette', 'large', 'combinaison', ...JUPES, 'plissee', 'etages', ...VESTES];
const plat = (worn, id = 'elancee') => aPlat({ source: worn.garment, type: worn.design.type, design: worn.design, ...corps(id) });
const near = (a, b, gap = 0.004) => expect(Math.abs(a - b), `${(a * 100).toFixed(1)} et ${(b * 100).toFixed(1)} cm`).toBeLessThan(gap);

describe('hauts', () => {
  const cases = HAUTS.flatMap((name) => [[name, 'droite', 'elancee'], [name, 'cintree', 'elancee'], [name, 'ample', 'elancee']]).concat([['chemise', 'cintree', 'ronde'], ['polo', 'droite', 'costaud'], ['raglan', 'ample', 'sablier'], ['blazer', 'droite', 'muscle'], ['manteau', 'droite', 'ronde'], ['blazer', 'droite', 'elancee']]);
  it.each(cases)('%s, coupe %s, sur %s : les coutures tombent juste', (name, coupe, id) => {
    const { devant, dos, manche } = tracerHaut(plat(porte(name, { coupe }), id), { maille: name === 'tee' }), hole = mesure(devant.bords, 'emmanchure') + mesure(dos.bords, 'emmanchure'), cap = mesure(manche.bords, 'tete-devant', 'tete-dos');
    near(mesure(devant.bords, 'cote'), mesure(dos.bords, 'cote')); near(mesure(devant.bords, 'epaule'), mesure(dos.bords, 'epaule'));
    // La tête de manche a un peu d'aisance, jamais moins que l'emmanchure.
    expect(cap / hole).toBeGreaterThan(0.995); expect(cap / hole).toBeLessThan(1.05);
    const [left, right] = manche.bords.filter((b) => b.role === 'dessous').map((b) => mesure([b], 'dessous')); near(left, right);
  });
  it('une coupe cintrée retire la même taille par les côtés et les pinces', () => {
    const wide = (coupe) => { const { devant, taille } = tracerHaut(plat(porte('chemise', { coupe })), { maille: false }), side = devant.bords.find((b) => b.role === 'cote').points, at = side.reduce((a, b) => (Math.abs(b[1] - taille) < Math.abs(a[1] - taille) ? b : a))[0]; const cut = devant.pinces.reduce((s, { points }) => { const xs = points.filter((p) => Math.abs(p[1] - taille) < 0.012).map((p) => p[0]); return s + Math.max(...xs) - Math.min(...xs); }, 0); return { at, cut }; };
    const straight = wide('droite'), fitted = wide('cintree');
    expect(straight.cut).toBe(0); expect(fitted.cut).toBeGreaterThan(0.01); expect((fitted.at - fitted.cut) / straight.at).toBeGreaterThan(0.76); expect((fitted.at - fitted.cut) / straight.at).toBeLessThan(0.88);
  });
  it('allonge comme l’établi', () => {
    const tall = (retouches) => { const { dos } = tracerHaut(plat(porte('tee', { retouches: { haut: retouches } })), { maille: true }), [, a, , b] = boiteDe(dos.bords.flatMap((s) => s.points)); return b - a; };
    near(tall({ long: 0.1 }) - tall({}), 0.1, 0.006);
  });
});

describe('panneaux', () => {
  it.each([...JUPES, 'bustier', 'robe'].flatMap((name) => [[name, 'elancee'], [name, 'costaud']]))('%s sur %s : chaque couture a la même longueur des deux côtés', (name, id) => {
    const piece = plat(porte(name), id), low = JUPES.includes(name), { pieces, ordre, tour } = tracerPanneaux(piece, { profond: low, panneaux: piece.panneaux.filter((p) => low || estCorsage(p)) }), seams = new Map();
    pieces.forEach((p) => p.bords.filter((b) => b.couture).forEach((b) => seams.set(b.couture, [...(seams.get(b.couture) ?? []), mesure([b], b.role)])));
    // Un corsage moulé garde un peu d'embu sur la poitrine.
    for (const lengths of seams.values()) expect(Math.max(...lengths) / Math.min(...lengths)).toBeLessThan(low ? 1.01 : 1.09);
    expect(ordre).toHaveLength(pieces.reduce((s, p) => s + p.quantite, 0)); expect(tour).toBeGreaterThan(0.6); expect(tour).toBeLessThan(1.35);
  });
  it('ne trace qu’une fois les panneaux pareils', () => {
    const drawn = (name) => tracerPanneaux(plat(porte(name)), { profond: true }).pieces.map((p) => [p.quantite, p.miroir]);
    expect(drawn('godets')).toEqual([[9, false]]); expect(drawn('sirene')).toEqual([[7, false]]); expect(drawn('crayon')).toEqual([[2, true], [3, false]]); expect(drawn('asymetrique')).toHaveLength(7); expect(drawn('traine')).toHaveLength(4);
  });
});

describe('pantalons', () => {
  const bas = (name, id) => { const worn = porte(name); return tracerPantalon(['trousers', 'shorts'].includes(name) ? basAPlat({ part: worn.garment, ...corps(id) }) : plat(worn, id)); };
  it.each([['trousers', 'elancee'], ['trousers', 'costaud'], ['shorts', 'ronde'], ['cigarette', 'sablier'], ['large', 'elancee']])('%s sur %s : devant et dos se correspondent', (name, id) => {
    const { devant, dos, taille } = bas(name, id);
    near(mesure(devant.bords, 'cote'), mesure(dos.bords, 'cote'), 0.012); near(mesure(devant.bords, 'entrejambe'), mesure(dos.bords, 'entrejambe'), 0.012);
    expect(mesure(dos.bords, 'fourche')).toBeGreaterThan(mesure(devant.bords, 'fourche')); expect(dos.pinces).toHaveLength(1); expect(devant.pinces).toHaveLength(0);
    expect(taille).toBeGreaterThan(0.7); expect(taille).toBeLessThan(1.25);
  });
});

describe('robe', () => {
  it.each([['droite', 'elancee'], ['ample', 'elancee'], ['cintree', 'elancee'], ['droite', 'ronde'], ['droite', 'costaud']])('coupe %s sur %s : la jupe entre dans la taille', (coupe, id) => {
    const piece = plat(porte('robe', { coupe }), id), cut = tracerPanneaux(piece, { panneaux: piece.panneaux.filter(estCorsage) }).pieces.reduce((s, p) => s + p.quantite * mesure(p.bords, 'ourlet'), 0), made = tracerJupe(piece, cut), waist = made.pieces.reduce((s, p) => s + (p.pli ? 2 : p.quantite) * mesure(p.bords, 'taille'), 0);
    near(waist, cut, 0.006); expect(made.long).toBeGreaterThan(0.6); expect(made.long).toBeLessThan(0.72);
    if (made.genre === 'panneaux') { const [a, b] = made.pieces[0].bords.filter((s) => s.role === 'couture'); near(mesure([a], 'couture'), made.long); near(mesure([b], 'couture'), made.long); expect(made.pieces[0].quantite % 2).toBe(1); }
  });
});

describe('vêtements prêts à couper', () => {
  it.each(TOUT.flatMap((name) => [[name, 'elancee'], [name, name === 'traine' ? 'sablier' : 'costaud']]))('%s sur %s : chaque pièce est saine', (name, id) => {
    const made = tailler(porte(name), corps(id));
    expect(made.pieces.length + made.bandes.length).toBeGreaterThan(0); expect(made.etapes.length).toBeGreaterThan(3); expect(made.fournitures[0]).toBe('fil assorti');
    made.mesures.forEach(([label, v]) => { expect(label).toMatch(/^[A-Z]/); expect(v).toBeGreaterThan(5); expect(v).toBeLessThan(640); });
    made.bandes.forEach((b) => { expect(b.long).toBeGreaterThan(0.05); expect(b.large).toBeGreaterThan(0.03); });
    for (const p of made.pieces) {
      const outline = p.bords.flatMap((b) => b.points.slice(0, -1)), where = `${name} ${p.nom}`;
      // Le tour est fermé, dans le bon sens, et la coupe l'entoure sans se croiser.
      p.bords.forEach((b, i) => { const [x, y] = b.points.at(-1), [u, v] = p.bords[(i + 1) % p.bords.length].points[0]; expect(Math.hypot(x - u, y - v), `${where} ${b.role}`).toBeLessThan(0.0015); });
      expect(aireDe(outline), where).toBeGreaterThan(0); expect(aireDe(p.coupe), where).toBeGreaterThan(aireDe(outline)); expect(croise(p.coupe), where).toBeNull();
      expect(p.coupe.flat().every(Number.isFinite)).toBe(true);
      outline.filter((_, i) => i % 5 === 0).filter(([x]) => !p.pli || x > 0.002).forEach((q) => expect(dedans(p.coupe, q) || Math.min(...p.coupe.map((c, i) => { const d = p.coupe[(i + 1) % p.coupe.length], l = Math.hypot(d[0] - c[0], d[1] - c[1]) || 1, t = Math.max(0, Math.min(1, ((q[0] - c[0]) * (d[0] - c[0]) + (q[1] - c[1]) * (d[1] - c[1])) / l ** 2)); return Math.hypot(q[0] - c[0] - t * (d[0] - c[0]), q[1] - c[1] - t * (d[1] - c[1])); })) < 0.002, `${where} ${q}`).toBe(true));
      p.pinces.forEach((d) => d.points.forEach((q) => expect(q.every(Number.isFinite)).toBe(true)));
      if (p.pli) expect(Math.abs(p.boite[0]), where).toBeLessThan(0.002);
    }
  });
});
