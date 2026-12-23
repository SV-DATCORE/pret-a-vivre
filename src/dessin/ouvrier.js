// Fil d'exécution séparé : lit le dessin et coud la tenue sans figer l'écran. Rien ne quitte l'appareil.
import { buffersOf } from '../core/geometry.js';
import { createEtabli } from './etabli.js';

const LOST = 'L’atelier n’a pas su aller au bout avec cette image. Changez un réglage, ou essayez une autre image.';
let etabli = null, own = new Set();
const orders = { atelier(parts) { etabli = createEtabli(parts); own = new Set(buffersOf(parts)); return true; } };
// La pièce cousue part sans être recopiée, sauf ce qu'elle partage avec les toiles : l'établi en aura encore besoin.
const leaving = ({ geo, sheet }) => [...new Set(buffersOf({ geo, sheet }))].filter((b) => !own.has(b));

self.addEventListener('message', ({ data: { id, order, value } }) => {
  try {
    const result = (orders[order] ?? etabli[order])(value);
    self.postMessage({ id, result }, { transfer: order === 'coudre' ? leaving(result) : [] });
  } catch (e) {
    // Nos refus sont écrits pour le visiteur ; une panne du navigateur ne l'est pas.
    const ours = e?.constructor === Error; if (!ours) console.error(e);
    self.postMessage({ id, error: ours ? e.message : LOST });
  }
});
