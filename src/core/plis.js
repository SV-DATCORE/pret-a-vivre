// Déplie les tableaux d'un fichier plié à la construction du site (scripts/plis.mjs) : chacun revient au bit près.
// Plié, un nombre est rangé comme l'écart avec celui d'avant, octet par octet : la compression du serveur en vient bien mieux à bout.
const RAW = { 1: Uint8Array, 2: Uint16Array, 4: Uint32Array };

/** Prédiction de Paeth, celle des images PNG : le voisin le plus proche de gauche + dessus − coin. */
export function paeth(left, up, corner) {
  const p = left + up - corner, a = Math.abs(p - left), b = Math.abs(p - up), c = Math.abs(p - corner);
  return a <= b && a <= c ? left : b <= c ? up : corner;
}

function unfoldImage(bytes, side) {
  const out = new Uint8Array(bytes.length), depth = bytes.length / (side * side), row = side * depth;
  for (let i = 0; i < out.length; i++) {
    const first = i % row < depth, left = first ? 0 : out[i - depth], up = i < row ? 0 : out[i - row], corner = first || i < row ? 0 : out[i - row - depth];
    out[i] = bytes[i] + paeth(left, up, corner);
  }
  return out;
}

function unfoldNumbers(bytes, wide, { pas, ordre }) {
  const n = bytes.length / wide, out = new RAW[wide](n);
  for (let i = 0; i < n; i++) {
    let folded = 0;
    for (let k = 0; k < wide; k++) folded |= bytes[k * n + i] << (8 * k);
    if (!pas) { out[i] = folded; continue; }
    const last = i < pas ? 0 : out[i - pas], guess = ordre === 2 && i >= 2 * pas ? 2 * last - out[i - 2 * pas] : last;
    out[i] = guess + ((folded >>> 1) ^ -(folded & 1));
  }
  return out;
}

/**
 * @param {Uint8Array} bytes octets rangés dans le fichier @param {number} wide octets par nombre
 * @param {{ pas: number, ordre: number } | { image: number }} pli `pas` : écart avec le nombre rangé autant de places avant ; `ordre` 2 : avec la suite des deux derniers ; `image` : côté d'une image
 * @returns {ArrayBuffer} les nombres d'origine
 */
export function unfold(bytes, wide, pli) {
  if (pli.image > 0) return unfoldImage(bytes, pli.image).buffer;
  if (!(pli.pas >= 0)) throw new Error('Pli inconnu : ce fichier ne vient pas de cette version du site.');
  return unfoldNumbers(bytes, wide, pli).buffer;
}

/** Remet bout à bout les morceaux d'un fichier. @param {Record<string, ArrayBufferView>} pieces @returns {ArrayBuffer} */
export function joined(pieces) {
  const list = Object.values(pieces), out = new Uint8Array(list.reduce((n, p) => n + p.byteLength, 0));
  list.reduce((at, p) => { out.set(new Uint8Array(p.buffer, p.byteOffset, p.byteLength), at); return at + p.byteLength; }, 0);
  return out.buffer;
}
