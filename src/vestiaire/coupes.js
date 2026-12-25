// Les tenues nées d'un dessin, dans la mémoire de l'appareil. Chacune y est une seule fois, quel que soit le nombre de versions qui la portent.
const LOST = 'Cette tenue dessinée n’est plus dans la mémoire de cet appareil.', DAY = 864e5;

/**
 * @param {{ memory: { ids: Function, has: Function, get: Function, put: Function, remove: Function }, codec: { pack: (piece: object) => Promise<object>, unpack: (row: object) => Promise<object> }, now?: () => number }} parts
 *   `codec` : passe d'une pièce de l'atelier à une ligne de la mémoire, et retour (coupe-fichiers.js)
 */
export function createCuts({ memory, codec, now = Date.now }) {
  const waiting = new Map(), saved = new Set(), saving = new Map(), parents = new Map(); // cousues mais pas encore rangées ; rangées ; en cours ; tenue que chacune retouche
  async function put(type) {
    // Un autre onglet a pu la jeter : mieux vaut le dire que garder une page sans sa coupe.
    if (saved.has(type) && await memory.has(type)) return;
    const piece = waiting.get(type);
    if (piece) await memory.put({ id: type, date: now(), ...await codec.pack(piece) });
    else if (!await memory.has(type)) throw new Error(LOST);
    saved.add(type); waiting.delete(type);
  }
  return {
    /** Une tenue vient d'être cousue. @param {string} type @param {{ suite?: string|null }} piece `suite` : la tenue dont elle est une retouche */
    hold(type, piece) { waiting.set(type, piece); parents.set(type, piece.suite ?? null); },
    /** La tenue que celle-ci retouche, `null` si elle vient d'un nouveau dessin, `undefined` si elle n'est pas née pendant cette visite. */
    parent: (type) => parents.get(type),
    /** Est-elle à l'abri ? L'atelier peut alors l'oublier : elle reviendra. */
    holds: (type) => saved.has(type),
    /** L'atelier n'a plus de place pour elle, et la mémoire n'en a pas voulu. */
    forget(type) { waiting.delete(type); },
    /** Range la tenue si elle ne l'est pas déjà. */
    save(type) { if (!saving.has(type)) saving.set(type, put(type).finally(() => saving.delete(type))); return saving.get(type); },
    /** Rend la tenue entière. @param {string} type @returns {Promise<object>} */
    async open(type) {
      if (waiting.has(type)) return waiting.get(type);
      const row = await memory.get(type);
      if (!row) throw new Error(LOST);
      const piece = await codec.unpack(row); saved.add(type); return piece;
    },
    /** Le dessin d'où elle vient, tel que le visiteur l'a donné. @param {string} type @returns {Promise<Blob|null>} */
    async drawing(type) { const piece = waiting.get(type) ?? await memory.get(type); return piece?.recette?.image ?? null; },
    /**
     * Jette les tenues que plus rien ne porte. Chacune a un jour de grâce, compté depuis qu'on l'a vue seule : un autre onglet la coud peut-être encore, ou s'apprête à remettre sa page.
     * @param {Set<string>} used
     */
    async sweep(used) {
      for (const id of await memory.ids()) {
        const row = await memory.get(id);
        if (!row) continue;
        const { seule, ...rest } = row;
        if (used.has(id)) { if (seule) await memory.put(rest); } else if (now() - (seule ?? row.date) <= DAY) continue; else if (!seule) await memory.put({ ...row, seule: now() }); else { await memory.remove(id); saved.delete(id); }
      }
    },
  };
}
