// Les fichiers pliés : plus légers à télécharger, et rendus au bit près une fois dépliés.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { imagesApart } from '../scripts/glb.mjs';
import { motionTree, piecesOf, samplesOf } from '../scripts/plier.mjs';
import { foldGeometry } from '../scripts/plis.mjs';
import { parseClips } from '../src/body/clips.js';
import { parseGeometry, writeGeometry } from '../src/core/geometry.js';
import { joined } from '../src/core/plis.js';
import { weaveTexture } from '../src/garment/fabric.js';
import { reduced } from '../src/ui/loupe.js';
import { geo } from './outils.js';

const bufferOf = (bytes) => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
const file = (path) => bufferOf(readFileSync(path));
const back = (tree) => parseGeometry(bufferOf(foldGeometry(tree)));
const bytes = (tree) => Buffer.from(writeGeometry(tree));

describe('plis', () => {
  it('rend chaque sorte de tableau au bit près', () => {
    const wave = Float32Array.from({ length: 900 }, (_, i) => Math.sin(i / 40) * 1e-3 + i);
    const tree = {
      wave, odd: Float32Array.from([NaN, -0, Infinity, -Infinity, 1e-42, 3.5]), far: Uint32Array.from({ length: 600 }, (_, i) => (i % 2 ? 4294967295 - i : i)),
      index: Uint16Array.from({ length: 600 }, (_, i) => (i * 257) % 65536), place: Int16Array.from({ length: 600 }, (_, i) => (i % 3 ? -32768 + i : 32767 - i)),
      small: Int8Array.from({ length: 300 }, (_, i) => (i * 7) % 256), bone: Uint8Array.from({ length: 300 }, (_, i) => i >> 3), none: new Float32Array(0), name: 'robe', deep: { count: 3, on: true, off: null },
    };
    const again = back(tree);
    expect(bytes(again).equals(bytes(tree))).toBe(true);
    expect(again.wave).toBeInstanceOf(Float32Array); expect(again.deep).toEqual(tree.deep);
  });
  it('rend une image de tissu au bit près', () => {
    const side = 32, image = Uint8Array.from({ length: side * side * 3 }, (_, i) => (128 + 90 * Math.sin(i / 11)) & 255), again = back({ image, side });
    expect(Buffer.from(again.image).equals(Buffer.from(image))).toBe(true);
  });
  it('chaque pièce de geometrie.bin revient telle quelle, et toutes y sont', () => {
    const geo = parseGeometry(file('src/assets/geometrie.bin')), pieces = piecesOf(geo), whole = { garments: {}, bottoms: {}, shoes: {}, weaves: {} };
    for (const [address, tree] of Object.entries(pieces)) {
      const again = back(tree), [shelf, name] = address.split('/');
      expect(bytes(again).equals(bytes(tree)), address).toBe(true);
      if (name === 'trousers') { const { belt, ...trousers } = again; whole.belt = belt; whole.bottoms.trousers = trousers; } else if (name) whole[shelf][name] = again; else whole[shelf] = again;
    }
    const sorted = (node) => (node && typeof node === 'object' && !ArrayBuffer.isView(node) ? Object.fromEntries(Object.keys(node).sort().map((k) => [k, sorted(node[k])])) : node);
    expect(bytes(sorted(whole)).equals(bytes(sorted(geo)))).toBe(true);
  });
  it('les mouvements reviennent tels quels', () => {
    const source = file('src/assets/mouvements.bin'), again = joined(back(motionTree(source)));
    expect(Buffer.from(again).equals(Buffer.from(source))).toBe(true);
    expect(Object.keys(parseClips(again))).toEqual(Object.keys(parseClips(source)));
  });
  it('refuse un pli inconnu plutôt que de rendre une forme fausse', () => {
    const written = foldGeometry({ a: Float32Array.from({ length: 300 }, (_, i) => i) }), text = Buffer.from(written).toString('latin1').replace(/"pli":\{"pas"/, '"pli":{"pos"');
    expect(() => parseGeometry(bufferOf(Buffer.from(text, 'latin1')))).toThrow('Pli inconnu');
  });
});

describe('outils sans leurs reliefs', () => {
  const source = readFileSync('src/assets/accessoires.glb'), { glb, images } = imagesApart(source);
  const read = (b) => { const size = b.readUInt32LE(12); return { json: JSON.parse(b.subarray(20, 20 + size).toString()), bin: b.subarray(28 + size), declared: b.readUInt32LE(8), chunk: b.readUInt32LE(20 + size) }; };
  const before = read(source), after = read(Buffer.from(glb));
  const viewOf = ({ json, bin }, i) => { const v = json.bufferViews[i], o = v.byteOffset ?? 0; return bin.subarray(o, o + v.byteLength); };
  it('garde un fichier valide, plus léger', () => {
    expect(after.declared).toBe(glb.length); expect(after.chunk).toBe(after.bin.length); expect(after.json.buffers[0].byteLength).toBeLessThanOrEqual(after.bin.length);
    expect(glb.length).toBeLessThan(source.length - 800000);
  });
  it('met à part les gros reliefs, et eux seuls', () => {
    expect(Object.keys(images).sort()).toEqual(['bois_relief', 'de_relief', 'fil_relief', 'metre_relief', 'velours_relief']);
    before.json.images.forEach((image, i) => {
      const original = viewOf(before, image.bufferView);
      if (images[image.name]) { expect(Buffer.from(images[image.name]).equals(original)).toBe(true); expect(after.json.images[i].uri).toMatch(new RegExp(`^data:image/png;name=${image.name};base64,`)); } else expect(viewOf(after, after.json.images[i].bufferView).equals(original)).toBe(true);
    });
  });
  it('ne touche à aucune forme', () => {
    before.json.accessors.forEach((accessor, i) => {
      const other = after.json.accessors[i], coded = ({ json, bin }, v) => { const e = json.bufferViews[v].extensions?.EXT_meshopt_compression, o = e?.byteOffset ?? 0; return e ? bin.subarray(o, o + e.byteLength) : viewOf({ json, bin }, v); };
      expect({ ...other, bufferView: 0 }).toEqual({ ...accessor, bufferView: 0 });
      expect(coded(after, other.bufferView).equals(coded(before, accessor.bufferView))).toBe(true);
    });
  });
});

describe('échantillons de la maison', () => {
  it('sont ceux que l’on verrait avec l’armure entière', () => {
    const samples = samplesOf(geo.weaves);
    expect(Object.keys(samples)).toEqual(Object.keys(geo.weaves));
    for (const [name, small] of Object.entries(samples)) expect(small, name).toEqual(reduced(weaveTexture(name).image.data, 256, 96));
  });
});
