// Aller et retour entre l'atelier et la mémoire : ce qu'il faut ranger d'une tenue pour la porter de nouveau, et le chemin inverse.
import { isImported, MODELS } from '../garment/models.js';
import { cleanCreation, creationOf, withoutCloth } from './creation.js';
import { markOf } from './griffe.js';
import { cutFrom } from './patron.js';

/** @param {{ prepare: Function, files: object, cuts: object, report: (e: Error) => void }} parts voir `createVestiaire` */
export function createRows({ prepare, files, cuts, report }) {
  const known = new Map(), rolls = new Map(); // logos importés : adresse → { file, mark } ; tissus photographiés : nom → image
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
  return {
    /** Empreinte du logo importé que porte l'atelier, `null` s'il n'a pas encore été rangé. */
    markIn: ({ logo }) => (logo.kind === 'fichier' ? known.get(logo.src)?.mark ?? null : ''),
    /** La tenue portée, prête à ranger. Sa coupe est mise à l'abri d'abord, si elle vient d'un dessin. @returns {Promise<object|null>} `null` si l'atelier ne sait pas la garder */
    async rowOf(state) {
      const creation = cleanCreation(creationOf(state));
      if (!creation) return null;
      const { type } = creation.design, drawn = isImported(type) ? cutFrom(MODELS[type]) : null;
      if (drawn) await cuts.save(type);
      const { file = null, mark = '' } = creation.logo.kind === 'fichier' ? await fileOf(state.logo) : {}, cloth = await clothOf(creation);
      return { creation: cloth ? creation : withoutCloth(creation), file, mark, ...(cloth && { cloth }), ...(drawn && { patron: drawn }) };
    },
    /** La création prête à porter : son logo est rouvert et vérifié avant de toucher à quoi que ce soit. */
    async wearable({ creation: kept, file, mark, cloth }) {
      const creation = await unrolled({ creation: kept, cloth });
      if (creation.logo.kind !== 'fichier') { await prepare(creation.logo); return creation; }
      const src = [...known].find(([, k]) => (mark ? k.mark === mark : k.file === file))?.[0] ?? files.open(file), logo = { kind: 'fichier', src, vector: false };
      await prepare(logo);
      known.set(src, { file, mark });
      return { ...creation, logo };
    },
  };
}
