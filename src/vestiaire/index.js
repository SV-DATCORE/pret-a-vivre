// La mémoire du carnet : la création en cours, retenue d'une visite à l'autre, les pages que le visiteur garde avec leurs versions, et les liens qu'il envoie ou reçoit.
import { INITIAL } from '../state.js';
import { KEPT } from '../vue/historique.js';
import { cleanCreation, cleanName, creationOf, nameFor, sameCreation } from './creation.js';
import { markOf } from './griffe.js';
import { createRows } from './lignes.js';
import { decodeLink, encodeLink } from './lien.js';
import { alike, cleanNote, latest, lastOf, LIMIT, newPage, putBack, readPage, readRow, typesIn, versionIn, VERSIONS, whereIs, withoutVersion, withVersion } from './pages.js';
import { isDrawn } from './patron.js';

export const DRAFT = 'brouillon';
export { LIMIT, VERSIONS };
const PAUSE = 700;
const UNTOUCHED = { creation: cleanCreation(creationOf(INITIAL)), mark: '' };
const CLOSED = 'Votre navigateur ne laisse rien garder ici, peut-être à cause de la navigation privée. Le lien, lui, contient toute la tenue.';
const FOREIGN = 'Cette pièce ne peut pas encore être gardée.', FULL = 'Cette création n’a pas pu être gardée : l’espace du navigateur est peut-être plein.';
const FORGETS = 'Votre navigateur ne retient plus votre création : son espace est peut-être plein. Partagez un lien pour ne pas la perdre.';
const GONE = 'Cette création n’est plus dans le carnet.', UNWRITTEN = 'Ce changement n’a pas pu être écrit : l’espace du navigateur est peut-être plein.';

/**
 * @param {object} parts
 * @param {{ all: () => Promise<object[]>, put: (row: object) => Promise<void>, remove: (id: string) => Promise<void> }} parts.memory
 * @param {object} parts.cuts les tenues nées d'un dessin (coupes.js)
 * @param {(logo: object) => Promise<object>} parts.prepare prépare un logo ; échoue s'il est illisible
 * @param {{ save: (logo: object) => Promise<Blob>, open: (file: Blob) => string, paint: (art: object) => Promise<Blob> }} parts.files
 * @param {() => Promise<{ photo: Blob|null, vignette?: Blob|null }>} parts.photo portrait de la création en cours, et sa vignette
 * @param {(message: string) => void} parts.warn prévient le visiteur
 */
