// Découpe le fichier des outils façonnés dans Blender (accessoires.glb) sans toucher à une seule forme : ce qu'il faut pour ouvrir l'atelier, puis le reste.
const HEAVY = 50000; // un relief plus lourd attend que l'atelier soit ouvert, en octets
/** Les outils dont l'atelier se sert dès l'ouverture : podium, bobines, tambour, portant et public du défilé. Les autres forment le décor. */
export const FIRST_TOOLS = ['bouton', 'bobine_bois', 'bobine_fil', 'aiguille', 'epingle_tete', 'epingle_tige', 'cintre_bois', 'cintre_crochet', 'tambour_int', 'tambour_ext', 'tambour_vis'];
// Un pixel de relief plat, en attendant la vraie image. Chacun à son nom : le lecteur de three.js confond deux images de même adresse.
const flat = (name) => `data:image/png;name=${name};base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNoaPgPAAODAgAApfuJAAAAAElFTkSuQmCC`;
const GLB = { head: 12, chunk: 8 }, PACKED = 'EXT_meshopt_compression', WEBP = 'EXT_texture_webp';

/** @param {Uint8Array} source un fichier .glb @returns {{ json: object, bin: Uint8Array }} */
function open(source) {
  const view = new DataView(source.buffer, source.byteOffset), size = view.getUint32(GLB.head, true), start = GLB.head + GLB.chunk;
  return { json: JSON.parse(new TextDecoder().decode(source.subarray(start, start + size))), bin: source.subarray(start + size + GLB.chunk) };
}
function assemble(json, chunks, end) {
  const text = new TextEncoder().encode(JSON.stringify(json)), size = Math.ceil(text.length / 4) * 4, start = GLB.head + GLB.chunk, out = new Uint8Array(start + size + GLB.chunk + end).fill(32, start, start + size), view = new DataView(out.buffer);
  [0x46546c67, 2, out.length, size, 0x4e4f534a].forEach((v, i) => view.setUint32(4 * i, v, true)); // « glTF », version 2, « JSON »
  out.set(text, start);
  view.setUint32(start + size, end, true); view.setUint32(start + size + 4, 0x004e4942, true); // « BIN »
  chunks.forEach(({ at, bytes }) => out.set(bytes, start + size + GLB.chunk + at));
  return out;
}

/** Récrit le fichier. Un relief plat y tient la place des gros reliefs, rendus à part, et des images de `known`, qu'un autre fichier apporte déjà. */
function write({ json, bin }, known = new Set()) {
  const images = {}, chunks = [], freed = new Set();
  let end = 0;
  const keep = ({ byteOffset = 0, byteLength }) => { const at = end; chunks.push({ at, bytes: bin.subarray(byteOffset, byteOffset + byteLength) }); end = Math.ceil((at + byteLength) / 4) * 4; return at; };
  const listed = json.images.map((image) => {
    const { byteOffset = 0, byteLength } = json.bufferViews[image.bufferView], heavy = image.name.endsWith('_relief') && byteLength >= HEAVY;
    if (!heavy && !known.has(image.name)) return image;
    if (heavy) images[image.name] = bin.subarray(byteOffset, byteOffset + byteLength);
    freed.add(image.bufferView);
    return { name: image.name, uri: flat(image.name), mimeType: 'image/png' };
  });
  const bufferViews = json.bufferViews.map((v, i) => {
    if (freed.has(i)) return { buffer: 0, byteOffset: 0, byteLength: 4 }; // garde sa place : les autres vues se comptent par leur rang
    const packed = v.extensions?.[PACKED];
    if (packed) return { ...v, extensions: { ...v.extensions, [PACKED]: { ...packed, byteOffset: keep(packed) } } };
    return { ...v, byteOffset: keep(v) };
  });
  const buffers = json.buffers.map((b, i) => (i ? b : { ...b, byteLength: end }));
  return { glb: assemble({ ...json, images: listed, bufferViews, buffers }, chunks, end), images };
}

/** Une liste qu'on ne garde qu'en partie : chaque élément demandé reçoit son nouveau rang. */
function sieve(list) {
  const ranks = new Map();
  return { at(i) { if (!ranks.has(i)) ranks.set(i, ranks.size); return ranks.get(i); }, kept: (rewrite = (x) => x) => [...ranks.keys()].map((i) => rewrite(list[i])) };
}
/** Le même fichier, réduit à quelques outils et à ce dont ils ont besoin. */
function only({ json, bin }, wanted) {
  const [meshes, materials, accessors, textures, images, views] = ['meshes', 'materials', 'accessors', 'textures', 'images', 'bufferViews'].map((k) => sieve(json[k]));
  const rewire = (node) => {
    if (!node || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map(rewire);
    return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, k.endsWith('Texture') ? { ...v, index: textures.at(v.index) } : rewire(v)]));
  };
  const nodes = json.nodes.filter((n) => wanted(n.name)).map((n) => ({ ...n, mesh: meshes.at(n.mesh) }));
  // L'ordre compte : chaque liste décide de ce que gardent les suivantes.
  const part = {
    nodes, scenes: [{ ...json.scenes[0], nodes: nodes.map((_, i) => i) }],
    meshes: meshes.kept((m) => ({ ...m, primitives: m.primitives.map((p) => ({ ...p, material: materials.at(p.material), indices: accessors.at(p.indices), attributes: Object.fromEntries(Object.entries(p.attributes).map(([k, a]) => [k, accessors.at(a)])) })) })),
    materials: materials.kept(rewire),
    textures: textures.kept((t) => ({ ...t, extensions: { ...t.extensions, [WEBP]: { source: images.at(t.extensions[WEBP].source) } } })),
    accessors: accessors.kept((a) => ({ ...a, bufferView: views.at(a.bufferView) })),
    images: images.kept((i) => ({ ...i, bufferView: views.at(i.bufferView) })),
  };
  return { json: { ...json, ...part, bufferViews: views.kept() }, bin };
}

/** Met à part les gros reliefs des outils. Un relief plat tient leur place dans le fichier. @param {Uint8Array} source un fichier .glb @returns {{ glb: Uint8Array, images: Record<string, Uint8Array> }} */
export const imagesApart = (source) => write(open(source));

/** Les outils en deux fichiers, et leurs gros reliefs à part. @param {Uint8Array} source accessoires.glb @returns {{ glbs: { outils: Uint8Array, decor: Uint8Array }, images: Record<string, Uint8Array> }} */
export function toolsApart(source) {
  const whole = open(source), early = (name) => FIRST_TOOLS.includes(name), first = only(whole, early), known = new Set(first.json.images.map((i) => i.name));
  const outils = write(first), decor = write(only(whole, (name) => !early(name)), known);
  return { glbs: { outils: outils.glb, decor: decor.glb }, images: { ...decor.images, ...outils.images } };
}
