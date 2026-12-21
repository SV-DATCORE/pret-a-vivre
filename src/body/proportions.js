// Du repère du patron à la silhouette adulte du studio (environ 1,80 m).
// Le corps, les volumes de collision, les vêtements et le squelette partagent ces repères.
import { clamp, lerp, smoothstep } from '../core/sdf.js';

const SHOULDER = [0.178, 1.412], DIR = [Math.sin((40 * Math.PI) / 180), -Math.cos((40 * Math.PI) / 180)];
const LIFT = [[0, 0], [.13, 0], [.505, .025], [.765, .071], [.93, .061], [1.22, .046], [1.4, .045], [1.49, .044], [1.552, .01], [2, .01]];
const SLOPE = .021, UPPER = { from: .135, to: .285, grow: .036 }, FORE = { from: .3, to: .53, grow: .006 };

const lift = (y) => {
  const i = Math.max(1, LIFT.findIndex(([h]) => h >= y)), [a, b] = [LIFT[i - 1], LIFT[i]];
  return lerp(a[1], b[1], clamp((y - a[0]) / (b[0] - a[0])));
};
const reach = (t) => [UPPER, FORE].reduce((s, { from, to, grow }) => s + grow * clamp((t - from) / (to - from)), 0);
const TOP = lift(SHOULDER[1]) - SLOPE;

/** Hauteur réelle d'un niveau du patron, sur l'axe du corps. */
export const level = (y) => y + lift(y);

/**
 * Place un point du patron sur le corps aux proportions humaines.
 * @param {number[]} p point [x, y, z] du patron
 * @returns {number[]}
 */
export function humanize([x, y, z]) {
  const side = x < 0 ? -1 : 1, ax = Math.abs(x), dx = ax - SHOULDER[0], dy = y - SHOULDER[1];
  const t = dx * DIR[0] + dy * DIR[1], n = -dx * DIR[1] + dy * DIR[0];
  // Le bras suit l'épaule d'un bloc, puis s'allonge le long de son axe.
  const arm = smoothstep(-0.17, -0.11, n) * smoothstep(0, 0.06, t) * smoothstep(0.17, 0.24, ax), far = Math.max(arm, smoothstep(0.3, 0.38, ax)), along = reach(t) * far;
  const shoulder = smoothstep(.06, SHOULDER[0], ax) * smoothstep(1.25, 1.408, y) * smoothstep(1.55, 1.49, y);
  return [side * (ax + DIR[0] * along), y + lerp(lift(y) - SLOPE * shoulder, TOP, far) + DIR[1] * along, z];
}

// Normale après déformation : on déplace deux tangentes et on reprend leur produit vectoriel.
export function humanizeNormal(p, n, e = 1e-3) {
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };
  const u = unit(cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), v = cross(n, u);
  const push = (d) => { const a = humanize(p.map((c, i) => c + d[i] * e)), b = humanize(p.map((c, i) => c - d[i] * e)); return a.map((c, i) => c - b[i]); };
  return unit(cross(push(u), push(v)));
}
