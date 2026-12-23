// Le vestiaire : la création en cours, retenue d'une visite à l'autre, celles que le visiteur a gardées, et les liens qu'il envoie ou reçoit.
import { INITIAL } from '../state.js';
import { KEPT } from '../vue/historique.js';
import { cleanCreation, cleanName, creationOf, nameFor, sameCreation, withoutCloth } from './creation.js';
import { markOf } from './griffe.js';
import { decodeLink, encodeLink } from './lien.js';

export const DRAFT = 'brouillon', LIMIT = 40;
const PAUSE = 700;
const START = cleanCreation(creationOf(INITIAL));
const CLOSED = 'Votre navigateur ne laisse rien garder ici, peut-être à cause de la navigation privée. Le lien, lui, contient toute la tenue.';
const FOREIGN = 'Cette pièce ne peut pas encore être gardée.';
const FORGETS = 'Votre navigateur ne retient plus votre création : son espace est peut-être plein. Partagez un lien pour ne pas la perdre.';
const UNTOUCHED = { creation: START, mark: '' };
const latest = (items) => [...items].sort((a, b) => b.date - a.date);

/**
 * @param {object} parts
 * @param {{ all: () => Promise<object[]>, put: (row: object) => Promise<void>, remove: (id: string) => Promise<void> }} parts.memory
 * @param {(logo: object) => Promise<object>} parts.prepare prépare un logo ; échoue s'il est illisible
 * @param {{ save: (logo: object) => Promise<Blob>, open: (file: Blob) => string, paint: (art: object) => Promise<Blob> }} parts.files
 * @param {() => Promise<Blob|null>} parts.photo portrait de la création en cours
 * @param {(message: string) => void} parts.warn prévient le visiteur
 */
