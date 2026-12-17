// Lecture du fichier de géométrie généré par scripts/bake.mjs.
const TYPES = { Float32Array, Uint32Array, Uint8Array };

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

export async function loadGeometry(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Géométrie introuvable (${response.status})`);
  return parseGeometry(await response.arrayBuffer());
}
