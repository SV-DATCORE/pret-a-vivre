// Commande une pièce au Worker de fabrication. Il démarre à la première commande et sert ensuite pour toutes.
const start = () => new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });

/** @param {() => Worker} [open] remplaçable dans les tests */
export function createForge(open = start) {
  let worker = null, last = 0;
  const waiting = new Map();
  const stop = (message) => {
    worker?.terminate(); worker = null;
    waiting.forEach(({ reject }) => reject(new Error(message)));
    waiting.clear();
  };
  const listen = () => {
    worker = open();
    worker.addEventListener('message', ({ data: { id, piece, error } }) => {
      const order = waiting.get(id);
      waiting.delete(id);
      if (error) order?.reject(new Error(`La pièce n’a pas pu être fabriquée : ${error}`)); else order?.resolve(piece);
    });
    worker.addEventListener('error', () => stop('L’atelier de fabrication n’a pas démarré.'));
  };
  return {
    /**
     * @param {string} kind
     * @param {{ hauts: Record<string, object> }} sewn vêtements cousus ; seul celui qui est demandé part au Worker
     * @returns {Promise<object>} même forme que `geo.garments[kind]`
     */
    garment: (kind, sewn) => new Promise((resolve, reject) => {
      if (!worker) listen();
      waiting.set(++last, { resolve, reject });
      worker.postMessage({ id: last, kind, sewn: { hauts: { [kind]: sewn?.hauts?.[kind] } } });
    }),
    close: () => stop('Fabrication interrompue.'),
  };
}
