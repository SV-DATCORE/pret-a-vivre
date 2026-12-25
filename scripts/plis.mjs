// Plie les tableaux d'une pièce, sans rien perdre : pour chacun, le rangement que la compression réduit le mieux. `src/core/plis.js` les déplie.
import { brotliCompressSync, constants } from 'node:zlib';
import { writeGeometry } from '../src/core/geometry.js';
import { paeth } from '../src/core/plis.js';

const RAW = { 1: Uint8Array, 2: Uint16Array, 4: Uint32Array }, SMALL = 64; // au-dessous de ces octets, plier ne rapporte rien
const STEPS = { 1: [1, 2, 3, 4], 2: [0, 1, 2, 3, 4, 6], 4: [0, 1, 2, 3, 4, 6] };
const SIDES = [96, 128, 144, 256, 512];
// La même force que le serveur, pour comparer ce qui voyagera vraiment.
const weight = (bytes) => brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }).length;

function foldNumbers(array, wide, pas, ordre) {
  const n = array.length, from = new RAW[wide](array.buffer.slice(array.byteOffset, array.byteOffset + array.byteLength)), out = new Uint8Array(n * wide), shift = 32 - 8 * wide;
  for (let i = 0; i < n; i++) {
    const last = i < pas ? 0 : from[i - pas], guess = ordre === 2 && i >= 2 * pas ? 2 * last - from[i - 2 * pas] : last;
    const gap = ((from[i] - guess) << shift) >> shift, folded = pas ? (gap << 1) ^ (gap >> 31) : from[i];
    for (let k = 0; k < wide; k++) out[k * n + i] = folded >>> (8 * k);
  }
  return out;
}

function foldImage(array, side) {
  const depth = array.length / (side * side), row = side * depth;
  return array.map((v, i) => {
    const first = i % row < depth, left = first ? 0 : array[i - depth], up = i < row ? 0 : array[i - row], corner = first || i < row ? 0 : array[i - row - depth];
    return v - paeth(left, up, corner);
  });
}

/** Le meilleur pli d'un tableau, ou `null` s'il voyage mieux tel quel. */
function best(array, steps) {
  if (array.byteLength < SMALL) return null;
  const wide = array.BYTES_PER_ELEMENT, side = array instanceof Uint8Array ? SIDES.find((s) => [3, 4].includes(array.length / (s * s))) : 0;
  const tries = [...(side ? [{ pli: { image: side }, bytes: foldImage(array, side) }] : []), ...[...STEPS[wide].map((pas) => [pas, 1]), ...(wide === 2 ? steps : [])].map(([pas, ordre]) => ({ pli: { pas, ordre }, bytes: foldNumbers(array, wide, pas, ordre) }))];
  const plain = { pli: null, bytes: null, size: weight(new Uint8Array(array.buffer, array.byteOffset, array.byteLength)) };
  const [first] = [plain, ...tries.map((t) => ({ ...t, size: weight(t.bytes) }))].sort((a, b) => a.size - b.size);
  return first.pli && { pli: first.pli, bytes: first.bytes };
}

/**
 * Écrit une pièce pliée, à lire avec `parseGeometry`.
 * @param {object} tree @param {[number, number][]} [steps] plis à essayer en plus sur les entiers courts : pas, puis ordre
 * @returns {Uint8Array}
 */
export const foldGeometry = (tree, steps = []) => writeGeometry(tree, (array) => best(array, steps));
