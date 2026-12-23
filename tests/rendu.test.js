// Rendu réaliste : rangement de la scène pour la carte graphique, tirage de la lumière, réglages.
import { BoxGeometry, Group, Matrix4, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, Ray, ShaderMaterial, Texture, Vector3 } from 'three';
import { MeshBVH, MeshBVHUniformStruct, SAH } from 'three-mesh-bvh';
import { describe, expect, it } from 'vitest';
import { chart } from '../src/rendu/ciel.js';
import { rims, tuck } from '../src/rendu/dessous.js';
import { asGeometry, foldNormal, join, nodes, spread, unfoldNormal, WIDTH } from '../src/rendu/geometrie.js';
import { COMMON, createLedger, NONE, readable, TEXELS } from '../src/rendu/matieres.js';
import { densityOf, enough, grainAt, lensOf, nextLoad } from '../src/rendu/niveaux.js';
import * as shaders from '../src/rendu/nuanceur.js';
import { freeze, pick } from '../src/rendu/scene.js';

const mesh = (geometry, material, x = 0) => { const m = new Mesh(geometry, material); m.position.x = x; m.updateMatrixWorld(true); return m; };
const picture = () => { const t = new Texture({ width: 4, height: 4 }); return t; };

describe('normales repliées', () => {
  it('reviennent à moins d’un dixième de degré, dans toutes les directions', () => {
    for (let i = 0; i < 400; i++) {
      const y = 1 - (2 * (i + 0.5)) / 400, r = Math.sqrt(1 - y * y), n = new Vector3(r * Math.cos(i * 2.4), y, r * Math.sin(i * 2.4)), code = foldNormal(n.x, n.y, n.z);
      expect(code).toBe(Math.fround(code));
      expect(unfoldNormal(code).angleTo(n)).toBeLessThan(0.0018);
    }
  });
});

describe('pièces réunies', () => {
  it('place chaque pièce dans le monde et garde sa matière par groupe', () => {
    const box = new BoxGeometry(2, 2, 2), { position, about, index } = join([
      { geometry: new PlaneGeometry(1, 1), matrix: new Matrix4().makeTranslation(5, 0, 0), materials: [3] },
      { geometry: box, matrix: new Matrix4(), materials: [4, 5, 6, 7, 8, -9] },
    ]);
    expect(position[0]).toBeCloseTo(4.5); expect(index).toHaveLength(6 + 36);
    expect(about[3]).toBe(3);
    expect(new Set([...index.slice(6)].map((v) => about[4 * v + 3]))).toEqual(new Set([4, 5, 6, 7, 8, -9]));
  });
  it('accepte une pièce sans index ni uv', () => {
    const g = new PlaneGeometry(1, 1).toNonIndexed(); g.deleteAttribute('uv');
    const { index, about } = join([{ geometry: g, matrix: new Matrix4(), materials: [1] }]);
    expect([...index]).toEqual([0, 1, 2, 3, 4, 5]); expect([about[1], about[2]]).toEqual([0, 0]);
  });
});

// Le même parcours que dans le shader, écrit en JavaScript, sert de preuve au rangement.
function shoot(tree, corners, o, d) {
  const at = (sheet, i) => sheet.data.subarray(4 * i, 4 * i + 4), stack = [0], a = new Vector3(), b = new Vector3(), c = new Vector3(), e1 = new Vector3(), e2 = new Vector3(), h = new Vector3(), s = new Vector3(), q = new Vector3();
  let best = Infinity, visited = 0;
  while (stack.length) {
    const i = stack.pop(), low = at(tree, 2 * i), high = at(tree, 2 * i + 1); visited += 1;
    const spans = [0, 1, 2].map((k) => { const u = (low[k] - o.getComponent(k)) / d.getComponent(k), v = (high[k] - o.getComponent(k)) / d.getComponent(k); return [Math.min(u, v), Math.max(u, v)]; });
    if (Math.max(0, ...spans.map((x) => x[0])) > Math.min(best, ...spans.map((x) => x[1]))) continue;
    if (low[3] >= 0) { stack.push(i + 1, high[3]); continue; }
    for (let k = high[3] * 3; k < (high[3] - low[3]) * 3; k += 3) {
      a.fromArray(at(corners, k)); b.fromArray(at(corners, k + 1)); c.fromArray(at(corners, k + 2)); e1.subVectors(b, a); e2.subVectors(c, a);
      const r = 1 / e1.dot(h.crossVectors(d, e2)), x = s.subVectors(o, a).dot(h) * r, y = d.dot(q.crossVectors(s, e1)) * r, t = e2.dot(q) * r;
      if (x >= -1e-5 && y >= -1e-5 && x + y <= 1.00001 && t > 0 && t < best) best = t;
    }
  }
  return { t: best, visited };
}

