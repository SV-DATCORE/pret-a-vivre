// Le revers d'une tenue, comme un tissu à deux faces : même coupe, deux fils qui échangent leur place. Il se montre quand le mannequin a tourné le dos.
import { distance, hexToRgb, luminance } from '../core/color.js';
import { toneOf } from '../garment/design.js';
import { vesteOf } from '../garment/models.js';

const ALIKE = 60, BRIGHT = 0.2; // écart sous lequel deux teintes se confondent, et clarté à partir de laquelle un tissu est clair
const HALVES = ['rayures', 'bandes', 'moitie']; // motifs à parts presque égales : leur inverse leur ressemble, alors le revers est uni
// Le fil du dessous passe dessus. S'il ressemble trop à celui qu'il remplace, un fil qui tranche le remplace.
const exchange = (design, over, under) => {
  const [a, b] = [toneOf(design, over), toneOf(design, under)], worn = design[over] ?? 'noir';
  return design[under] !== worn && distance(hexToRgb(a), hexToRgb(b)) > ALIKE ? [design[under], worn] : [luminance(a) > BRIGHT ? 'noir' : 'ivoire', worn];
};

/**
 * Seconde version d'une création. Sous une veste, c'est la veste qui change : de dos, on ne voit qu'elle.
 * @param {object} design création, laissée telle quelle
 * @returns {object}
 */
export function reversed(design) {
  if (vesteOf(design)) {
    const [surtout, corps] = exchange(design, 'surtout', 'corps');
    return { ...design, surtout, corps, manches: design.manches === design.corps ? corps : design.manches };
  }
  const [corps, second] = exchange(design, 'corps', 'second');
  return { ...design, corps, second, motif: HALVES.includes(design.motif) ? 'uni' : design.motif, manches: { [design.second]: second, [design.corps]: corps }[design.manches] ?? design.manches };
}

/** @param {{ refresh: () => void }} options `refresh` : rhabille le mannequin quand la version change */
export function createRevers({ refresh }) {
  let turned = false, source = null, back = null;
  const set = (next) => { if (next !== turned) { turned = next; refresh(); } };
  return {
    /** La tenue à montrer : la création, ou son revers. @param {{ design: object }} look */
    of(look) {
      if (!turned) return look;
      if (look.design !== source) { source = look.design; back = reversed(source); }
      return { ...look, design: back };
    },
    /** Passe d'une version à l'autre. */
    turn() { set(!turned); },
    /** Rend la création telle qu'elle a été dessinée. */
    reset() { set(false); },
    /** Remet la création le temps d'un travail fait d'une traite, puis rend la version portée. @template T @param {() => T} work @returns {T} */
    asCreated(work) { const was = turned; set(false); try { return work(); } finally { set(was); } },
  };
}
