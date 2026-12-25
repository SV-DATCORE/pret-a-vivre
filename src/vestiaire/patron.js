// La fiche d'une tenue née d'un dessin, telle que le carnet la garde. Elle suffit pour la reconnaître ; son tissu et sa coupe restent dans la mémoire tant qu'on ne la porte pas.
import { THREADS } from '../config.js';
import { PATRONS } from '../dessin/patron.js';
import { ZONES } from '../garment/design.js';
import { enroll, MODELS } from '../garment/models.js';

const DRAWN = /^dessin-[0-9a-z]{8,20}$/, HEX = /^#[0-9a-f]{6}$/i, LONGEST = 120, MOST_TONES = 3;
/** Nom durable d'une tenue dessinée. @param {unknown} type */
export const isDrawn = (type) => typeof type === 'string' && DRAWN.test(type);

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const words = (v) => (typeof v === 'string' ? v.replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, LONGEST) : '');
const metres = (v) => Number.isFinite(v) && v >= 0 && v <= 2.2;
const tone = (raw) => (isObject(raw) && typeof raw.hex === 'string' && HEX.test(raw.hex) && THREADS.some((t) => t.id === raw.fil) ? { hex: raw.hex, fil: raw.fil } : null);

/** Ce que le carnet écrit de la fiche d'un modèle importé (dessin/registre.js) : ni images, ni feuille de patron. @param {object} model @returns {object} */
export function cutFrom({ layout, label, detail, hem, dosLu, cuff, sleeve, top, bottoms, teintes, bas, zones }) {
  const toile = Object.keys(PATRONS).find((name) => PATRONS[name].layout === layout);
  return { toile, label, detail, hem, dosLu: Boolean(dosLu), robe: bottoms === null, ...(cuff && { cuff, sleeve }), ...(top !== undefined && { top }), teintes, ...(bas && { bas }), zones: Object.fromEntries(Object.entries(zones).map(([id, { at, width }]) => [id, { at, width }])) };
}

/**
 * Relit une fiche rangée. @param {unknown} type @param {unknown} raw @returns {object|null} `null` si elle est abîmée
 */
export function readCut(type, raw) {
  if (!isDrawn(type) || !isObject(raw) || !Object.hasOwn(PATRONS, raw.toile) || !metres(raw.hem) || !Array.isArray(raw.teintes) || !isObject(raw.zones)) return null;
  const teintes = raw.teintes.slice(0, MOST_TONES).map(tone), bas = raw.bas ? tone(raw.bas) : null;
  if (!teintes.length || teintes.includes(null)) return null;
  const zones = Object.fromEntries(Object.entries(raw.zones).filter(([id, z]) => Object.hasOwn(ZONES, id) && isObject(z) && Array.isArray(z.at) && z.at.length === 2 && [...z.at, z.width].every((v) => Number.isFinite(v) && v >= 0 && v <= 1)).map(([id, { at, width }]) => [id, { at: [...at], width }]));
  const sleeved = metres(raw.cuff) && metres(raw.sleeve) && raw.cuff > 0;
  return { toile: raw.toile, label: words(raw.label) || (raw.robe ? 'Votre robe' : 'Votre haut'), detail: words(raw.detail), hem: raw.hem, dosLu: Boolean(raw.dosLu), robe: Boolean(raw.robe), ...(sleeved && { cuff: raw.cuff, sleeve: raw.sleeve }), ...(metres(raw.top) && { top: raw.top }), teintes, ...(bas && { bas }), zones };
}

/** La fiche comme le studio la lit. @param {object} cut @param {object} [images] `feuille`, `vignette` et `planche`, quand la tenue est dépliée */
export function modelFrom({ toile, robe, zones, ...cut }, images = {}) {
  return { ...cut, ...(robe && { bottoms: null }), layout: PATRONS[toile].layout, zones: Object.fromEntries(Object.entries(zones).map(([id, z]) => [id, { label: ZONES[id].label, shot: ZONES[id].shot, ...z }])), ...images };
}
/** L'inscrit parmi les modèles pour que la création puisse être relue. Une tenue déjà portée pendant la visite garde sa fiche entière. */
export function enrollCut(type, cut) { if (!Object.hasOwn(MODELS, type)) enroll(type, modelFrom(cut)); }
/** Un nom pour une tenue qu'on vient de coudre. */
export const newDrawn = () => `dessin-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8).padEnd(6, '0')}`;