describe('arbre des triangles', () => {
  const parts = Array.from({ length: 40 }, (_, i) => ({ geometry: new BoxGeometry(0.4, 0.3 + 0.01 * i, 0.4), matrix: new Matrix4().makeTranslation(Math.sin(i * 1.7) * 3, Math.cos(i * 2.3) * 2, Math.sin(i * 0.9) * 3), materials: [i + 1] }));
  const joined = join(parts), geometry = asGeometry({ position: joined.position.slice(), index: joined.index.slice() }), bvh = new MeshBVH(geometry, { strategy: SAH, targetLeafSize: 4 }), packed = new MeshBVHUniformStruct();
  packed.updateFrom(bvh);
  const count = bvh._roots[0].byteLength / 32, tree = nodes(packed.bvhBounds.image.data, packed.bvhContents.image.data, count), { corners, notes } = spread(geometry.attributes.position.array, joined.about, geometry.index.array);
  it('trouve les mêmes impacts que la bibliothèque, sans tout parcourir', () => {
    let hits = 0;
    for (let i = 0; i < 200; i++) {
      const o = new Vector3(Math.sin(i) * 9, Math.cos(i * 1.3) * 5, Math.cos(i) * 9), d = new Vector3(Math.sin(i * 7.1), Math.sin(i * 3.7), Math.cos(i * 5.3)).multiplyScalar(2).sub(o).normalize(), wanted = bvh.raycastFirst(new Ray(o, d), 2);
      const { t, visited } = shoot(tree, corners, o, d);
      if (wanted) { hits += 1; expect(t).toBeCloseTo(wanted.distance, 4); } else expect(t).toBe(Infinity);
      expect(visited).toBeLessThan(count);
    }
    expect(hits).toBeGreaterThan(30);
  });
  it('range la matière et les normales triangle par triangle', () => {
    expect(corners.data).toHaveLength(4 * WIDTH * corners.height);
    for (const i of [0, 100, 700]) { expect(corners.data[4 * i + 3]).toBe(notes.data[4 * i + 3]); expect(notes.data[4 * i]).toBe(joined.about[4 * geometry.index.array[i]]); }
  });
});

describe('tirage du panorama', () => {
  const width = 64, height = 32, sun = 4 * (8 * width + 40), sky = { width, height, pixel: (i) => (i >= sun && i < sun + 3 ? 500 : 0.2) }, cells = [16, 8], out = chart(sky, cells), n = cells[0] * cells[1];
  it('donne à chaque case sa part exacte, rechange comprise', () => {
    const odds = new Float64Array(n);
    for (let i = 0; i < n; i++) { const [q, other] = [out[4 * i], out[4 * i + 1]]; odds[i] += q / n; odds[other] += (1 - q) / n; }
    for (let i = 0; i < n; i++) { expect(odds[i] * n).toBeCloseTo(out[4 * i + 2], 4); expect(out[4 * i + 3]).toBe(out[4 * out[4 * i + 1] + 2]); }
    expect([...Array(n).keys()].reduce((s, i) => s + out[4 * i + 2], 0) / n).toBeCloseTo(1, 4);
  });
  it('vise le soleil sans oublier le reste, même tout noir', () => {
    const at = 2 * cells[0] + 10, density = [...Array(n).keys()].map((i) => out[4 * i + 2]);
    expect(density.indexOf(Math.max(...density))).toBe(at); expect(Math.min(...density)).toBeGreaterThan(0.07);
    const night = chart({ width: 8, height: 4, pixel: () => 0 }, [4, 2]);
    expect([...night].every(Number.isFinite)).toBe(true);
  });
});

