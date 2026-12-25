// Charge les silhouettes à la demande (une seule fois chacune, et le corps de base sans rien télécharger), puis change le corps.
import { BASE, createSilhouette, PLAIN } from '../body/silhouettes.js';
import { loadGeometry } from '../core/geometry.js';

const FILES = import.meta.glob('../assets/silhouettes/*.bin', { query: '?plie', import: 'default', eager: true });

/** @param {object} geo contenu de geometrie.bin @returns {(id: string) => Promise<object>} */
export function createCasting(geo) {
  const known = new Map([[BASE, Promise.resolve(PLAIN)]]);
  return (id) => {
    if (!known.has(id)) {
      const url = FILES[`../assets/silhouettes/${id}.bin`];
      if (!url) return Promise.reject(new Error(`Silhouette inconnue : ${id}.`));
      // Un chargement raté se retente au choix suivant.
      known.set(id, loadGeometry(url).then((file) => createSilhouette(id, geo, file)).catch((e) => { known.delete(id); throw e; }));
    }
    return known.get(id);
  };
}

const MISSING = 'Cette silhouette n’a pas pu être chargée. Vérifiez la connexion, puis réessayez.';
/**
 * Change le corps dès que son fichier est là. Seul le dernier choix compte ; un fichier absent rend le corps précédent.
 * @param {{ store: object, casting: (id: string) => Promise<object>, worn: () => object, wear: (silhouette: object) => void, report: (e: Error) => void }} options
 */
export function createRecast({ store, casting, worn, wear, report }) {
  let last = Promise.resolve(), waiting = 0;
  const current = (id) => store.get().silhouette === id;
  const change = async (id) => {
    try {
      const silhouette = await casting(id);
      if (current(id) && worn() !== silhouette) wear(silhouette);
    } catch (e) {
      console.error(e);
      if (!current(id)) return; // un autre corps a été choisi entre-temps
      report(new Error(MISSING, { cause: e }));
      store.dispatch('withdraw', worn().id);
    }
  };
  return {
    to(id) { const mine = ++waiting; last = change(id).finally(() => { if (mine === waiting) waiting = 0; }); },
    /** Le corps affiché n'est pas encore celui qui est choisi. */
    get busy() { return waiting > 0; },
    settled: () => last,
  };
}
