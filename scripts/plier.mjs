// Découpe les gros fichiers de l'atelier à la construction du site : une pièce, un fichier, plié sans rien perdre (scripts/plis.mjs).
// Les fichiers de src/assets restent entiers : c'est eux que lisent Blender et les tests. Dans le code : `import PIECES from './assets/geometrie.bin?pieces'`.
import { readFile, stat } from 'node:fs/promises';
import { basename } from 'node:path';
import { parseGeometry } from '../src/core/geometry.js';
import { reduced } from '../src/ui/loupe.js';
import { toolsApart } from './glb.mjs';
import { foldGeometry } from './plis.mjs';

const bufferOf = (bytes) => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);

/** Les pièces de geometrie.bin, chacune à son adresse. La ceinture va avec le pantalon : elle se règle sur sa taille. @param {object} geo @returns {Record<string, object>} */
export function piecesOf({ body, belt, bottoms, ...shelves }) {
  const placed = Object.entries({ ...shelves, bottoms: { ...bottoms, trousers: { ...bottoms.trousers, belt } } });
  return { body, ...Object.fromEntries(placed.flatMap(([shelf, pieces]) => Object.entries(pieces).map(([name, piece]) => [`${shelf}/${name}`, piece]))) };
}

/** Les mouvements en morceaux : les rotations de chaque clip se plient, le reste suit tel quel. @param {ArrayBuffer} buffer contenu de mouvements.bin @returns {ArrayBufferView[]} */
export function motionTree(buffer) {
  const size = new DataView(buffer).getUint32(0, true), base = 4 + size, { bones, clips } = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)));
  const turns = Object.values(clips).map(({ q, frames }) => ({ at: base + q, length: frames * bones.length * 4 })).sort((a, b) => a.at - b.at), pieces = [];
  let done = 0;
  for (const { at, length } of turns) { pieces.push(new Uint8Array(buffer, done, at - done), new Int16Array(buffer, at, length)); done = at + 2 * length; }
  return [...pieces, new Uint8Array(buffer, done)];
}
// Une rotation prolonge d'ordinaire celle des deux images d'avant : 21 os, 4 nombres.
const FRAME = 21 * 4, TURNING = [[FRAME, 1], [FRAME, 2]];

const SAMPLE = 96, WEAVE = 256; // côté d'un échantillon et d'une armure, en pixels
/** Les armures de la maison en petit, comme celles de compte-fils.bin : on les voit toutes avant d'en charger une. @param {Record<string, { image: Uint8Array }>} weaves trois octets par pixel */
export const samplesOf = (weaves) => Object.fromEntries(Object.entries(weaves).map(([name, { image }]) => [name, reduced(Uint8Array.from({ length: 4 * WEAVE * WEAVE }, (_, i) => (i % 4 === 3 ? 0 : image[3 * (i >> 2) + (i % 4)])), WEAVE, SAMPLE)]));

/** Comment se découpe chaque fichier : l'adresse de ses morceaux, et leurs octets. */
const CUTS = {
  'geometrie.bin'(bytes) {
    const geo = parseGeometry(bufferOf(bytes));
    return Object.fromEntries(Object.entries({ ...piecesOf(geo), echantillons: samplesOf(geo.weaves) }).map(([address, tree]) => [address, foldGeometry(tree)]));
  },
  'mouvements.bin': (bytes) => ({ mouvements: foldGeometry(motionTree(bufferOf(bytes)), TURNING) }),
  'accessoires.glb': (bytes) => { const { glbs, images } = toolsApart(bytes); return { ...glbs, ...images }; },
};
const whole = (name) => (bytes) => ({ [name.replace(/\.\w+$/, '')]: bytes });
const typeOf = (bytes, name) => (bytes[8] === 0x57 && bytes[9] === 0x45 ? 'webp' : name.split('.').at(-1)); // « WE » : une image

/** Module de Vite : `fichier?pieces` donne l'adresse et le poids de chaque morceau, `{ [morceau]: { url, size } }` ; `fichier?plie`, l'adresse du fichier entier, plié. */
export function pieces() {
  const known = new Map(), SERVED = '/@pieces/';
  let building = false, assets = '';
  async function cut(path) {
    const { mtimeMs } = await stat(path), name = basename(path);
    if (known.get(name)?.mtimeMs !== mtimeMs) known.set(name, { mtimeMs, parts: readFile(path).then(CUTS[name] ?? whole(name)) });
    return Object.entries(await known.get(name).parts).map(([address, bytes]) => ({ address, bytes, file: `${[...new Set([name.split('.')[0], ...address.split('/')])].join('-')}.${typeOf(bytes, name)}` }));
  }
  return {
    name: 'pieces', enforce: 'pre',
    configResolved({ command, root }) { building = command === 'build'; assets = `${root}/src/assets/`; },
    async load(id) {
      const [path, query] = id.split('?');
      if (query === 'plie') {
        this.addWatchFile(path);
        // Pendant le développement, le fichier d'origine se lit aussi bien.
        const url = building ? `import.meta.ROLLUP_FILE_URL_${this.emitFile({ type: 'asset', name: basename(path), source: foldGeometry(parseGeometry(bufferOf(await readFile(path)))) })}` : JSON.stringify(`/src/assets/${path.split('/src/assets/')[1]}`);
        return { code: `export default ${url};`, moduleType: 'js', map: null };
      }
      if (query !== 'pieces') return null;
      this.addWatchFile(path);
      const rows = (await cut(path)).map(({ address, bytes, file }) => {
        const url = building ? `import.meta.ROLLUP_FILE_URL_${this.emitFile({ type: 'asset', name: file, source: bytes })}` : JSON.stringify(`${SERVED}${basename(path)}/${file}`);
        return `${JSON.stringify(address)}: { url: ${url}, size: ${bytes.length} }`;
      });
      return { code: `export default { ${rows.join(', ')} };`, moduleType: 'js', map: null };
    },
    configureServer(server) {
      server.middlewares.use(SERVED, async (request, response, next) => {
        const [, source, file] = new URL(request.url, 'http://atelier').pathname.split('/');
        try {
          const found = (await cut(assets + basename(source))).find((p) => p.file === file);
          if (!found) { next(); return; }
          response.setHeader('Content-Type', file.endsWith('.webp') ? 'image/webp' : 'application/octet-stream'); response.setHeader('Cache-Control', 'no-cache'); response.end(found.bytes);
        } catch (e) { next(e); }
      });
    },
  };
}
