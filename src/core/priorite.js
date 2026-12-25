// L'ordre de passage sur la ligne : ce que le visiteur attend part tout de suite, le reste se glisse dans les creux.
const ABREAST = 2; // travaux sans urgence menés de front : l'un voyage pendant que l'autre se demande

/** @param {{ abreast?: number }} [options] */
export function createRanks({ abreast = ABREAST } = {}) {
  let queue = [], pressed = 0, running = 0, width = abreast;
  const next = () => { while (!pressed && running < width && queue.length) { const [{ go }, ...left] = queue; queue = left; running += 1; go(false); } };
  /** Un travail attendu : rien d'autre ne commence tant qu'il dure. @template T @param {() => Promise<T>} work @returns {Promise<T>} */
  async function first(work) { pressed += 1; try { return await work(); } finally { pressed -= 1; next(); } }
  return {
    first,
    /**
     * Un travail qui cède la place : il commence quand plus rien de pressé n'est en route.
     * @template T @param {(awaited: boolean) => Promise<T>} work `awaited` : on s'est mis à l'attendre @param {string} [name] ce qu'il sert à apporter, pour `hurry` @returns {Promise<T>}
     */
    async spare(work, name) {
      if (await new Promise((go) => { queue = [...queue, { go, name }]; next(); })) return first(() => work(true));
      try { return await work(false); } finally { running -= 1; next(); }
    },
    /** Change le nombre de travaux sans urgence menés de front ; sans nombre, revient à celui du départ. @param {number} [count] */
    widen(count = abreast) { width = count; next(); },
    /** Quelqu'un attend maintenant ces travaux-là : ceux qui patientaient partent tout de suite. @param {string} name */
    hurry(name) { const called = queue.filter((job) => job.name === name); queue = queue.filter((job) => job.name !== name); called.forEach(({ go }) => go(true)); },
  };
}
