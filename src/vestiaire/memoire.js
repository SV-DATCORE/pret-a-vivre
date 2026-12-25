// La mémoire du navigateur (IndexedDB) : des lignes entières, images comprises. Rien ne quitte l'appareil.
// `creations` : les pages du carnet et la création en cours ; `coupes` : les tenues nées d'un dessin, chacune une seule fois, quel que soit le nombre de versions qui la portent.
const BASE = 'pret-a-vivre', PAGES = 'creations', CUTS = 'coupes', VERSION = 2, CHANGED = 'change';

const done = (request) => new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });

function openBase() {
  const request = indexedDB.open(BASE, VERSION);
  request.onupgradeneeded = () => { const { result } = request; [PAGES, CUTS].filter((name) => !result.objectStoreNames.contains(name)).forEach((name) => result.createObjectStore(name, { keyPath: 'id' })); };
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
  const read = async (name, ask) => done(ask((await open()).transaction(name).objectStore(name)));
  async function write(name, work) {
    const deal = (await open()).transaction(name, 'readwrite');
    work(deal.objectStore(name));
    // La ligne n'est sûre qu'une fois la transaction close : c'est là que se voit un espace plein.
    await new Promise((resolve, reject) => { deal.oncomplete = resolve; deal.onerror = () => reject(deal.error); deal.onabort = () => reject(deal.error ?? new Error('Écriture interrompue.')); });
  }
  const pages = async (work, quiet) => { await write(PAGES, work); if (!quiet) { settle(); tabs?.postMessage(CHANGED); } };
  return {
    all: () => read(PAGES, (table) => table.getAll()),
    /** `quiet` : la liste des créations gardées n'a pas bougé. */
    put: (row, { quiet = false } = {}) => pages((table) => table.put(row), quiet),
    remove: (id) => pages((table) => table.delete(id)),
    /** Les tenues dessinées, chacune sous le nom de sa pièce. */
    cuts: {
      ids: () => read(CUTS, (table) => table.getAllKeys()),
      has: async (id) => Boolean(await read(CUTS, (table) => table.count(id))),
      get: (id) => read(CUTS, (table) => table.get(id)),
      put: (row) => write(CUTS, (table) => table.put(row)),
      remove: (id) => write(CUTS, (table) => table.delete(id)),
    },
    watch(fn) { tabs?.addEventListener('message', fn); },
  };
}
