// Prépare une veste cousue dans Blender (tools/couture/vestes.py) : elle suit le buste et les bras de près, et ses pans restent libres.
import { onPattern } from '../body/proportions.js';
import { smoothstep } from '../core/sdf.js';
import { VESTES, vesteUV } from '../garment/vestes.js';
import { collarPart } from './col.js';
import { finished, wornWeights } from './garment.js';
import { points } from './mesh.js';
import { hanging } from './souple.js';

const SNUG = .0015, SLEEVE = .018, CHEST = .012;
const laid = ({ pattern, piece }) => Float32Array.from(Array.from(piece, (p, i) => vesteUV(p, pattern[2 * i], pattern[2 * i + 1])).flat());

/** Liberté du drap : presque nulle aux épaules, plus grande dans les pans, qui s'ouvrent sous le bouton. */
function slackOf({ simIndex, piece, pattern, position }, { hem, sway }) {
  const slack = new Float32Array(position.length / 3).fill(1);
  simIndex.forEach((s, i) => {
    const h = pattern[2 * i + 1], free = piece[i] > 1 ? smoothstep(0, .55, h) * SLEEVE : smoothstep(1.42, 1.08, h) * CHEST + smoothstep(1.08, hem, h) * sway;
    slack[s] = Math.min(slack[s], SNUG + free);
  });
  return slack;
}

/**
 * @param {string} kind veste du registre (src/garment/vestes.js)
 * @param {{ vestes: Record<string, object> }} sewn contenu de tools/couture/couture.bin, lu par `parseGeometry`
 */
export function forgeVeste(kind, sewn) {
  const part = sewn.vestes?.[kind], sheet = VESTES[kind];
  if (!part || !sheet) throw new Error(`Veste inconnue : ${kind}`);
  // Un manteau pend du bassin, comme une jupe : lié aux cuisses, son pan se froisserait à chaque pas.
  const worn = wornWeights(part), at = points(part.position).map(onPattern), weights = sheet.around ? worn.map((w, i) => hanging(w, at[i][0], at[i][1], sheet.follow)) : worn;
  return finished(part, { uv: laid(part), slack: slackOf(part, sheet), weights, collar: collarPart(part, weights), collarLine: laid(part.border) });
}
