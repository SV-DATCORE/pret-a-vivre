// Commande l'établi, qui travaille dans son propre fil. Il démarre au premier dessin et sert ensuite pour tous.
const start = () => new Worker(new URL('./ouvrier.js', import.meta.url), { type: 'module' });
const DOWN = 'L’établi ne répond plus. Rouvrez votre dessin.', LONGEST = 90000; // au-delà, en millisecondes, il ne répondra plus

/**
 * @param {() => Promise<object>} supplies toiles et corps du mannequin, demandés au premier dessin
 * @param {() => Worker} [open] remplaçable dans les tests
 * @returns {{ ask: (order: 'lire'|'garder'|'retourner'|'trier'|'mesurer'|'coudre', value: object) => Promise<any>, close: () => void }} une erreur marquée `lost` veut dire que l'établi a tout perdu, le dessin compris
 */
export function createAtelier(supplies, open = start) {
  let worker = null, ready = null, last = 0;
  const waiting = new Map();
  const stop = (message) => { worker?.terminate(); worker = null; ready = null; waiting.forEach(({ reject }) => reject(Object.assign(new Error(message), { lost: true }))); waiting.clear(); };
  const send = (order, value) => new Promise((resolve, reject) => {
    const id = ++last, late = setTimeout(() => stop(DOWN), LONGEST), done = (end) => (value) => { clearTimeout(late); end(value); };
    waiting.set(id, { resolve: done(resolve), reject: done(reject) }); worker.postMessage({ id, order, value });
  });
  const wake = () => {
    worker = open();
    worker.addEventListener('message', ({ data: { id, result, error } }) => { const order = waiting.get(id); waiting.delete(id); if (error) order?.reject(new Error(error)); else order?.resolve(result); });
    worker.addEventListener('error', () => stop(DOWN));
    return supplies().then((parts) => send('atelier', parts));
  };
  return {
    // Si l'établi n'a pas pu s'ouvrir (réseau coupé), le prochain dessin réessaie.
    ask: async (order, value) => { ready ??= wake().catch((e) => { stop(e.message); throw e; }); await ready; return send(order, value); },
    close: () => stop('Le dessin a été refermé.'),
  };
}