describe('registre des matières', () => {
  it('numérote sans doublon et signale ce qui laisse voir au travers', () => {
    const ledger = createLedger(), plain = new MeshStandardMaterial({ color: '#ff0000', roughness: 0.4 }), logo = new MeshStandardMaterial({ transparent: true });
    expect([ledger.of(plain), ledger.of(logo), ledger.of(plain)]).toEqual([1, -2, 1]); expect(ledger.count).toBe(2);
    const row = ledger.table().slice(4 * TEXELS, 8 * TEXELS);
    expect(row[0]).toBe(1); expect(row[3]).toBeCloseTo(0.4); expect([...row.slice(16, 20)]).toEqual([NONE, NONE, NONE, NONE]);
  });
  it('range les textures fines à part et partage les images communes', () => {
    const cloth = picture(), wood = picture(), again = wood.clone(), ledger = createLedger({ fine: (t) => t.source === cloth.source });
    again.repeat.set(3, 2);
    ledger.of(new MeshStandardMaterial({ map: cloth })); ledger.of(new MeshStandardMaterial({ map: wood })); ledger.of(new MeshStandardMaterial({ map: again }));
    const cell = (id, k) => ledger.table()[4 * (TEXELS * id) + k];
    expect([cell(1, 16), cell(2, 16), cell(3, 16)]).toEqual([0, COMMON, COMMON]); expect([cell(3, 20), cell(3, 21)]).toEqual([3, 2]);
    expect([ledger.pages.fine.length, ledger.pages.common.length]).toEqual([1, 1]);
  });
  it('retient les images qui s’arrêtent à leur bord, comme une griffe', () => {
    const ledger = createLedger(), tile = Object.assign(picture(), { wrapS: RepeatWrapping, wrapT: RepeatWrapping });
    ledger.of(new MeshStandardMaterial({ map: picture(), normalMap: tile })); ledger.of(new MeshStandardMaterial({ map: tile, normalMap: picture() })); ledger.of(new MeshStandardMaterial());
    const t = ledger.table(), last = (id) => [...t.slice(4 * (TEXELS * id + 7) + 2, 4 * (TEXELS * id + 8))];
    expect([last(1), last(2), last(3)]).toEqual([[1, 0], [0, 1], [0, 0]]);
  });
  it('traite une couleur pleine comme une ampoule, et ignore les effets d’écran', () => {
    const ledger = createLedger(); ledger.of(new MeshBasicMaterial({ color: '#ffffff' })); ledger.of(new MeshPhysicalMaterial({ clearcoat: 0.7, sheen: 0.5, sheenColor: '#ffffff' }));
    const t = ledger.table(); expect([t[32], t[36]]).toEqual([0, 1]); expect(t[64 + 12]).toBeCloseTo(0.7); expect(t[64 + 8]).toBeCloseTo(0.5);
    expect(readable(new ShaderMaterial())).toBe(false); expect(readable(new MeshBasicMaterial({ transparent: true }))).toBe(false); expect(readable(new MeshStandardMaterial({ visible: false }))).toBe(false);
  });
});

