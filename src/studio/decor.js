// Les grands outils de couture viennent après la tenue : l'atelier ouvre sans eux, puis ils se posent dès que la scène est au calme.
import { once } from '../core/once.js';

const LOOK = 120; // entre deux regards sur la scène, en ms

/**
 * @param {{ stock: object, props: object, stage: object, hoop: object, compile: (o: object) => Promise<void>, quiet: () => boolean, shown: () => boolean, rest?: () => Promise<void> }} options
 *   `quiet` : rien ne bouge qu'un calcul pourrait gêner ; `shown` : le visiteur regarde l'atelier ; `rest` : attente avant de regarder de nouveau
 */
export function createDecor({ stock, props, stage, hoop, compile, quiet, shown, rest = () => new Promise((r) => { setTimeout(r, LOOK); }) }) {
  let file = null, curtain = true; // le rideau est baissé : rien à gêner, et rien ne bouge encore
  const calm = async () => { while (!curtain && !quiet()) await rest(); };
  const fetched = async () => { await (file ??= stock.decor().catch((e) => { file = null; throw e; })); };
  /** Les outils, prêts à servir mais pas encore posés. */
  const tools = once(async () => {
    await fetched();
    try { await props.add(await file); } catch (e) { file = null; throw e; }
    file = Promise.resolve(); // rangé : le fichier lui-même ne sert plus
  });
  /** Les mêmes, quand le visiteur les attend : leur fichier passe alors en même temps que les pièces choisies. */
  const awaited = () => { const ready = tools(); stock.hurryDecor(); return ready; };
  const settle = once(async () => {
    await fetched(); await calm(); await tools();
    for (const piece of [...stage.furnish(), hoop.furnish()]) await compile(piece);
    await calm();
    stage.land(!curtain && shown());
  });
  /** Les pose dans la salle. Tout est prêt avant d'être montré : l'écran ne se fige pas. */
  const place = () => { if (!curtain) stock.curtainUp(); return settle(); };
  /** Juste avant de lever le rideau. Déjà arrivés, à la seconde visite surtout, les outils sont là d'emblée ; sinon, ou abîmés, l'atelier ouvre sans eux. */
  async function open() {
    if (stock.decorated) await place().catch(() => { /* redemandé par le prochain `place` */ });
    curtain = false;
  }
  return { open, awaited, place };
}
