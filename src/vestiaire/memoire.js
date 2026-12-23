// La mémoire du navigateur (IndexedDB) : des lignes entières, images comprises. Rien ne quitte l'appareil.
const BASE = 'pret-a-vivre', TABLE = 'creations', VERSION = 1, CHANGED = 'change';

const done = (request) => new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });

function openBase() {
  const request = indexedDB.open(BASE, VERSION);
  request.onupgradeneeded = () => request.result.createObjectStore(TABLE, { keyPath: 'id' });
  return done(request);
}

export function createMemory() {
  // Les autres onglets de l'atelier : chacun relit la liste quand l'un d'eux y touche.
  const tabs = 'BroadcastChannel' in window ? new BroadcastChannel(BASE) : null;
  let base = null;
  // Un échec n'est pas retenu : la prochaine demande réessaie.
  const open = () => (base ??= openBase().then((db) => { db.onversionchange = () => { db.close(); base = null; }; db.onclose = () => { base = null; }; return db; }).catch((e) => { base = null; throw e; }));
  // Demandé une fois, quand le visiteur garde quelque chose : le navigateur évite alors d'effacer ces données pour faire de la place.
  let asked = false;
  const settle = () => { if (asked) return; asked = true; navigator.storage?.persist?.().catch(() => { /* un refus ne change rien ici */ }); };
  async function write(work, quiet) {
    const deal = (await open()).transaction(TABLE, 'readwrite');
    work(deal.objectStore(TABLE));
    // La ligne n'est sûre qu'une fois la transaction close : c'est là que se voit un espace plein.
    await new Promise((resolve, reject) => { deal.oncomplete = resolve; deal.onerror = () => reject(deal.error); deal.onabort = () => reject(deal.error ?? new Error('Écriture interrompue.')); });
    if (!quiet) { settle(); tabs?.postMessage(CHANGED); }
  }
  return {
    all: async () => done((await open()).transaction(TABLE).objectStore(TABLE).getAll()),
    /** `quiet` : la liste des créations gardées n'a pas bougé. */
    put: (row, { quiet = false } = {}) => write((table) => table.put(row), quiet),
    remove: (id) => write((table) => table.delete(id)),
    watch(fn) { tabs?.addEventListener('message', fn); },
  };
}