describe('programmes graphiques', () => {
  it('s’écrivent en entier, sans valeur manquante', () => {
    const texts = Object.values(shaders).flatMap((v) => (typeof v === 'string' ? [v] : []));
    expect(texts.length).toBeGreaterThan(0);
    for (const text of texts) { expect(text).not.toMatch(/undefined|NaN|\[object/); expect(text.split('{').length).toBe(text.split('}').length); }
  });
});

describe('scène figée', () => {
  it('laisse dehors ce qui est caché, remplacé ou propre à l’écran', () => {
    const root = new Group(), hidden = mesh(new PlaneGeometry(), new MeshStandardMaterial()), gone = new Group().add(mesh(new PlaneGeometry(), new MeshStandardMaterial()));
    hidden.visible = false; root.add(hidden, gone, mesh(new PlaneGeometry(), new ShaderMaterial()), mesh(new PlaneGeometry(), new MeshStandardMaterial()));
    expect(pick(root, new Set([gone]), createLedger())).toHaveLength(1);
  });
  const cloth = new PlaneGeometry(1, 1, 10, 10), heights = (g) => Array.from({ length: g.attributes.position.count }, (_, i) => [Math.max(Math.abs(g.attributes.position.getX(i)), Math.abs(g.attributes.position.getY(i))), g.attributes.position.getZ(i)]);
  it('glisse sous le tissu ce qui le perce, pas ce qui sort par une ouverture', () => {
    const body = new PlaneGeometry(2, 2, 40, 40).translate(0, 0, 0.004);
    for (const [far, z] of heights(tuck(body, cloth))) { if (far < 0.39) expect(z).toBeCloseTo(-0.005, 5); if (far > 0.41) expect(z).toBeCloseTo(0.004, 5); }
    expect(body.attributes.position.getZ(0)).toBeCloseTo(0.004, 5);
  });
  it('laisse dehors une main posée sur le tissu, et un corps qui n’y touche pas', () => {
    for (const body of [new PlaneGeometry(0.4, 0.4, 4, 4).rotateY(Math.PI).translate(0, 0, 0.004), new PlaneGeometry(0.4, 0.4, 4, 4).translate(0, 0, 0.02), new PlaneGeometry(0.4, 0.4, 4, 4).translate(0, 0, -0.02)]) {
      const z = body.attributes.position.getZ(0);
      for (const [, after] of heights(tuck(body, cloth))) expect(after).toBeCloseTo(z, 5);
    }
  });
  it('ne prend pas une couture pour un bord', () => {
    expect(rims(cloth).size).toBe(rims(cloth.toNonIndexed().setIndex([...Array(600).keys()])).size); expect(rims(new BoxGeometry()).size).toBe(0);
  });
  it('remplace le mannequin par la tenue figée, sans les épingles de l’établi', () => {
    const map = picture(), live = new Group().add(mesh(new BoxGeometry(), new MeshStandardMaterial())), pinned = new Group().add(mesh(new BoxGeometry(), new MeshStandardMaterial())), scene = new Group().add(live, pinned, mesh(new PlaneGeometry(), new MeshStandardMaterial())), outfit = new Group().add(mesh(new PlaneGeometry(), new MeshStandardMaterial({ map }), 2));
    const { mesh: joined, ledger } = freeze({ studio: { scene, mannequin: { root: live }, garments: { tee: { group: new Group() } }, drapes: { all: () => [] }, vestes: { all: () => [] }, pins: { root: new Group() }, tailor: { root: pinned }, wardrobe: { garment: { mesh: { name: 'tee' } } } }, outfit });
    expect(joined.index).toHaveLength(12); expect(ledger.pages.fine).toHaveLength(1);
  });
});

describe('réglages', () => {
  it('allège le travail quand la machine peine, l’augmente quand elle est à l’aise', () => {
    expect(nextLoad(10, 1 / 15, 100)).toBe(6); expect(nextLoad(1, 1, 100)).toBe(1);
    expect(nextLoad(10, 1 / 60, 100)).toBe(13); expect(nextLoad(99, 1 / 60, 100)).toBe(100); expect(nextLoad(10, 1 / 30, 100)).toBe(10);
  });
  it('filtre moins à mesure que les passes s’ajoutent', () => {
    expect(grainAt(0)).toBe(1); expect(grainAt(400)).toBeCloseTo(0.16); expect(grainAt(100)).toBeGreaterThan(grainAt(200));
  });
  it('termine une photo aux passes prévues, ou au bout du temps si le grain est fin', () => {
    expect(enough(180, 180, 5)).toBe(1); expect(enough(60, 180, 31)).toBe(1); expect(enough(28, 180, 90)).toBe(0.5); expect(enough(90, 180, 3)).toBe(0.5); expect(enough(0, 180, 60)).toBe(0);
  });
  it('borne le nombre de pixels sur les très grands écrans', () => {
    expect(densityOf(1440, 900, 1, 1)).toBe(1); expect(densityOf(390, 844, 2, 0.55)).toBeCloseTo(1.1);
    const d = densityOf(2560, 1440, 2, 1); expect(2560 * 1440 * d * d).toBeCloseTo(4e6, -2);
  });
  it('fait le point sur le buste', () => {
    const { focus, blur } = lensOf(new Vector3(0, 1.25, 3), { x: 0, z: 0 }, 0);
    expect(focus).toBeCloseTo(2.86); expect(blur).toBe(0); expect(lensOf(new Vector3(0, 1.25, 0.1), { x: 0, z: 0 }, 100)).toEqual({ focus: 0.3, blur: 0.09 });
  });
});
