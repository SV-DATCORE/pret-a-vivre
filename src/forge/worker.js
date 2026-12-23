// Fil d'exécution séparé : fabrique une pièce sans figer l'écran.
import { buffersOf } from '../core/geometry.js';
import { forgeGarment } from './index.js';

self.addEventListener('message', ({ data: { id, kind, sewn } }) => {
  try {
    const piece = forgeGarment(kind, sewn);
    self.postMessage({ id, piece }, { transfer: [...new Set(buffersOf(piece))] });
  } catch (e) {
    self.postMessage({ id, error: e instanceof Error ? e.message : String(e) });
  }
});
