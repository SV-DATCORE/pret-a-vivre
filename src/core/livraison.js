// Les livraisons de l'atelier : chaque fichier est demandé une fois, et l'on sait à tout moment quelle part est arrivée.
import { joined } from './plis.js';

/** @typedef {{ url: string, size: number }} File adresse, et poids une fois décompressé */

/** @param {{ onProgress?: (share: number) => void, get?: typeof fetch }} [options] `onProgress` : part reçue de tout ce qui est demandé, de 0 à 1 */
export function createDelivery({ onProgress = () => {}, get = (url) => fetch(url) } = {}) {
  const under = new Map(), rows = new Map();
  const tell = () => { const all = [...rows.values()], size = all.reduce((n, r) => n + r.size, 0); if (size) onProgress(all.reduce((n, r) => n + Math.min(r.got, r.size), 0) / size); };
  const count = (url, row) => { rows.set(url, row); tell(); };
  async function bring({ url, size }) {
    const response = await get(url);
    if (!response.ok) throw new Error(`Un fichier de l’atelier est introuvable (${response.status}).`);
    if (!response.body) { const whole = await response.arrayBuffer(); count(url, { size, got: size }); return whole; }
    const reader = response.body.getReader(), chunks = [];
    for (let got = 0; ;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value); got += value.length; count(url, { size, got });
    }
    count(url, { size, got: size });
    return joined(chunks);
  }
  function ask(file) {
    if (!under.has(file.url)) {
      rows.set(file.url, { size: file.size, got: 0 });
      under.set(file.url, bring(file).catch((e) => { under.delete(file.url); rows.delete(file.url); throw e; }));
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