export function createVestiaire({ store, memory, cuts, prepare, files, photo, warn = () => {}, report = () => {}, delay = PAUSE, now = Date.now }) {
  const rows = createRows({ prepare, files, cuts, report }), { rowOf, wearable } = rows;
  let items = [], gone = [], available = true, retained = true, awake = false, timer = 0, queue = Promise.resolve();
  // `lent` : création reçue ou reprise, que le visiteur n'a pas faite. `held` : la sienne n'a pas pu être rangée, le brouillon la garde encore.
  let lent = null, held = false;
  const listeners = new Set(), tell = () => listeners.forEach((fn) => { try { fn(); } catch (e) { report(e); } }), change = (next) => { items = latest(next); tell(); };
  const borrowed = (row) => Boolean(lent && alike(row, lent)), idOf = () => `${now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const portrait = async () => { try { return await photo(); } catch (e) { report(e); return { photo: null }; } };

  // --- La page où la création en cours s'écrit : la garder y ajoute une version. Chaque tenue se souvient de la sienne, pour que « Annuler » y ramène.
  const homes = new WeakMap([[store.get().design, null]]);
  let home = null;
  const settle = (id) => { home = id; homes.set(store.get().design, id); };
  const homePage = () => items.find((i) => i.id === home) ?? null;
  function follow({ design }, before, action) {
    if (design === before.design) return;
    if (homes.has(design)) { home = homes.get(design); return; }
    if (action === 'applyExample') home = null;
    // Un nouveau dessin ouvre une page ; une coupe retouchée reste sur celle du dessin.
    else if (isDrawn(design.type) && design.type !== before.design.type) {
      const parent = cuts.parent(design.type);
      if (parent !== before.design.type) home = (parent && items.find((i) => i.versions.some((v) => v.creation.design.type === parent))?.id) ?? null;
    }
    homes.set(design, home);
  }

  // --- La création en cours s'enregistre seule, un peu après le dernier geste
  const saveDraft = async () => {
    const row = await rowOf(store.get());
    if (!row || (held && borrowed(row))) return;
    await memory.put({ id: DRAFT, date: now(), ...row, lent: borrowed(row), page: home }, { quiet: true });
    held = false;
  };
  const retain = (works) => { if (works === retained) return; retained = works; tell(); if (!works) warn(FORGETS); };
  const flush = () => { if (!timer) return; clearTimeout(timer); timer = 0; queue = queue.then(saveDraft).then(() => retain(true), (e) => { report(e); retain(false); }); };
  const later = () => { clearTimeout(timer); timer = setTimeout(flush, delay); };
  store.subscribe((state, before, action) => {
    follow(state, before, action);
    // Une pièce ou un corps qui n'a pas pu se charger est remplacé à l'écran, pas dans la mémoire : la création revient entière avec le réseau.
    if (action !== 'refuse' && action !== 'withdraw' && awake && available && KEPT.some((k) => state[k] !== before[k])) later();
  });

  async function reload() {
    const all = await memory.all();
    change(all.filter((r) => r.id !== DRAFT).map(readPage).filter(Boolean));
    return all;
  }
  const find = (id, own) => { const page = items.find((i) => i.id === id), version = page && (own ? versionIn(page, own) : lastOf(page)); if (!version) throw new Error(GONE); return { page, version }; };
  // Les pages s'écrivent à la file : un nom et une note notés d'un même élan ne s'effacent pas l'un l'autre.
  let writing = Promise.resolve();
  const inTurn = (work) => { const job = writing.then(work); writing = job.catch(() => {}); return job; };
  /** Un changement demandé par le visiteur ; ce qui l'empêche lui est dit avec des mots à lui. */
  const asked = (work) => inTurn(work).catch((e) => { if (e.message === GONE) throw e; report(e); throw new Error(UNWRITTEN, { cause: e }); });
  const write = async (page) => { await memory.put(page); change([page, ...items.filter((i) => i.id !== page.id)]); return page; };
  /** Écrit une tenue dans le carnet : à la suite de la page `at`, ou sur une page neuve. */
  const place = (row, picture, at) => inTurn(async () => {
    // Un autre onglet a pu y écrire : on repart de ce que dit la mémoire.
    if (at) await reload();
    const page = at && items.find((i) => i.id === at.id && i.versions.length < VERSIONS), version = { id: idOf(), date: now(), ...row, ...picture };
    return write(page ? withVersion(page, version) : newPage({ id: idOf(), name: nameFor(row.creation, items.map((i) => i.name)), version }));
  });
  /** Met une création à l'abri, sauf si elle l'est déjà ou si le visiteur n'y est pour rien. Les limites ne comptent pas ici : mieux vaut une page de trop. */
  async function stash(row, { next = null, at = homePage(), picture = async () => ({ photo: null }) } = {}) {
    if (alike(row, UNTOUCHED) || borrowed(row) || whereIs(items, row) || (next && alike(row, next))) return 'rien';
    try { await place(row, await picture(), at); return 'rangee'; } catch (e) { report(e); return 'echec'; }
  }
  /** Porte une autre création, celle du visiteur d'abord rangée. @returns {Promise<{ stashed: boolean, lost: boolean }>} `lost` : elle n'a pas pu l'être */
  async function swap(row, id = null) {
    const worn = await wearable(row), mine = await rowOf(store.get()).catch((e) => { report(e); return null; }), fate = mine ? await stash(mine, { next: row, picture: portrait }) : 'echec';
    lent = { creation: row.creation, mark: row.mark }; held = fate === 'echec';
    store.dispatch('adopt', worn); settle(id); tell();
    return { stashed: fate === 'rangee', lost: held };
  }
  // Un autre onglet a gardé, renommé ou supprimé : la liste suit.
  memory.watch?.(() => (awake ? reload().catch(report) : undefined));
  const linkOf = async (creation, logo) => encodeLink(creation, logo.kind === 'fichier' ? (await prepare(logo)).program : undefined);
  /** Change une page. Supprimée entre-temps dans un autre onglet, elle ne doit pas revenir. */
  const edit = (id, patch) => asked(async () => { find(id); await reload(); const { page } = find(id); return write({ ...page, ...patch }); });

  return {
    get items() { return items; }, get available() { return available; },
    /** La dernière suppression, qu'on peut encore défaire. @returns {{ page: object, version: object|null }|null} */
    get removed() { return gone.at(-1) ?? null; },
    /** L'atelier retient-il vraiment la création en cours ? */
    get retained() { return available && retained; },
    /** La page de la création en cours, et celle de ses versions que porte le mannequin. @returns {{ page: object|null, version: object|null }} */
    get current() {
      const page = homePage(), state = store.get(), mark = rows.markIn(state), creation = page && cleanCreation(creationOf(state));
      return { page, version: (creation && page.versions.find((v) => v.mark === mark && sameCreation(v.creation, creation))) ?? null };
    },
    /** Empreinte du logo importé que porte cet état, `null` s'il n'a pas encore été rangé. */
    markOf: rows.markIn,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    flush, async idle() { flush(); await queue; },
    /** Relit la mémoire et remet la création de la dernière visite. @returns {Promise<boolean>} vrai si une création a été remise */
    async wake() {
      const at = creationOf(store.get());
      let all = [];
      try { all = await reload(); } catch (e) { available = false; report(e); tell(); return false; }
      const saved = all.find((r) => r.id === DRAFT), draft = readRow(saved), own = items.find((i) => i.id === saved?.page) ?? null;
      const calm = () => KEPT.every((k) => store.get()[k] === at[k]);
      // Ce que rien ne porte plus s'en va, sans faire attendre personne. On lit les lignes brutes : une page illisible porte encore ses coupes.
      const used = new Set(all.flatMap(typesIn));
      queue = queue.then(() => cuts.sweep(used)).catch(report);
      try {
        if (!draft || alike(draft, UNTOUCHED)) return false;
        const worn = await wearable(draft).catch((e) => { report(e); return null; });
        if (worn && calm()) { if (saved.lent) lent = draft; store.dispatch('adopt', worn); settle(own?.id ?? null); return true; }
        // Son logo ne s'ouvre plus, ou le visiteur a déjà commencé autre chose : elle l'attend dans le carnet.
        if (!saved.lent) await stash(draft, { at: own });
      } catch (e) { report(e); } finally { awake = true; if (!calm()) later(); }
      return false;
    },
    /**
     * Garde la création en cours : une version de plus sur sa page, ou une page neuve si elle n'en a pas. @param {{ apart?: boolean }} [how] `apart` : sur une page à elle
     * @returns {Promise<{ page: object, version: object, already?: boolean, fresh?: boolean }>} `already` : elle y était déjà ; `fresh` : la page vient d'être ouverte
     */
    async keep({ apart = false } = {}) {
      if (!available) throw new Error(CLOSED);
      const full = (e) => { report(e); throw new Error(FULL, { cause: e }); }, row = await rowOf(store.get()).catch(full);
      if (!row) throw new Error(FOREIGN);
      const same = apart ? null : whereIs(items, row, home), at = apart ? null : homePage();
      if (same) { settle(same.page.id); tell(); return { ...same, already: true }; }
      if (at && at.versions.length >= VERSIONS) throw new Error(`Cette page porte déjà ${VERSIONS} versions. Supprimez-en une, ou gardez la tenue sur une nouvelle page.`);
      if (!at && items.length >= LIMIT) throw new Error(`Votre carnet est plein : ${LIMIT} pages. Supprimez-en une pour faire de la place.`);
      const page = await place(row, await portrait(), at).catch(full);
      settle(page.id); later(); tell();
      return { page, version: lastOf(page), fresh: page.id !== at?.id };
    },
    /** Reprend une version gardée, la dernière de sa page si on n'en nomme aucune. @param {string} id @param {string} [own] */
    async open(id, own) { const { version } = find(id, own); return swap(version, id); },
    /** Une version gardée, prête à porter, sans l'enfiler. @param {string} id @param {string} [own] */
    show: async (id, own) => wearable(find(id, own).version),
    /** Le dessin d'où vient une tenue. @param {string} type @returns {Promise<Blob|null>} */
    drawing: (type) => cuts.drawing(type),
    async rename(id, wanted) { const name = cleanName(wanted); if (name && name !== find(id).page.name) await edit(id, { name }); },
    async note(id, text) { const note = cleanNote(text); if (note !== find(id).page.note) await edit(id, { note }); },
    /** Supprime une page entière, ou une de ses versions. La dernière version emporte la page. @param {string} id @param {string} [own] */
    remove: (id, own) => asked(async () => {
      find(id, own); await reload();
      const { page, version } = find(id, own), rest = own ? withoutVersion(page, own) : null;
      if (rest) await write(rest); else { await memory.remove(id); change(items.filter((i) => i.id !== id)); }
      gone = [...gone, { page, version: rest ? version : null }]; tell();
    }),
    /** Défait la dernière suppression. @returns {Promise<{ page: object, version: object|null }|undefined>} */
    restore: () => asked(async () => {
      const last = gone.at(-1);
      if (!last) return undefined;
      const there = items.find((i) => i.id === last.page.id), page = !last.version ? last.page : there ? putBack(there, last.version) : { ...last.page, versions: [last.version] };
      await write(page); gone = gone.slice(0, -1); tell();
      return { page, version: last.version };
    }),
    /** Code de partage de la création en cours, ou d'une version gardée. */
    async link(id, own) {
      if (!id) { const state = store.get(); return linkOf(creationOf(state), state.logo); }
      const worn = await wearable(find(id, own).version);
      return linkOf(worn, worn.logo);
    },
    /** Une pièce de cette création est-elle coupée dans un tissu photographié ? Son image ne part pas avec le lien. La création en cours par défaut. */
    clothed(id, own) { const { coupon } = (id ? find(id, own).version.creation : store.get()).design; return Boolean(coupon?.id && coupon.sur.length); },
    /** Porte la création reçue. Celle du visiteur est rangée d'abord. */
    async receive(code) {
      const { creation, art } = await decodeLink(code);
      return swap({ creation, file: art && await files.paint(art), mark: art ? markOf(art) : '' });
    },
  };
}
