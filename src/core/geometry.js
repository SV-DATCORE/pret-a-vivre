// Lecture et écriture du fichier de géométrie généré par scripts/bake.mjs.
import { unfold } from './plis.js';
import { line } from './reprise.js';

const TYPES = { Float32Array, Uint32Array, Uint16Array, Uint8Array, Int16Array, Int8Array };

export function parseGeometry(buffer) {
  const size = new DataView(buffer).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)));
  const base = 4 + size;
  const read = (node) => {
    if (node && typeof node === 'object' && node.type in TYPES) {
      const Kind = TYPES[node.type], wide = Kind.BYTES_PER_ELEMENT;
      return node.pli ? new Kind(unfold(new Uint8Array(buffer, base + node.offset, node.length * wide), wide, node.pli)) : new Kind(buffer, base + node.offset, node.length);
    }
    if (node && typeof node === 'object') return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, read(v)]));
    return node;
  };
  return read(header);
}

const isArray = (v) => ArrayBuffer.isView(v);
/**
 * L'inverse de `parseGeometry` : range tous les tableaux d'un objet dans un seul bloc d'octets.
 * @param {object} tree objet dont les feuilles sont des tableaux typés ou des valeurs simples
 * @param {(array: ArrayBufferView) => { pli: object, bytes: Uint8Array } | null} [fold] plie un tableau, ou le laisse tel quel (scripts/plis.mjs)
 * @returns {Uint8Array}
 */
export function writeGeometry(tree, fold = () => null) {
  const chunks = [];
  let offset = 0;
  const pack = (node) => {
    if (isArray(node)) {
      const ref = { type: node.constructor.name, offset, length: node.length };
      if (!(ref.type in TYPES)) throw new Error(`Type de tableau inconnu : ${ref.type}`);
      const folded = fold(node);
      chunks.push({ offset, bytes: folded?.bytes ?? new Uint8Array(node.buffer, node.byteOffset, node.byteLength) });
      offset += Math.ceil(node.byteLength / 4) * 4;
      return folded ? { ...ref, pli: folded.pli } : ref;
    }
    if (node && typeof node === 'object') return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, pack(v)]));
    return node;
  };
  const header = new TextEncoder().encode(JSON.stringify(pack(tree))), size = Math.ceil(header.length / 4) * 4;
  const out = new Uint8Array(4 + size + offset);
  new DataView(out.buffer).setUint32(0, size, true);
  out.fill(32, 4 + header.length, 4 + size);
  out.set(header, 4);
  chunks.forEach((c) => out.set(c.bytes, 4 + size + c.offset));
  return out;
}

/** Mémoires à céder plutôt qu'à copier quand une pièce passe d'un fil d'exécution à l'autre. */
export const buffersOf = (node) => {
  if (isArray(node)) return [node.buffer];
  return node && typeof node === 'object' ? Object.values(node).flatMap(buffersOf) : [];
};

/** Un fichier illisible est peut-être un morceau que le navigateur garde en le croyant entier : on le redemande une fois au serveur. @param {string} url @returns {Promise<object>} */
export async function loadGeometry(url) {
  const file = await line.bring({ url });
  try { return parseGeometry(file); } catch { return parseGeometry(await line.bring({ url, fresh: true })); }
}
