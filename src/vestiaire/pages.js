// Les pages du carnet : une création et ses versions. Des fonctions pures ; une page n'est jamais modifiée, elle est remplacée.
import { cleanCreation, cleanName, nameFor, sameCreation } from './creation.js';
import { enrollCut, readCut } from './patron.js';

export const LIMIT = 40, VERSIONS = 12, LONGEST_NOTE = 400;

export const alike = (a, b) => (a.mark ?? '') === (b.mark ?? '') && sameCreation(a.creation, b.creation);
export const latest = (items) => [...items].sort((a, b) => b.date - a.date);
/** La version la plus récente d'une page. */
export const lastOf = (page) => page.versions.at(-1);
/** L'image d'une version là où elle est petite. Celles d'avant les vignettes n'ont que leur tirage. */
export const thumbOf = (version) => version.vignette ?? version.photo;
export const versionIn = (page, id) => page.versions.find((v) => v.id === id) ?? null;
/** Le numéro d'une version ne change plus : supprimer la 2 laisse la 1 et la 3. */
const nextNumber = ({ versions, scelle = [] }) => 1 + Math.max(0, ...[...versions, ...scelle].map((v) => (Number.isInteger(v.n) ? v.n : 0)));
const inOrder = (versions) => [...versions].sort((a, b) => a.n - b.n);

/** Texte libre du visiteur : ses retours à la ligne sont gardés, pas les caractères invisibles. */
export const cleanNote = (text) => (typeof text === 'string' ? text.replace(/\r\n?/g, '\n').replace(/[^\P{C}\n]/gu, '').slice(0, LONGEST_NOTE) : '');

/** Les pièces que nomme une ligne de la mémoire, lisible ou non : leurs coupes servent encore. @param {object} row */
export const typesIn = (row) => [row, ...[row?.versions, row?.scelle].flatMap((list) => (Array.isArray(list) ? list : []))].map((v) => v?.creation?.design?.type).filter((type) => typeof type === 'string');

/** Une page neuve, avec sa première version. @param {{ id: string, name: string, version: object }} parts */
export const newPage = ({ id, name, version }) => ({ id, name, date: version.date, note: '', versions: [{ ...version, n: 1 }] });
export const withVersion = (page, version) => ({ ...page, date: Math.max(page.date, version.date), versions: [...page.versions, { ...version, n: nextNumber(page) }] });
/** La page sans cette version, `null` si c'était la dernière. */
export const withoutVersion = (page, id) => { const versions = page.versions.filter((v) => v.id !== id); return versions.length ? { ...page, versions } : null; };
/** Remet une version supprimée à son rang. Sa place peut avoir été reprise entre-temps : elle prend alors le numéro suivant. */
export function putBack(page, version) {
  if (versionIn(page, version.id)) return page;
  const n = page.versions.some((v) => v.n === version.n) ? nextNumber(page) : version.n;
  return { ...page, versions: inOrder([...page.versions, { ...version, n }]) };
}
/** Page et version qui portent déjà cette tenue, `null` si aucune. La page en cours d'abord. */
export function whereIs(items, row, first = null) {
  for (const page of latest(items).sort((a, b) => (b.id === first) - (a.id === first))) { const version = page.versions.find((v) => alike(v, row)); if (version) return { page, version }; }
  return null;
}

/** Une tenue rangée, relue champ par champ. `null` si l'atelier ne sait plus la porter. */
export function readRow(row) {
  const type = row?.creation?.design?.type, patron = row?.patron ? readCut(type, row.patron) : null;
  if (patron) enrollCut(type, patron);
  const creation = cleanCreation(row?.creation);
  if (!creation || (creation.logo.kind === 'fichier' && !row.file)) return null;
  return { creation, file: row.file ?? null, mark: row.mark ?? '', ...(row.cloth && { cloth: row.cloth }), ...(patron && { patron }) };
}
/**
 * Une page rangée. Celles d'avant le carnet n'avaient qu'une tenue : elle en devient la première version.
 * `scelle` : les versions que cet atelier ne sait pas lire, parce qu'une pièce a changé de nom ou qu'un atelier plus récent les a écrites. Elles restent sur la page, telles quelles, et reviennent dès qu'il sait.
 */
export function readPage(row) {
  if (!row || typeof row !== 'object') return null;
  const id = String(row.id), date = Number(row.date) || 0, seen = new Set(), scelle = [];
  const listed = Array.isArray(row.versions) ? [...row.versions, ...(Array.isArray(row.scelle) ? row.scelle : [])].filter((v) => v && typeof v === 'object') : [{ ...row, id: `${id}-1`, n: 1 }];
  const versions = inOrder(listed.flatMap((v, i) => {
    const read = readRow(v), own = String(v.id ?? `${id}-${i + 1}`), n = Number.isInteger(v.n) && v.n > 0 ? v.n : i + 1;
    if (seen.has(own)) return [];
    seen.add(own);
    if (!read) { scelle.push(v); return []; }
    return [{ id: own, n, date: Number(v.date) || date, ...read, photo: v.photo ?? null, ...(v.vignette && { vignette: v.vignette }) }];
  }));
  return versions.length ? { id, name: cleanName(row.name) || nameFor(versions[0].creation, []), date, note: cleanNote(row.note), versions, ...(scelle.length && { scelle }) } : null;
}
