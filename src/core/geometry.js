// Lecture et écriture du fichier de géométrie généré par scripts/bake.mjs.
const TYPES = { Float32Array, Uint32Array, Uint16Array, Uint8Array, Int16Array, Int8Array };

export function parseGeometry(buffer) {
  const size = new DataView(buffer).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)));
  const base = 4 + size;
  const read = (node) => {
    if (node && typeof node === 'object' && node.type in TYPES) return new TYPES[node.type](buffer, base + node.offset, node.length);
    if (node && typeof node === 'object') return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, read(v)]));
    return node;
  };
  return read(header);
}

const isArray = (v) => ArrayBuffer.isView(v);
/**
 * L'inverse de `parseGeometry` : range tous les tableaux d'un objet dans un seul bloc d'octets.
 * @param {object} tree objet dont les feuilles sont des tableaux typés ou des valeurs simples
 * @returns {Uint8Array}
 */
export function writeGeometry(tree) {
  const chunks = [];
  let offset = 0;
  const pack = (node) => {
    if (isArray(node)) {
      const ref = { type: node.constructor.name, offset, length: node.length };
      if (!(ref.type in TYPES)) throw new Error(`Type de tableau inconnu : ${ref.type}`);
      chunks.push({ offset, bytes: new Uint8Array(node.buffer, node.byteOffset, node.byteLength) });
      offset += Math.ceil(node.byteLength / 4) * 4;
      return ref;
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

export async function loadGeometry(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Géométrie introuvable (${response.status})`);
  return parseGeometry(await response.arrayBuffer());
}
