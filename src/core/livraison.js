// Les livraisons de l'atelier : chaque fichier est demandé une fois, et l'on sait à tout moment quelle part est arrivée.
import { line } from './reprise.js';

/** @typedef {{ url: string, size: number, parts?: { url: string, size: number }[] }} File adresse, et poids une fois décompressé ; `parts` : ses morceaux, s'il voyage en plusieurs fois */

/** @param {{ onProgress?: (share: number) => void, bring?: (file: File, onBytes: (got: number) => void) => Promise<ArrayBuffer> }} [options] `onProgress` : part reçue de tout ce qui est demandé, de 0 à 1 */
export function createDelivery({ onProgress = () => {}, bring = line.bring } = {}) {
  const under = new Map(), rows = new Map();
  const tell = () => { const all = [...rows.values()], size = all.reduce((n, r) => n + r.size, 0); if (size) onProgress(all.reduce((n, r) => n + Math.min(r.got, r.size), 0) / size); };
  const count = (url, row) => { rows.set(url, row); tell(); };
  function ask(file) {
    if (!under.has(file.url)) {
      rows.set(file.url, { size: file.size, got: 0 });
      under.set(file.url, bring(file, (got) => count(file.url, { size: file.size, got })).catch((e) => { under.delete(file.url); rows.delete(file.url); throw e; }));
    }
    return under.get(file.url);
  }
  return {
    /** Commande des fichiers d'avance. Un échec attend qu'on vienne prendre le fichier. @param {File[]} files */
    order(files) { files.forEach((file) => ask(file).catch(() => { /* redemandé par `take` */ })); },
    /** Prend un fichier, commandé ou non. Il n'est pas gardé : c'est à qui le prend de le ranger. @param {File} file @returns {Promise<ArrayBuffer>} */
    async take(file) { try { return await ask(file); } finally { under.delete(file.url); } },
  };
}
