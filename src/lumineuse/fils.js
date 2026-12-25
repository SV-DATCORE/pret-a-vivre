// Le fil rouge de la table lumineuse : il trace le dessin, puis lace les pièces sur le mannequin et les serre.
import { Group, Vector3 } from 'three';
import { distance, hexToRgb } from '../core/color.js';
import { createRope } from '../scene/rope.js';
import { along } from './contours.js';
import { coutures, lacet } from './lacage.js';

const RED = '#c4172c', GOLD = '#f2b632', CLOSE = 70, TRACE = { radius: 0.0032, sides: 6, high: 0.0098 }, LACE = { radius: 0.0014, sides: 4, out: 0.0022 }, HELD = { radius: 0.0016, sag: 0.13 };
const SPOOL = { size: 0.115, at: [-0.79, 0.16] }; // la bobine, posée sur le cadre, à mi-hauteur : quand la table s'enfonce, elle part avec elle
/** Le fil rouge de la maison ; sur un tissu rouge, un fil d'or. @param {string} cloth couleur du tissu */
export const filDe = (cloth) => (distance(hexToRgb(cloth), hexToRgb(RED)) < CLOSE ? GOLD : RED);
/** N'affiche qu'une part d'un fil. */
const show = ({ mesh }, sides, from, to) => { const per = sides * 6, n = mesh.geometry.index.count / per; mesh.geometry.setDrawRange(Math.round(from * n) * per, Math.max(0, Math.round(to * n) - Math.round(from * n)) * per); };

/**
 * Le fil du traçage, dans le repère du verre.
 * @param {{ props: object, color: string, outline: number[][], seams: { line: number[][] }[] }} parts
 */
export function createTrace({ props, color, outline, seams }) {
  const root = new Group(), lines = [{ line: outline, closed: true }, ...seams.map(({ line }) => ({ line, closed: false }))].map(({ line, closed }) => {
    const rope = createRope({ segments: closed ? line.length : line.length - 1, radius: TRACE.radius, sides: TRACE.sides, color });
    rope.shape((t, out) => { const [x, y] = along(line, t, closed).at; out.set(x, y, TRACE.high); });
    root.add(rope.mesh); return { rope, line, closed };
  });
  const held = createRope({ segments: 26, radius: HELD.radius, sides: 5, color }), spool = props.spool(color, SPOOL.size), from = new Vector3(SPOOL.at[0] + 0.04, SPOOL.at[1], 0.1), to = new Vector3();
  spool.rotation.x = Math.PI / 2; spool.position.set(...SPOOL.at, 0.002); root.add(held.mesh, spool);
  return {
    root,
    set({ trace, coupe, papier }) {
      root.visible = true;
      // Le contour d'abord, les coutures des manches et de la jupe ensuite. Les ciseaux emportent le fil en passant.
      lines.forEach(({ rope }, i) => { const own = i ? Math.min(1, Math.max(0, trace * 1.15 - 0.15) * 1.2) : Math.min(1, trace * 1.08), eaten = i ? Math.min(1, Math.max(0, coupe - 0.72) * 5) : coupe; rope.mesh.visible = own > eaten; show(rope, TRACE.sides, Math.min(own, eaten), own); });
      held.mesh.visible = trace > 0 && trace < 1 && papier.la;
      if (!held.mesh.visible) return;
      const [x, y] = along(outline, Math.min(0.9999, trace * 1.08), true).at;
      to.set(x, y, TRACE.high); held.shape((t, out) => { out.lerpVectors(from, to, t); out.z += HELD.sag * 4 * t * (1 - t) ** 1.6; });
      spool.rotation.y = -trace * 26;
    },
    // Le bois et la forme de la bobine servent aussi au décor : seul son fil est à elle.
    dispose() { [...lines.map((l) => l.rope), held].forEach(({ mesh }) => { mesh.geometry.dispose(); mesh.material.dispose(); }); spool.thread.material.dispose(); },
  };
}

/**
 * Le fil du laçage, dans le repère de la salle : d'un bord à l'autre de chaque couture.
 * @param {{ geo: object, parts: Uint8Array, position: Float32Array, color: string }} tenue `position` : la tenue portée, au départ
 */
export function createLacet({ geo, parts, position, color }) {
  const root = new Group(), seams = coutures(geo, parts).map((chain) => { const stitches = lacet(chain, position), rope = createRope({ segments: stitches.length - 1, radius: LACE.radius, sides: LACE.sides, color }); root.add(rope.mesh); rope.mesh.castShadow = false; rope.mesh.material.transparent = true; return { chain, stitches, rope }; });
  root.visible = false; seams.forEach(({ rope }) => show(rope, LACE.sides, 0, 0)); // vide avant le premier point
  return {
    root,
    /** @param {{ lace: number, fil: number }} m @param {Float32Array} P points de la tenue, en ce moment @param {Float32Array} N leurs normales */
    set({ lace, fil }, P, N) {
      root.visible = lace > 0 && fil > 0;
      if (!root.visible) return;
      for (const { chain, stitches, rope } of seams) {
        const last = stitches.length - 1;
        rope.shape((t, out) => {
          const s = Math.min(last - 1e-6, t * last), n = Math.floor(s), g = s - n;
          out.set(0, 0, 0);
          for (const [{ k, f, side }, share] of [[stitches[n], 1 - g], [stitches[n + 1], g]]) for (const [pair, w] of [[chain[k], 1 - f], [chain[k + 1], f]]) {
            const d = 3 * pair[side], q = share * w;
            out.x += q * (P[d] + N[d] * LACE.out); out.y += q * (P[d + 1] + N[d + 1] * LACE.out); out.z += q * (P[d + 2] + N[d + 2] * LACE.out);
          }
        });
        show(rope, LACE.sides, 0, lace); rope.mesh.material.opacity = fil;
      }
    },
    dispose() { seams.forEach(({ rope }) => { rope.mesh.geometry.dispose(); rope.mesh.material.dispose(); }); },
  };
}
