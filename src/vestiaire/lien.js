// Une création entière dans l'adresse d'une page. Rien ne passe par un serveur : la partie après le # ne quitte pas le navigateur.
import { isImported } from '../garment/models.js';
import { cleanCreation, withoutCloth } from './creation.js';
import { GRIDS, packArt, unpackArt } from './griffe.js';

const VERSION = '1', KEY = 'creation=', FORMAT = 'deflate-raw';
// Longueurs, en caractères : celle qu'on vise, celle qu'on accepte pour un logo chargé, celle au-delà de laquelle on ne lit même pas.
const COMFORT = 4000, LIMIT = 6000;
export const LONGEST = 12000;
const MOST_BYTES = 120000; // une griffe à la grille la plus fine et une création : jamais davantage une fois décompressé
const BROKEN = 'Ce lien est incomplet ou abîmé. Demandez qu’on vous le renvoie en entier.';
const NEWER = 'Ce lien vient d’une version plus récente de l’atelier. Rechargez la page, puis ouvrez-le de nouveau.';

const toText = (bytes) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const toBytes = (text) => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
const through = (bytes, stream) => new Blob([bytes]).stream().pipeThrough(stream).getReader();

// Un lien piégé peut gonfler des milliers de fois : on arrête de lire dès que cela dépasse.
async function collect(reader, most = Infinity) {
  let parts = [], size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > most) { reader.cancel().catch(() => { /* la lecture est déjà abandonnée */ }); throw new Error(BROKEN); }
    parts = [...parts, value];
  }
  const all = new Uint8Array(size);
  parts.reduce((at, part) => { all.set(part, at); return at + part.length; }, 0);
  return all;
}

/** Le code contenu dans la partie # d'une adresse, `null` si elle ne porte pas de création. */
export const codeIn = (hash) => (hash.startsWith(`#${KEY}`) ? hash.slice(KEY.length + 1) : null);
/** @param {string} code @param {{ origin: string, pathname: string }} place */
export const addressFor = (code, { origin, pathname }) => `${origin}${pathname}#${KEY}${code}`;

/**
 * @param {object} raw création @param {{ labels: Uint8Array, size: number, palette: string[] }} [art] points du logo importé
 * @returns {Promise<string>} code à mettre dans l'adresse
 */
export async function encodeLink(raw, art) {
  const read = cleanCreation(raw), creation = read && withoutCloth(read);
  if (!creation) throw new Error('Cette pièce ne peut pas encore voyager dans un lien.');
  if (isImported(creation.design.type)) throw new Error('Une tenue née d’un dessin est trop grande pour un lien. Elle reste dans votre carnet ; pour l’envoyer, téléchargez son image, sa vidéo ou son modèle 3D au Défilé.');
  const text = new TextEncoder().encode(JSON.stringify(creation)), head = [text.length >> 8, text.length & 255];
  const seal = async (extra) => VERSION + toText(await collect(through(Uint8Array.from([...head, ...text, ...extra]), new CompressionStream(FORMAT))));
  if (creation.logo.kind !== 'fichier') return seal([]);
  let code = '';
  for (const grid of GRIDS) { code = await seal(packArt(art, grid)); if (code.length <= COMFORT) return code; }
  if (code.length > LIMIT) throw new Error('Ce logo est trop détaillé pour tenir dans un lien. Essayez-en un plus simple, ou envoyez une image de la tenue.');
  return code;
}

/** @param {string} code @returns {Promise<{ creation: object, art: object|null }>} */
export async function decodeLink(code) {
  if (!/^[\w-]{2,}$/.test(code) || code.length > LONGEST) throw new Error(BROKEN);
  if (code[0] !== VERSION) throw new Error(/\d/.test(code[0]) ? NEWER : BROKEN);
  try {
    const bytes = await collect(through(toBytes(code.slice(1)), new DecompressionStream(FORMAT)), MOST_BYTES), end = 2 + ((bytes[0] << 8) | bytes[1]);
    const creation = cleanCreation(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(2, end))));
    if (!creation || isImported(creation.design.type) || bytes.length < end) throw new Error(BROKEN);
    return { creation: withoutCloth(creation), art: creation.logo.kind === 'fichier' ? unpackArt(bytes.slice(end)) : null };
  } catch (e) { throw new Error(BROKEN, { cause: e }); }
}
