// La table lumineuse : pièces posées sur le dessin, trait de coupe, envol et déroulé.
import { describe, expect, it } from 'vitest';
import { coudre, moule } from '../src/dessin/couture.js';
import { tailler } from '../src/dessin/fiche.js';
import { propose } from '../src/dessin/reperes.js';
import { REGION } from '../src/garment/atlas.js';
import { along, bordee, coupee, FEUILLE, lengthOf, partsOf, posee, VERRE, zoneOf } from '../src/lumineuse/contours.js';
import { boucle, geste, moment, MOTS, SONS, TEMPS } from '../src/lumineuse/deroule.js';
import { createEnvol, guides } from '../src/lumineuse/envol.js';
import { coutures, lacet } from '../src/lumineuse/lacage.js';
import { HIGH, maskOf, SHAPES, WIDE } from './dessins.js';
import { bytes, geo, read } from './outils.js';

/** L'en-tête d'un fichier .glb : ses pièces, ses matières et les gestes que Blender y a rangés. */
const glb = (path) => { const b = Buffer.from(bytes(path)); return { size: b.length, json: JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))) }; };
const toiles = read('src/assets/toiles.bin'), body = { robe: moule(geo.body.figure), haut: moule(geo.body.figure, geo.bottoms.trousers.position) };
const laid = (name) => {
  const mask = maskOf(SHAPES[name]), fiche = tailler({ ...propose(mask, WIDE, HIGH), mask, w: WIDE, h: HIGH }), made = coudre(fiche, { toiles, body: body[fiche.piece] });
  const parts = partsOf(made.geo.uv, made.patron.layout), brut = { ...made.plat, k: fiche.dessin.k }, plat = { ...brut, at: bordee(brut, { parts, uv: made.geo.uv }, { mask, w: WIDE }) }, put = posee(plat);
  return { mask, fiche, made, plat, parts, put, cut: coupee({ flat: put.flat, index: made.geo.index, parts }, put.sheet, { mask, w: WIDE, from: put.from }) };
};
const inside = ([x, y], line) => line.reduce((odd, [ax, ay], i) => { const [bx, by] = line.at(i - 1); return (ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !odd : odd; }, false);
const cases = Object.fromEntries(Object.keys(SHAPES).map((name) => [name, laid(name)]));

describe.each(Object.entries(cases))('« %s » sur la table', (name, { mask, fiche, made, plat, parts, put, cut }) => {
  it('tient sur le papier, au milieu, avec de l’air autour', () => {
    const { flat, sheet, scale } = put, xs = flat.filter((_, i) => i % 2 === 0), ys = flat.filter((_, i) => i % 2);
    expect(flat.every(Number.isFinite)).toBe(true); expect(scale).toBeLessThanOrEqual(1); expect(scale).toBeGreaterThan(0.6);
    expect(sheet.w).toBeLessThanOrEqual(FEUILLE.w + 1e-9); expect(sheet.h).toBeLessThanOrEqual(FEUILLE.h + 1e-9);
    expect(Math.max(...xs)).toBeCloseTo(sheet.w / 2 - FEUILLE.air, 5); expect(Math.min(...ys)).toBeCloseTo(FEUILLE.air - sheet.h / 2, 5);
  });
  it('suit la silhouette dessinée', () => {
    // Chaque case du dessin, reportée sur le papier, est dedans quand le contour l'entoure.
    const { from, sheet } = put; let both = 0, any = 0;
    for (let y = 2; y < HIGH; y += 5) for (let x = 2; x < WIDE; x += 5) {
      const p = [((x + 0.5 - from[0]) / from[2] - 0.5) * sheet.w, (0.5 - (y + 0.5 - from[1]) / from[3]) * sheet.h], a = mask[y * WIDE + x] === 1, b = inside(p, cut.outline);
      both += a && b; any += a || b;
    }
    expect(both / any).toBeGreaterThan(0.95);
  });
  it('prend chaque manche dessinée jusqu’au poignet', () => {
    const { bras } = fiche.dessin; if (!bras) return;
    for (const [side, region] of [['gauche', REGION.sleeveR], ['droite', REGION.sleeveL]]) {
      const { tip, cuff } = bras[side], long = Math.hypot(cuff[0] - tip[0], cuff[1] - tip[1]), far = [...parts].flatMap((p, i) => (p === region ? [((plat.at[2 * i] - tip[0]) * (cuff[0] - tip[0]) + (plat.at[2 * i + 1] - tip[1]) * (cuff[1] - tip[1])) / long ** 2] : []));
      expect(far.length).toBeGreaterThan(50); expect(Math.max(...far)).toBeGreaterThan(0.98); expect(Math.min(...far)).toBeLessThan(0.1);
    }
  });
  it('teint chaque manche de tout son dessin, d’un bord à l’autre et jusqu’au poignet', () => {
    const { bras } = fiche.dessin, { front, turned } = made.spots; if (!bras) return;
    for (const [side, region] of [['gauche', REGION.sleeveR], ['droite', REGION.sleeveL]]) {
      const { tip, cuff, half } = bras[side], long = Math.hypot(cuff[0] - tip[0], cuff[1] - tip[1]), [dx, dy] = [(cuff[0] - tip[0]) / long, (cuff[1] - tip[1]) / long], own = Array.from(turned, (_, i) => i).filter((i) => parts[i] === region).map((i) => [front[2 * i] - tip[0], front[2 * i + 1] - tip[1]]);
      const along = own.map(([x, y]) => (x * dx + y * dy) / long), low = own.filter((_, i) => along[i] > 0.85).map(([x, y]) => x * dy - y * dx), wide = Math.max(...low) - Math.min(...low);
      expect(Math.max(...along)).toBeGreaterThan(0.98); expect(wide).toBeGreaterThan(1.7 * half.at(-1) * 0.965);
    }
  });
  it('donne un trait fermé, à pas égaux, qui part de l’ourlet et monte par la gauche', () => {
    const { outline, length } = cut, steps = outline.map((p, i) => Math.hypot(p[0] - outline.at(i - 1)[0], p[1] - outline.at(i - 1)[1]));
    expect(Math.max(...steps)).toBeLessThan(0.02); expect(length).toBeCloseTo(lengthOf(outline, true), 6); expect(length).toBeGreaterThan(1.5); expect(length).toBeLessThan(8);
    expect(outline[0][0]).toBeLessThan(0); expect(outline[0][1]).toBeLessThan(-0.6 * (put.sheet.h / 2 - FEUILLE.air));
    expect(outline[Math.round(outline.length * 0.06)][1]).toBeGreaterThan(outline[0][1]);
  });
  it('sépare chaque manche et la jupe du buste', () => {
    const zones = new Set([...parts].map(zoneOf)), named = cut.seams.map((s) => s.zone);
    expect(named).toEqual(['mancheG', 'mancheD', 'jupe'].filter((_, k) => zones.has(k + 1)));
    cut.seams.forEach(({ line }) => { expect(lengthOf(line)).toBeGreaterThan(0.05); line.forEach((p) => expect(inside(p, cut.outline)).toBe(true)); });
  });
  it('pose chaque manche bord à bord avec le buste', () => {
    const { simIndex } = made.geo, trunk = new Map(); parts.forEach((p, i) => { if (p === REGION.front || p === REGION.back) trunk.set(simIndex[i], i); });
    const gaps = [...parts].flatMap((p, i) => ((p === REGION.sleeveL || p === REGION.sleeveR) && trunk.has(simIndex[i]) ? [Math.hypot(plat.at[2 * i] - plat.at[2 * trunk.get(simIndex[i])], plat.at[2 * i + 1] - plat.at[2 * trunk.get(simIndex[i]) + 1])] : []));
    if (gaps.length) expect(Math.max(...gaps)).toBeLessThan(0.6);
  });
  it('descend jusqu’au bord dessiné, à l’ourlet et aux poignets', () => {
    // Sous chaque bas de pièce, il ne reste presque rien du dessin.
    const { bras } = fiche.dessin, left = (dir, group) => {
      const own = [...parts].flatMap((p, i) => (group.includes(p) ? [[plat.at[2 * i], plat.at[2 * i + 1]]] : [])), end = Math.max(...own.map(([x, y]) => x * dir[0] + y * dir[1])), rest = own.filter(([x, y]) => x * dir[0] + y * dir[1] > end - 6);
      const [mx, my] = [0, 1].map((k) => rest.reduce((s, p) => s + p[k], 0) / rest.length); let n = 0;
      while (n < 60 && mask[Math.round(my + dir[1] * n) * WIDE + Math.round(mx + dir[0] * n)]) n++;
      return n * plat.k;
    };
    expect(left([0, 1], [REGION.front, REGION.skirt])).toBeLessThan(0.02);
    if (bras) for (const [side, region] of [['gauche', REGION.sleeveR], ['droite', REGION.sleeveL]]) { const { tip, cuff } = bras[side], l = Math.hypot(cuff[0] - tip[0], cuff[1] - tip[1]); expect(left([(cuff[0] - tip[0]) / l, (cuff[1] - tip[1]) / l], [region])).toBeLessThan(0.02); }
  });
  it('garde le relief de la tenue : ce qui est devant reste dessus, le revers dessous', () => {
    const { simIndex, position, offset } = made.geo, { relief } = plat; expect(relief).toHaveLength(parts.length); expect(Math.min(...relief)).toBeGreaterThanOrEqual(0); expect(Math.max(...relief)).toBeLessThanOrEqual(1);
    const mean = (part) => { const own = [...relief].filter((_, i) => parts[i] === part); return own.reduce((a, b) => a + b, 0) / own.length; };
    expect(mean(REGION.front)).toBeGreaterThan(mean(REGION.back) + 0.2);
    const outer = new Map(); [...parts].forEach((p, i) => { if (!offset[i]) outer.set(`${simIndex[i]} ${p}`, i); });
    [...parts].forEach((p, i) => { const j = outer.get(`${simIndex[i]} ${p}`); if (offset[i] && j !== undefined) expect((relief[j] - relief[i]) * (plat.dessous[i] ? -1 : 1)).toBeGreaterThanOrEqual(-1e-6); });
    expect(position.length).toBeGreaterThan(0);
  });
  it('glisse le dos sous le devant, et le revers des ourlets avec leur pièce', () => {
    expect(plat.dessous).toHaveLength(parts.length); expect(put.flat).toHaveLength(2 * parts.length);
    [...parts].forEach((part, i) => { if (part === REGION.front) expect(plat.dessous[i]).toBe(0); if (part === REGION.back) expect(plat.dessous[i]).toBe(1); });
  });
});

describe('trait', () => {
  const square = [[0, 0], [0, 1], [1, 1], [1, 0]];
  it('se parcourt d’un bout à l’autre, ou en boucle', () => {
    expect(along(square, 0).at).toEqual([0, 0]); expect(along(square, 1).at[0]).toBeCloseTo(1, 4); expect(along(square, 1).at[1]).toBeCloseTo(0, 4);
    expect(along(square, 0.875, true).at[0]).toBeCloseTo(0.5, 6); expect(along(square, 0.125, true).at).toEqual([0, 0.5]);
    expect(Math.hypot(...along(square, 0.3).way)).toBeCloseTo(1, 6);
  });
  it('réduit un dessin trop étiré pour la table', () => {
    const { scale, sheet, from } = posee({ at: Float32Array.of(0, 0, 100, 0, 50, 400), k: 0.01 });
    expect(scale).toBeCloseTo((FEUILLE.h - 2 * FEUILLE.air) / 4, 6); expect(sheet.h).toBeCloseTo(FEUILLE.h, 6); expect(from[1]).toBeLessThan(0);
  });
  it('ne trouve rien à couper là où il n’y a pas de tissu', () => { expect(coupee({ flat: new Float32Array(0), index: [], parts: new Uint8Array(0) }, { w: 0.3, h: 0.3 })).toMatchObject({ outline: [], seams: [], length: 0 }); });
});

describe.each(Object.entries(cases))('envol de « %s »', (name, { made, plat, parts, put }) => {
  const { position, normal, simIndex, uv, index } = made.geo, spread = (list) => Float32Array.from([...simIndex].flatMap((s) => [...list.subarray(3 * s, 3 * s + 3)])), worn = spread(position), faces = spread(normal), present = [...new Set(parts)];
  const centers = Object.fromEntries(made.patron.layout.pieces.map(({ id, center }) => [id, center])), flight = createEnvol({ flat: put.flat, dessous: plat.dessous, relief: plat.relief, parts, uv, centers, scale: put.scale, position: worn });
  const tilt = 14 * Math.PI / 180, table = { at: [0, 0.8, 2], right: [1, 0, 0], up: [0, Math.sin(tilt), -Math.cos(tilt)] }, all = (vole, ouvre, ferme) => Object.fromEntries(present.map((p) => [p, { vole, ouvre, ferme }]));
  const at = (moment) => { const P = worn.slice(), N = faces.slice(); flight.bend(P, N, { table, time: 1, gap: 0, ...moment }); return { P, N }; };
  const edge = (P, a, b) => Math.hypot(P[3 * a] - P[3 * b], P[3 * a + 1] - P[3 * b + 1], P[3 * a + 2] - P[3 * b + 2]);
  const ratios = (P, Q) => { const out = []; for (let t = 0; t < index.length; t += 30) { const [a, b] = [index[t], index[t + 1]], l = edge(Q, a, b); if (l > 0.004) out.push(edge(P, a, b) / l); } return out.sort((x, y) => x - y); };

  it('commence à plat sur le verre, endroit dessus', () => {
    const { P, N } = at({ pieces: all(0, 0, 0) });
    parts.forEach((_, i) => {
      const [y, z] = [P[3 * i + 1] - table.at[1], P[3 * i + 2] - table.at[2]], high = y * Math.cos(tilt) + z * Math.sin(tilt), far = y * Math.sin(tilt) - z * Math.cos(tilt);
      expect(high).toBeGreaterThan(0); expect(high).toBeLessThan(0.006); expect(P[3 * i]).toBeCloseTo(put.flat[2 * i], 4); expect(far).toBeCloseTo(put.flat[2 * i + 1], 4); expect(N[3 * i + 1] * (plat.dessous[i] ? -1 : 1)).toBeGreaterThan(0.9);
    });
  });
  it('finit exactement sur la tenue portée', () => { const { P, N } = at({ pieces: all(1, 1, 1) }); expect(P).toEqual(worn); expect(N).toEqual(faces); });
  it('rejoint la tenue sans saut', () => {
    const { P, N } = at({ pieces: all(1, 1, 0.999) }); let far = 0, turned = 1;
    parts.forEach((_, i) => { far = Math.max(far, edge([...P.subarray(3 * i, 3 * i + 3), ...worn.subarray(3 * i, 3 * i + 3)], 0, 1)); turned = Math.min(turned, N[3 * i] * faces[3 * i] + N[3 * i + 1] * faces[3 * i + 1] + N[3 * i + 2] * faces[3 * i + 2]); });
    expect(far).toBeLessThan(0.004); expect(turned).toBeGreaterThan(0.98);
  });
  it('vole d’un bloc, sans étirer le tissu', () => {
    const start = at({ pieces: all(0, 0, 0) }).P;
    for (const t of [0.2, 0.5, 0.8]) { const r = ratios(at({ pieces: all(t, 0, 0) }).P, start), size = 1 + (1 / put.scale - 1) * t; expect(r[Math.floor(r.length * 0.05)] / size).toBeGreaterThan(0.9); expect(r[Math.floor(r.length * 0.95)] / size).toBeLessThan(1.12); }
  });
  it('se déroule à sa vraie taille avant de s’enrouler', () => {
    const r = ratios(at({ pieces: all(1, 1, 0) }).P, worn); expect(r[Math.floor(r.length / 2)]).toBeGreaterThan(0.85); expect(r[Math.floor(r.length / 2)]).toBeLessThan(1.35);
  });
  it('approche le buste par devant et par derrière sans le traverser', () => {
    for (const ferme of [0, 0.25, 0.5, 0.75, 0.95]) {
      const { P } = at({ pieces: all(1, 1, ferme) });
      parts.forEach((p, i) => { if (p > 1 || Math.abs(worn[3 * i + 2] + 0.01) < 0.03) return; const side = p === REGION.back ? -1 : 1; if (worn[3 * i + 2] * side > 0.04) expect(P[3 * i + 2] * side).toBeGreaterThan(worn[3 * i + 2] * side - 0.012); });
    }
  });
  it('reste lisible à chaque instant', () => { for (let k = 0; k <= 10; k++) { const { P, N } = at({ gap: 0.015, pieces: all(k / 10, Math.max(0, k / 5 - 1), Math.max(0, k / 2.5 - 3)) }); expect(P.every(Number.isFinite)).toBe(true); expect(N.every(Number.isFinite)).toBe(true); } });
  it('laisse un jour entre les pièces tant que le fil n’a pas serré', () => {
    const { P } = at({ gap: 0.015, pieces: all(1, 1, 1) });
    parts.forEach((_, i) => { const d = edge([...P.subarray(3 * i, 3 * i + 3), ...worn.subarray(3 * i, 3 * i + 3)], 0, 1); expect(d).toBeGreaterThan(0.013); expect(d).toBeLessThan(0.017); });
  });
});

describe('repères de la feuille', () => {
  it('donne à chaque côté d’une couture son propre signe', () => {
    const made = guides({ parts: Uint8Array.of(REGION.skirt, REGION.skirt, REGION.skirt, REGION.sleeveL, REGION.sleeveL, REGION.front), uv: Float32Array.of(0.1, 0.5, 0.9, 0.5, 0.5, 0.1, 0.6, 0.8, 0.8, 0.8, 0.3, 0.7), centers: { [REGION.skirt]: 0.5, [REGION.sleeveL]: 0.7, [REGION.front]: 0.2 } });
    expect(made[0]).toBeLessThan(-3); expect(made[1]).toBeGreaterThan(3); expect(made[2]).toBeCloseTo(0, 6); expect(made[3]).toBeCloseTo(-Math.PI, 5); expect(made[4]).toBeCloseTo(Math.PI, 5); expect(made[5]).toBe(0);
  });
});

describe.each(Object.entries(cases))('laçage de « %s »', (name, { made, parts }) => {
  const { simIndex, position } = made.geo, chains = coutures(made.geo, parts), worn = Float32Array.from([...simIndex].flatMap((s) => [...position.subarray(3 * s, 3 * s + 3)]));
  it('réunit des points qui sont le même point du tissu, d’une pièce à l’autre', () => {
    expect(chains.length).toBeGreaterThan(1);
    chains.flat().forEach(([i, j]) => { expect(simIndex[i]).toBe(simIndex[j]); expect(i).not.toBe(j); });
    expect(chains.some((c) => parts[c[0][0]] === REGION.front && parts[c[0][1]] === REGION.back)).toBe(true);
    if (parts.includes(REGION.sleeveL)) expect(chains.some((c) => parts[c[0][1]] === REGION.sleeveL)).toBe(true);
  });
  it('avance sans sauter d’un bout de la tenue à l’autre', () => {
    chains.forEach((c) => c.slice(1).forEach(([i], k) => expect(Math.hypot(...[0, 1, 2].map((a) => worn[3 * i + a] - worn[3 * c[k][0] + a]))).toBeLessThan(0.07)));
  });
  it('fait passer le fil d’un bord à l’autre à chaque point', () => {
    const stitches = lacet(chains[0], worn);
    stitches.forEach(({ k, f, side }, n) => { expect(side).toBe(n % 2); expect(k).toBeLessThan(chains[0].length - 1); expect(f).toBeGreaterThanOrEqual(0); expect(f).toBeLessThanOrEqual(1); });
    expect(stitches.at(-1).k + stitches.at(-1).f).toBeCloseTo(chains[0].length - 1, 3);
  });
});

describe('déroulé', () => {
  const { json } = glb('src/assets/table.glb'), gestes = json.nodes.find((n) => n.name === 'table_plateau').extras, all = [REGION.front, REGION.back, REGION.sleeveL, REGION.sleeveR, REGION.skirt];
  const film = Array.from({ length: Math.round(TEMPS.fin * 60) + 1 }, (_, i) => ({ t: i / 60, ...moment(gestes, i / 60, all) }));
  it('commence salle éclairée, table au sol, et finit de même, tenue portée', () => {
    const [first, last] = [film[0], film.at(-1)];
    for (const m of [first, last]) { expect(m.table.monte).toBeCloseTo(0, 3); expect(m.lampe).toBeCloseTo(0, 3); expect(m.salle).toBeCloseTo(0, 3); expect(m.ciseaux.la).toBeCloseTo(0, 3); }
    expect(first.papier.la).toBe(false); expect(first.porte).toBe(false); expect(last.porte).toBe(true); expect(last.jour).toBeCloseTo(0, 5); expect(last.fil).toBe(0); expect(last.plan).toBe('tenue');
    all.forEach((p) => { expect(first.pieces[p]).toEqual({ vole: 0, ouvre: 0, ferme: 0 }); expect(last.pieces[p].ferme).toBe(1); });
  });
  it('trace avant de couper, coupe avant d’envoler', () => {
    film.forEach(({ trace, coupe, etoffe, pieces }) => { if (coupe > 0) expect(trace).toBeGreaterThan(coupe - 1e-6); if (etoffe > 0) expect(coupe).toBe(1); if (all.some((p) => pieces[p].vole > 0.02)) expect(etoffe).toBeGreaterThan(0.85); });
  });
  it('n’avance jamais par à-coups', () => {
    for (const read of [(m) => m.trace, (m) => m.coupe, (m) => m.etoffe, (m) => m.table.monte, (m) => m.salle, (m) => m.jour * 40, ...all.flatMap((p) => ['vole', 'ouvre', 'ferme'].map((k) => (m) => m.pieces[p][k]))]) film.slice(1).forEach((m, i) => expect(Math.abs(read(m) - read(film[i]))).toBeLessThan(0.075));
  });
  it('place mots et sons dans l’ordre, avant la fin', () => {
    for (const times of [MOTS.map((m) => m.at), SONS.map(([at]) => at)]) { expect([...times].sort((a, b) => a - b)).toEqual(times); expect(times.at(-1)).toBeLessThan(TEMPS.fin); }
    expect(TEMPS.fin).toBeLessThan(14);
  });
  it('lit un geste entre deux images, et le joue en boucle', () => { expect(geste([0, 1, 3], 0.5 / 60)).toBeCloseTo(0.5, 9); expect(geste([0, 1, 3], -1)).toBe(0); expect(geste([0, 1, 3], 9)).toBe(3); expect(boucle([0, 1, 3], 3 / 60)).toBeCloseTo(1, 6); });
});

describe('table façonnée dans Blender', () => {
  const { size, json } = glb('src/assets/table.glb'), named = Object.fromEntries(json.nodes.map((n) => [n.name, n])), box = (name) => { const list = json.meshes[named[name].mesh].primitives.map((p) => json.accessors[p.attributes.POSITION]); return { min: [0, 1, 2].map((k) => Math.min(...list.map((a) => a.min[k]))), max: [0, 1, 2].map((k) => Math.max(...list.map((a) => a.max[k]))) }; };
  it('reste légère, et prend ses matières dans celles de l’atelier', () => {
    expect(size).toBeLessThan(700000); expect(json.images ?? []).toEqual([]);
    const known = glb('src/assets/accessoires.glb').json.materials.map((m) => m.name); json.materials.forEach((m) => expect(known).toContain(m.name));
  });
  it('porte le plus grand dessin sur son verre', () => {
    const { min, max } = box('table_verre'); expect(max[0] - min[0]).toBeGreaterThan(FEUILLE.w + 0.1); expect(max[2] - min[2]).toBeGreaterThan(FEUILLE.h + 0.1); expect(Math.abs(max[1] - VERRE)).toBeLessThan(0.001);
    expect(box('table_pieds').min[1]).toBeGreaterThanOrEqual(-0.001);
  });
  it('livre tous les gestes de la scène', () => {
    const { extras } = named.table_plateau;
    ['table_monte', 'table_penche', 'lampe', 'feuille_haut', 'feuille_pente', 'feuille_courbe', 'ciseaux_ouvre', 'ciseaux_avance', 'ciseaux_leve', 'ciseaux_roule', 'piece_vole', 'fil_serre'].forEach((name) => { expect(extras[name].length).toBeGreaterThan(10); expect(extras[name].every(Number.isFinite)).toBe(true); });
  });
});

describe('le fil de la scène', () => {
  it('reste rouge, sauf sur un tissu rouge où il devient or', async () => {
    const { filDe } = await import('../src/lumineuse/fils.js'), { THREADS } = await import('../src/config.js'), gold = THREADS.filter(({ hex }) => filDe(hex) !== filDe('#ffffff')).map(({ id }) => id);
    expect(gold.sort()).toEqual(['coquelicot', 'garance']);
  });
});