export function createVestiaire({ store, memory, prepare, files, photo, warn = () => {}, report = () => {}, delay = PAUSE, now = Date.now }) {
  let items = [], gone = [], available = true, retained = true, awake = false, timer = 0, queue = Promise.resolve();
  // `lent` : création reçue ou reprise, que le visiteur n'a pas faite. `held` : la sienne n'a pas pu être rangée, le brouillon la garde encore.
  let lent = null, held = false;
  const listeners = new Set(), known = new Map(), rolls = new Map(); // logos importés : adresse → { file, mark } ; tissus photographiés : nom → image
  const tell = () => listeners.forEach((fn) => fn()), change = (next) => { items = latest(next); tell(); };
  const alike = (a, b) => a.mark === b.mark && sameCreation(a.creation, b.creation);
  const kept = (row) => items.find((i) => alike(i, row)), borrowed = (row) => Boolean(lent && alike(row, lent));
  const idOf = () => `${now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

  // --- Aller et retour entre l'atelier et la mémoire
  async function fileOf(logo) {
    if (!known.has(logo.src)) { const { program } = await prepare(logo); known.set(logo.src, { file: await files.save(logo), mark: markOf(program) }); }
    return known.get(logo.src);
  }
  /** L'image du tissu d'une création, `null` si elle n'en a pas. */
  async function clothOf({ design: { coupon } }) {
    if (!coupon?.id) return null;
    if (!rolls.has(coupon.id)) { const image = await files.saveCloth(coupon.id); if (!image) return null; rolls.set(coupon.id, image); }
    return rolls.get(coupon.id);
  }
  /** Déroule le tissu d'une création rangée. Illisible, il ne la retient pas : la pièce garde sa teinte. */
  async function unrolled({ creation, cloth }) {
    const { id } = creation.design.coupon ?? {};
    if (!id) return creation;
    try { if (!cloth) return withoutCloth(creation); await files.openCloth(id, cloth); rolls.set(id, cloth); return creation; } catch (e) { report(e); return withoutCloth(creation); }
  }
  async function rowOf(state) {
    const creation = cleanCreation(creationOf(state));
    if (!creation) return null;
    const { file = null, mark = '' } = creation.logo.kind === 'fichier' ? await fileOf(state.logo) : {}, cloth = await clothOf(creation);
    return { creation: cloth ? creation : withoutCloth(creation), file, mark, ...(cloth && { cloth }) };
  }
  /** La création prête à porter : son logo est rouvert et vérifié avant de toucher à quoi que ce soit. */
  async function wearable({ creation: kept, file, mark, cloth }) {
    const creation = await unrolled({ creation: kept, cloth });
    if (creation.logo.kind !== 'fichier') { await prepare(creation.logo); return creation; }
    const src = [...known].find(([, k]) => k.file === file)?.[0] ?? files.open(file), logo = { kind: 'fichier', src, vector: false };
    await prepare(logo);
    known.set(src, { file, mark });
    return { ...creation, logo };
  }
  const readRow = (row) => {
    const creation = cleanCreation(row?.creation);
    if (!creation || (creation.logo.kind === 'fichier' && !row.file)) return null;
    return { id: String(row.id), name: cleanName(row.name) || nameFor(creation, []), date: Number(row.date) || 0, creation, file: row.file ?? null, mark: row.mark ?? '', photo: row.photo ?? null, ...(row.cloth && { cloth: row.cloth }) };
  };
  async function add({ creation, file, mark, cloth }, portrait = null) {
    const item = { id: idOf(), date: now(), name: nameFor(creation, items.map((i) => i.name)), creation, file, mark, photo: portrait, ...(cloth && { cloth }) };
    await memory.put(item); change([item, ...items]);
    return item;
  }

  // --- La création en cours s'enregistre seule, un peu après le dernier geste
  const saveDraft = async () => {
    const row = await rowOf(store.get());
    if (!row || (held && borrowed(row))) return;
    await memory.put({ id: DRAFT, date: now(), ...row, lent: borrowed(row) }, { quiet: true });
    held = false;
  };
  const retain = (works) => { if (works === retained) return; retained = works; tell(); if (!works) warn(FORGETS); };
  const flush = () => { if (!timer) return; clearTimeout(timer); timer = 0; queue = queue.then(saveDraft).then(() => retain(true), (e) => { report(e); retain(false); }); };
  const later = () => { clearTimeout(timer); timer = setTimeout(flush, delay); };
  // Une pièce ou un corps qui n'a pas pu se charger est remplacé à l'écran, pas dans la mémoire : la création revient entière avec le réseau.
  store.subscribe((state, before, action) => { if (action !== 'refuse' && action !== 'withdraw' && awake && available && KEPT.some((k) => state[k] !== before[k])) later(); });

  /** Met une création à l'abri, sauf si elle l'est déjà ou si le visiteur n'y est pour rien. La limite ne compte pas ici : mieux vaut un cintre de trop. */
  async function stash(row, next) {
    if (alike(row, UNTOUCHED) || borrowed(row) || kept(row) || (next && alike(row, next))) return 'rien';
    try { await add(row); return 'rangee'; } catch (e) { report(e); return 'echec'; }
  }
  /** Porte une autre création, celle du visiteur d'abord rangée. @returns {Promise<{ stashed: boolean, lost: boolean }>} `lost` : elle n'a pas pu l'être */
  async function swap(row) {
    const worn = await wearable(row), mine = await rowOf(store.get()).catch((e) => { report(e); return null; }), fate = mine ? await stash(mine, row) : 'echec';
    lent = { creation: row.creation, mark: row.mark }; held = fate === 'echec';
    store.dispatch('adopt', worn);
    return { stashed: fate === 'rangee', lost: held };
  }
  async function reload() {
    const rows = await memory.all();
    change(rows.filter((r) => r.id !== DRAFT).map(readRow).filter(Boolean));
    return rows;
  }
  // Un autre onglet a gardé, renommé ou supprimé : la liste suit.
  memory.watch?.(() => (awake ? reload().catch(report) : undefined));
  const find = (id) => { const item = items.find((i) => i.id === id); if (!item) throw new Error('Cette création n’est plus dans le vestiaire.'); return item; };
  const linkOf = async (creation, logo) => encodeLink(creation, logo.kind === 'fichier' ? (await prepare(logo)).program : undefined);

  return {
    get items() { return items; }, get available() { return available; },
    /** La dernière création supprimée, qu'on peut encore remettre. */
    get removed() { return gone.at(-1) ?? null; },
    /** L'atelier retient-il vraiment la création en cours ? */
    get retained() { return available && retained; },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    flush, async idle() { flush(); await queue; },
    /** Relit la mémoire et remet la création de la dernière visite. @returns {Promise<boolean>} vrai si une création a été remise */
    async wake() {
      const at = creationOf(store.get());
      let rows = [];
      try { rows = await reload(); } catch (e) { available = false; report(e); tell(); return false; }
      const saved = rows.find((r) => r.id === DRAFT), draft = readRow(saved);
      const calm = () => KEPT.every((k) => store.get()[k] === at[k]);
      try {
        if (!draft || alike(draft, UNTOUCHED)) return false;
        const worn = await wearable(draft).catch((e) => { report(e); return null; });
        if (worn && calm()) { if (saved.lent) lent = draft; store.dispatch('adopt', worn); return true; }
        // Son logo ne s'ouvre plus, ou le visiteur a déjà commencé autre chose : elle l'attend dans le vestiaire.
        if (!saved.lent) await stash(draft);
      } catch (e) { report(e); } finally { awake = true; if (!calm()) later(); }
      return false;
    },
    /** Garde la création en cours. @returns {Promise<object>} la création gardée, avec `already` si elle l'était déjà */
    async keep() {
      if (!available) throw new Error(CLOSED);
      const row = await rowOf(store.get());
      if (!row) throw new Error(FOREIGN);
      const same = kept(row);
      if (same) return { ...same, already: true };
      if (items.length >= LIMIT) throw new Error(`Votre vestiaire est plein : ${LIMIT} créations. Supprimez-en une pour faire de la place.`);
      const portrait = await Promise.resolve(photo()).catch((e) => { report(e); return null; });
      try { return await add(row, portrait); } catch (e) { report(e); throw new Error('Cette création n’a pas pu être gardée : l’espace du navigateur est peut-être plein.', { cause: e }); }
    },
    /** Reprend une création gardée. */
    open: async (id) => swap(find(id)),
    async rename(id, wanted) {
      const name = cleanName(wanted);
      if (!name || name === find(id).name) return;
      // Supprimée entre-temps dans un autre onglet, elle ne doit pas revenir.
      await reload();
      const item = find(id);
      await memory.put({ ...item, name }); change(items.map((i) => (i.id === id ? { ...i, name } : i)));
    },
    async remove(id) { const item = find(id); await memory.remove(id); gone = [...gone, item]; change(items.filter((i) => i.id !== id)); },
    /** Remet la dernière création supprimée. */
    async restore() { const item = gone.at(-1); if (!item) return; await memory.put(item); gone = gone.slice(0, -1); change([item, ...items.filter((i) => i.id !== item.id)]); },
    /** Code de partage de la création en cours, ou d'une création gardée. */
    async link(id) {
      if (!id) { const state = store.get(); return linkOf(creationOf(state), state.logo); }
      const worn = await wearable(find(id));
      return linkOf(worn, worn.logo);
    },
    /** Une pièce de cette création est-elle coupée dans un tissu photographié ? Son image ne part pas avec le lien. @param {string} [id] la création en cours par défaut */
    clothed(id) { const { coupon } = (id ? find(id).creation : store.get()).design; return Boolean(coupon?.id && coupon.sur.length); },
    /** Porte la création reçue. Celle du visiteur est rangée d'abord. */
    async receive(code) {
      const { creation, art } = await decodeLink(code);
      return swap({ creation, file: art && await files.paint(art), mark: art ? markOf(art) : '' });
    },
  };
}
