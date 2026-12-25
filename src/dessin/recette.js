// La recette d'une tenue dessinée : l'image du visiteur, comment on l'a lue, et chacun de ses réglages. De quoi rouvrir la table de coupe là où on l'avait laissée.

/** Réglages de départ d'une image qu'on vient de lire. @param {object} seen ce que rend l'établi */
export const planOf = ({ swatches, pins, bustier, manches, dos }) => ({ on: swatches.map((s) => s.on), touches: [], pins, moved: false, bustier, manches, symetrie: true, traits: true, ampleur: 1, ourlet: null, encolure: null, piece: null, verso: dos, dos: dos ? 'dessin' : 'copie' });
/** La part des réglages que l'établi demande. */
export const wishOf = ({ on, touches, pins, bustier, manches, symetrie, ampleur, ourlet, encolure, piece }) => ({ on, touches, pins, bustier, manches: manches && !bustier, symetrie, ampleur, ourlet, encolure, piece });

const isPoint = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
const sameKeys = (a, b) => { const [one, two] = [a, b].map((o) => Object.keys(o ?? {}).sort()); return one.length === two.length && one.every((k, i) => k === two[i]); };
/** Faut-il trier de nouveau avant de reprendre ces réglages ? @param {object} kept réglages gardés @param {object} fresh ceux de l'image relue */
export const resorted = (kept, fresh) => Boolean(kept?.touches?.length) || (Array.isArray(kept?.on) && kept.on.some((v, i) => v !== fresh.on[i]));
/**
 * Les réglages gardés, posés sur l'image relue. Si elle ne se lit plus pareil, ce qu'on y lit aujourd'hui l'emporte.
 * @param {object} kept réglages gardés @param {object} seen ce que rend l'établi @returns {object}
 */
export function resumed(kept, seen) {
  const fresh = planOf(seen);
  if (!kept || !Array.isArray(kept.on) || kept.on.length !== fresh.on.length || !sameKeys(kept.pins, fresh.pins) || !Object.values(kept.pins ?? {}).every(isPoint)) return fresh;
  return Object.fromEntries(Object.keys(fresh).map((key) => [key, kept[key] === undefined ? fresh[key] : kept[key]]));
}
