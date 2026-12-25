// Ce que la fenêtre du patron dit et montre avant le téléchargement : le papier du pays, le nombre de pages, le tissu à acheter et l'aperçu de la feuille.
import { PAPIERS } from './dossier.js';
import { codeDe, TUILE } from './planche.js';

// Pays où l'on imprime sur du papier Lettre ; partout ailleurs, c'est de l'A4.
const LETTRE = ['US', 'CA', 'MX', 'HT', 'DO', 'PR', 'CO', 'VE', 'CL', 'PH', 'GT', 'CR', 'PA', 'SV', 'HN', 'NI'];
const ENTRE = 60; // entre deux grandes feuilles de l'aperçu, en millimètres

/** Papier proposé d'abord. @param {readonly string[]} [langues] langues du navigateur */
export const papierPour = (langues = []) => (LETTRE.includes(langues.map((l) => /[-_]([A-Z]{2})\b/i.exec(l)?.[1].toUpperCase()).find(Boolean)) ? 'lettre' : 'a4');
const nombre = (v) => v.toFixed(1).replace('.', ',').replace(/,0$/, ''), lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);

/** Le tissu de chaque vêtement. @param {{ nom: string, metrages: (object|null)[] }[]} vetements */
export const tissus = (vetements) => `Tissu : ${vetements.map(({ nom, metrages }) => { const m = metrages.find(Boolean); return m ? `${lower(nom)}, ${nombre(m.metres)} m en ${Math.round(100 * m.laize)} cm` : `${lower(nom)}, une laize de 150 cm ou plus`; }).join(' ; ')}.`;
/** Ce qu'il faudra imprimer. @param {{ feuille: object|null }} range @param {keyof typeof PAPIERS} papier */
export function impression({ feuille }, papier) {
  if (!feuille) return 'Rien à imprimer à l’échelle 1 : tout se trace sur le tissu, d’après les mesures.';
  const { rouleau } = PAPIERS[papier];
  if (rouleau) return `${feuille.hauts.length > 1 ? `${feuille.hauts.length} feuilles` : 'Une feuille'} de 90 cm de large, ${nombre(feuille.hauts.reduce((s, h) => s + h, 0))} m en tout.`;
  return feuille.pages.length > 1 ? `${feuille.pages.length} pages à assembler.` : 'Une seule page.';
}

/**
 * L'aperçu de la feuille, en millimètres, l'origine en haut à gauche.
 * @param {{ vetements: object[], feuille: object|null }} range @param {keyof typeof PAPIERS} papier
 * @returns {{ w: number, h: number, pages: { x: number, y: number, w: number, h: number, code: string, vide: boolean }[], pieces: { nom: string, d: string }[] }|null}
 */
export function apercu({ vetements, feuille }, papier) {
  if (!feuille) return null;
  const { rouleau } = PAPIERS[papier], [tw, th] = TUILE, wide = rouleau ? 1000 * rouleau : feuille.colonnes * tw, h = rouleau ? Math.max(...feuille.hauts) * 1000 : feuille.rangs * th, left = (s) => s * (wide + ENTRE), printed = new Set(feuille.pages.map((p) => codeDe(p, feuille.rangs)));
  const pages = rouleau ? feuille.hauts.map((high, s) => ({ x: left(s), y: h - 1000 * high, w: wide, h: 1000 * high, code: '', vide: false }))
    : Array.from({ length: feuille.rangs * feuille.colonnes }, (_, i) => { const rang = feuille.rangs - 1 - Math.floor(i / feuille.colonnes), colonne = i % feuille.colonnes, code = codeDe({ rang, colonne }, feuille.rangs); return { x: colonne * tw, y: h - (rang + 1) * th, w: tw, h: th, code, vide: !printed.has(code) }; });
  const pieces = vetements.flatMap((v) => v.pieces).map((p, i) => { const { dx, dy, feuille: s } = feuille.poses[i]; return { nom: p.nom, d: `M${p.coupe.map(([x, y]) => `${Math.round(1000 * (x + dx) + left(s))} ${Math.round(h - 1000 * (y + dy))}`).join('L')}Z` }; });
  return { w: rouleau ? left(feuille.hauts.length) - ENTRE : wide, h, pages, pieces };
}
