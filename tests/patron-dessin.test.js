// Le patron d'une tenue dessinée : il sort de la pièce cousue d'après le dessin, sur n'importe quel corps.
import { describe, expect, it } from 'vitest';
import { coudre, moule } from '../src/dessin/couture.js';
import { tailler as couper } from '../src/dessin/fiche.js';
import { modelOf } from '../src/dessin/registre.js';
import { propose } from '../src/dessin/reperes.js';
import { enroll, isWhole } from '../src/garment/models.js';
import { tailler } from '../src/patron/vetement.js';
import { HIGH, maskOf, SHAPES, WIDE } from './dessins.js';
import { geo, read } from './outils.js';
import { corps, croise, mesure, TENUE } from './patrons.js';

const toiles = read('src/assets/toiles.bin'), body = { robe: moule(geo.body.figure), haut: moule(geo.body.figure, geo.bottoms.trousers.position) };
const porter = (name) => {
  const mask = maskOf(SHAPES[name]), fiche = couper({ ...propose(mask, WIDE, HIGH), mask, w: WIDE, h: HIGH }), made = coudre(fiche, { toiles, body: body[fiche.piece] }), type = `dessin-${name}`;
  enroll(type, modelOf({ ...made, fiche, teintes: ['#c4172c'], bas: null }, { feuille: 'feuille' }));
  return { role: 'haut', garment: made.geo, design: { ...TENUE, type, zones: [] }, kind: null, trims: {}, robe: fiche.piece === 'robe' };
};

describe('patron d’une tenue dessinée', () => {
  it.each(Object.keys(SHAPES))('%s : des pièces saines, dont les côtés se cousent', (name) => {
    const worn = porter(name);
    for (const id of ['elancee', 'costaud']) {
      const made = tailler(worn, corps(id)), piece = (nom) => made.pieces.find((p) => p.nom === nom), [front, back] = [piece('Devant'), piece('Dos')];
      made.pieces.forEach((p) => expect(croise(p.coupe), `${name} ${id} ${p.nom}`).toBeNull());
      expect(Math.abs(mesure(front.bords, 'cote') - mesure(back.bords, 'cote'))).toBeLessThan(0.012); expect(made.notes[0]).toMatch(/dos d’un dessin est supposé/);
      // Une robe, ou un bustier, ne s'enfile pas sans s'ouvrir ; un t-shirt, si.
      expect(back.quantite).toBe(name === 'tshirt' ? 1 : 2); expect(made.pieces.some((p) => p.nom.includes('upe'))).toBe(worn.robe); expect(isWhole(worn.design.type)).toBe(worn.robe);
      const neck = front.bords.find((b) => b.role === 'encolure').points, turns = neck.slice(1, -1).map((p, i) => { const [a, b] = [neck[i], neck[i + 2]], d = Math.abs(Math.atan2(p[1] - a[1], p[0] - a[0]) - Math.atan2(b[1] - p[1], b[0] - p[0])); return Math.min(d, 2 * Math.PI - d); });
      expect(turns.filter((t) => t > 0.35).length, `${name} : dents de l’encolure`).toBeLessThan(3);
    }
  });
});
