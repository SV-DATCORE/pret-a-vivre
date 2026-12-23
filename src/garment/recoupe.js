// Retaille une pièce déjà cousue : ourlet, manches, encolure, ampleur. Raccourcir fait glisser les points le long du patron, sur la surface même
// du tissu : rien ne peut alors percer. Allonger prolonge le tissu dans la direction où il tombait. Le patron suit : motifs et logos restent en place.
import { clamp, lerp, smoothstep } from '../core/sdf.js';
import { REGION } from './atlas.js';

const LINES = 96, BINS = 48; // finesse des bords d'une pièce et de son ourlet
const EDGE = 0.05; // longueur de couture dont on prolonge la direction sous son dernier point, en mètres
const LEAN = 0.05, SPREAD = 0.06; // longueur de tissu dont on lit la chute au-dessus d'un ourlet, et largeur sur laquelle on la moyenne, en part de la pièce
const PLUNGE = 0.17; // sous l'encolure, hauteur de tissu qui se partage la descente du bord
const HIPS = 0.10; // sous la taille, l'ampleur d'un bas ne change pas encore

/** Ce que le patron d'une pièce dit une fois pour toutes : ses morceaux, leurs bords, leurs coutures. Gardé par pièce, il ne se recalcule pas à chaque geste. */
const known = new WeakMap();
export function panelsOf(part, layout) {
  if (known.has(part.uv)) return known.get(part.uv);
  const { uv, index, simIndex, simTris } = part, faces = index.subarray(0, simTris.length), size = layout.size, count = simIndex.length;
  const root = Int32Array.from({ length: count }, (_, i) => i), top = (i) => { while (root[i] !== i) { root[i] = root[root[i]]; i = root[i]; } return i; };
  for (let t = 0; t < faces.length; t += 3) { const a = top(faces[t]); root[top(faces[t + 1])] = a; root[top(faces[t + 2])] = a; }
  const free = freeEdges(simTris), groups = new Map(), region = (i) => layout.find([uv[2 * i], uv[2 * i + 1]])?.id;
  const used = new Uint8Array(count); faces.forEach((i) => { used[i] = 1; });
  for (let t = 0; t < faces.length; t += 3) { const key = top(faces[t]); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(t); }
  const panels = [...groups.values()].map((list) => {
    const points = [...new Set(list.flatMap((t) => [faces[t], faces[t + 1], faces[t + 2]]))], id = region(faces[list[0]]);
    const rim = rimOf(faces, list).map(([a, b]) => { const [sa, sb] = [simIndex[a], simIndex[b]]; return { a, b, free: free.has(sa < sb ? sa * 1e6 + sb : sb * 1e6 + sa) }; });
    return { id, faces: list, points, rim };
  });
  const made = { panels, used, size, twins: twinsOf(part, used) };
  known.set(part.uv, made);
  return made;
}

const edgeKey = (a, b) => (a < b ? a * 1e6 + b : b * 1e6 + a);
function freeEdges(tris) {
  const seen = new Map();
  for (let t = 0; t < tris.length; t += 3) for (let k = 0; k < 3; k++) { const key = edgeKey(tris[t + k], tris[t + ((k + 1) % 3)]); seen.set(key, (seen.get(key) ?? 0) + 1); }
  return new Set([...seen].filter(([, n]) => n === 1).map(([key]) => key));
}
function rimOf(faces, list) {
  const seen = new Map();
  for (const t of list) for (let k = 0; k < 3; k++) { const [a, b] = [faces[t + k], faces[t + ((k + 1) % 3)]], key = edgeKey(a, b); seen.set(key, seen.has(key) ? null : [a, b]); }
  return [...seen.values()].filter(Boolean);
}
/** Les points d'un ourlet replié reprennent la place sur le patron de celui qu'ils doublent. */
function twinsOf({ uv, simIndex }, used) {
  const at = new Map(), out = [];
  const key = (i) => `${uv[2 * i]}_${uv[2 * i + 1]}_${simIndex[i]}`;
  for (let i = 0; i < simIndex.length; i++) if (used[i]) at.set(key(i), i);
  for (let i = 0; i < simIndex.length; i++) if (!used[i]) out.push([i, at.get(key(i)) ?? -1]);
  return out;
}

/**
 * Repère d'un morceau : `h` descend le long du tissu, `t` va d'une couture à l'autre. Une jupe en cercle se lit en rayons ; `flip` : le morceau est rangé tête en bas.
 * Les coutures donnent les côtés ; sous leur fin, là où l'ourlet s'arrondit ou s'ouvre, on les prolonge tout droit.
 */
function frameOf(part, size, { points, rim }, disc, flip) {
  const { uv } = part, down = flip ? -1 : 1, xy = (i) => [uv[2 * i] * size, uv[2 * i + 1] * size * down];
  if (disc) {
    const to = ([x, y]) => [Math.atan2(x - disc[0], disc[1] - y), Math.hypot(x - disc[0], y - disc[1])], turns = points.map((i) => to(xy(i))[0]);
    return { to, from: (t, h) => [disc[0] + Math.sin(t) * h, disc[1] - Math.cos(t) * h], span: [Math.min(...turns), Math.max(...turns)] };
  }
  const heights = points.map((i) => xy(i)[1]), low = Math.min(...heights), high = Math.max(...heights), step = (high - low) / LINES;
  const left = new Float64Array(LINES + 1).fill(Infinity), right = new Float64Array(LINES + 1).fill(-Infinity), sides = rim.filter((e) => !e.free);
  for (const { a, b } of sides.length ? sides : rim) {
    const [p, q] = [xy(a), xy(b)].sort((m, n) => m[1] - n[1]), from = Math.ceil((p[1] - low) / step - 1e-6), to = Math.floor((q[1] - low) / step + 1e-6);
    for (let k = Math.max(0, from); k <= Math.min(LINES, to); k++) { const y = low + k * step, x = q[1] - p[1] < 1e-9 ? p[0] : lerp(p[0], q[0], clamp((y - p[1]) / (q[1] - p[1]))); left[k] = Math.min(left[k], x); right[k] = Math.max(right[k], x); }
  }
  const whole = (k) => right[k] - left[k] > 0.004, first = Array.from({ length: LINES + 1 }, (_, k) => k).find(whole) ?? 0, reach = Math.max(1, Math.round(EDGE / step));
  // Sous la dernière couture, et au-dessus de la première, le bord garde sa pente.
  const slope = (side) => { const up = Math.min(LINES, first + reach); return whole(up) && up > first ? (side[up] - side[first]) / (up - first) : 0; }, [sl, sr] = [slope(left), slope(right)];
  for (let k = first - 1; k >= 0; k--) { left[k] = left[first] + (k - first) * sl; right[k] = right[first] + (k - first) * sr; }
  for (let k = first + 1; k <= LINES; k++) if (!whole(k)) { left[k] = left[k - 1]; right[k] = right[k - 1]; }
  const at = (side, slopeOf, y) => { const k = (y - low) / step; if (k <= 0) return side[0] + k * slopeOf; const i = Math.min(LINES - 1, Math.floor(k)); return lerp(side[i], side[i + 1], Math.min(1, k - i)); };
  return {
    to: ([x, v]) => { const y = v * down, l = at(left, sl, y), r = at(right, sr, y); return [(x - l) / (r - l), -y]; },
    from: (t, h) => { const l = at(left, sl, -h), r = at(right, sr, -h); return [l + (r - l) * t, -h * down]; }, span: [0, 1],
  };
}

/** Retrouve le triangle d'un morceau sous un point à plat, et ses poids. Hors du morceau, celui du bord le plus proche. */
function finderOf(part, size, { faces }) {
  const { uv, index } = part, cells = new Map(), step = 0.03, cell = (x, y) => Math.floor(x / step) * 4096 + Math.floor(y / step);
  const corners = faces.map((t) => [index[t], index[t + 1], index[t + 2]]), P = (i) => [uv[2 * i] * size, uv[2 * i + 1] * size];
  const flat = corners.map((c) => c.map(P));
  flat.forEach(([a, b, c], f) => {
    const x0 = Math.min(a[0], b[0], c[0]), x1 = Math.max(a[0], b[0], c[0]), y0 = Math.min(a[1], b[1], c[1]), y1 = Math.max(a[1], b[1], c[1]);
    for (let i = Math.floor(x0 / step); i <= Math.floor(x1 / step); i++) for (let j = Math.floor(y0 / step); j <= Math.floor(y1 / step); j++) { const key = i * 4096 + j; if (!cells.has(key)) cells.set(key, []); cells.get(key).push(f); }
  });
  const weigh = (f, x, y) => {
    const [a, b, c] = flat[f], bx = b[0] - a[0], by = b[1] - a[1], cx = c[0] - a[0], cy = c[1] - a[1], det = bx * cy - cx * by || 1e-12, s = ((x - a[0]) * cy - cx * (y - a[1])) / det, r = (bx * (y - a[1]) - (x - a[0]) * by) / det;
    return [1 - s - r, s, r];
  };
  return (x, y) => {
    let best = -1, inside = -Infinity, w = null;
    const look = (list) => list?.forEach((f) => { const q = weigh(f, x, y), least = Math.min(...q); if (least > inside) { inside = least; best = f; w = q; } });
    look(cells.get(cell(x, y)));
    if (inside < -1e-4) for (let ring = 1; ring <= 3 && inside < -0.02; ring++) for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j++) if (Math.max(Math.abs(i), Math.abs(j)) === ring) look(cells.get(cell(x + i * step, y + j * step)));
    if (best < 0) return null;
    // Un peu au-delà du bord, on prolonge le triangle ; plus loin, on s'arrête sur lui.
    const kept = inside > -0.35 ? w : w.map((v) => Math.max(0, v)), total = kept[0] + kept[1] + kept[2];
    return { corners: corners[best], w: kept.map((v) => v / total) };
  };
}

/** Où finit le tissu, le long de `t` : la plus basse des arêtes libres. */
function hemLineOf(part, size, panel, frame, above) {
  const bins = new Float64Array(BINS + 1).fill(-Infinity), [t0, t1] = frame.span, xy = (i) => [part.uv[2 * i] * size, part.uv[2 * i + 1] * size];
  let any = false;
  for (const { a, b, free } of panel.rim) {
    if (!free) continue;
    const [p, q] = [frame.to(xy(a)), frame.to(xy(b))].sort((m, n) => m[0] - n[0]);
    if (Math.max(p[1], q[1]) < above) continue;
    any = true;
    const k0 = Math.ceil(((p[0] - t0) / (t1 - t0)) * BINS - 0.5), k1 = Math.floor(((q[0] - t0) / (t1 - t0)) * BINS + 0.5);
    for (let k = Math.max(0, k0); k <= Math.min(BINS, k1); k++) { const t = t0 + ((t1 - t0) * k) / BINS, h = lerp(p[1], q[1], clamp((t - p[0]) / (q[0] - p[0] || 1))); bins[k] = Math.max(bins[k], h); }
  }
  if (!any) return null;
  const filled = Array.from(bins, (_, k) => { for (let d = 0; d <= BINS; d++) for (const i of [k - d, k + d]) if (bins[i] > -Infinity) return bins[i]; return 0; });
  return (t) => { const k = clamp((t - t0) / (t1 - t0)) * BINS, i = Math.min(BINS - 1, Math.floor(k)); return lerp(filled[i], filled[i + 1], k - i); };
}

const HOLDERS = 4;
/** Mélange les os de plusieurs points, pris sur une ou plusieurs pièces : les quatre plus forts, leur somme à 255. @param {[{ skinIndex: Uint8Array, skinWeight: Uint8Array }, number, number][]} from pièce, point et part @param {object} out où les ranger, à la place `at` */
export function blendBones(from, out, at) {
  const bones = new Map();
  from.forEach(([{ skinIndex, skinWeight }, s, w]) => { for (let k = 0; k < HOLDERS; k++) { const v = skinWeight[HOLDERS * s + k] * Math.max(0, w); if (v > 0) bones.set(skinIndex[HOLDERS * s + k], (bones.get(skinIndex[HOLDERS * s + k]) ?? 0) + v); } });
  const best = [...bones].sort((a, b) => b[1] - a[1]).slice(0, HOLDERS), total = best.reduce((s, [, v]) => s + v, 0) || 1;
  let left = 255;
  for (let k = 0; k < HOLDERS; k++) { const [bone, v] = best[k] ?? [0, 0], share = Math.min(left, Math.round((v / total) * 255)); out.skinIndex[HOLDERS * at + k] = bone; out.skinWeight[HOLDERS * at + k] = share; left -= share; }
  if (left) out.skinWeight[HOLDERS * at] += left;
}
const mixBones = (part, sims, w, out, at) => blendBones(sims.map((s, c) => [part, s, w[c]]), out, at);

/**
 * Déplace les points le long du patron. `move(panel, frame)` rend, pour un morceau, `null` s'il ne bouge pas, ou une fonction `[x, y] → [x, y]` à plat, en mètres ;
 * `hem(panel, frame)` : le bord au-delà duquel le tissu se prolonge.
 */
function resampled(part, layout, { move, hem = () => null, disc = null, flip = false, keep = 0, held = false }) {
  const { panels, size, twins } = panelsOf(part, layout), { position, slack, uv, simIndex } = part;
  const out = { ...part, position: Float32Array.from(position), slack: Float32Array.from(slack), uv: Float32Array.from(uv), skinIndex: part.skinIndex.slice(), skinWeight: part.skinWeight.slice() };
  const sum = new Float64Array(position.length), times = new Uint8Array(position.length / 3), at = (i) => [uv[2 * i] * size, uv[2 * i + 1] * size];
  for (const panel of panels) {
    const frame = frameOf(part, size, panel, disc?.(panel), flip), go = move(panel, frame);
    if (!go) continue;
    const find = finderOf(part, size, panel), low = hem(panel, frame);
    const read = (x, y) => { const face = find(x, y); if (!face) return null; const sims = face.corners.map((i) => simIndex[i]); return { sims, w: face.w, p: [0, 1, 2].map((k) => sims.reduce((v, s, c) => v + position[3 * s + k] * face.w[c], 0)) }; };
    for (const i of panel.points) {
      const from = at(i), to = go(from), s = simIndex[i];
      if (!to || (Math.abs(to[0] - from[0]) < 1e-7 && Math.abs(to[1] - from[1]) < 1e-7)) { for (let k = 0; k < 3; k++) sum[3 * s + k] += position[3 * s + k]; times[s]++; continue; }
      const [t, h] = frame.to(to), over = low ? h - low(t) : 0;
      let spot;
      if (over > 1e-5) {
        const edge = low(t), end = read(...frame.from(t, edge - 1e-4)), way = [0, 0, 0], wide = SPREAD * (frame.span[1] - frame.span[0]) * (disc?.(panel) ? 0.2 : 1);
        for (const shift of [-1, -0.5, 0, 0.5, 1]) {
          const u = clamp(t + shift * wide, ...frame.span), e = low(u), a = read(...frame.from(u, e - 1e-4)), b = read(...frame.from(u, e - LEAN));
          if (a && b) for (let k = 0; k < 3; k++) way[k] += (a.p[k] - b.p[k]) / LEAN / 5;
        }
        spot = end && { ...end, p: end.p.map((v, k) => v + way[k] * over) };
      } else spot = read(...to);
      if (!spot) continue;
      for (let k = 0; k < 3; k++) sum[3 * s + k] += spot.p[k];
      if (!times[s]) { if (!held) out.slack[s] = spot.sims.reduce((v, q, c) => v + slack[q] * Math.max(0, spot.w[c]), 0) / spot.w.reduce((v, w) => v + Math.max(0, w), 0); mixBones(part, spot.sims, spot.w, out, s); }
      times[s]++;
      for (let k = 0; k < 2; k++) out.uv[2 * i + k] = lerp(to[k], from[k], keep) / size;
    }
  }
  for (let s = 0; s < times.length; s++) if (times[s]) for (let k = 0; k < 3; k++) out.position[3 * s + k] = sum[3 * s + k] / times[s];
  for (const [i, like] of twins) if (like >= 0) { out.uv[2 * i] = out.uv[2 * like]; out.uv[2 * i + 1] = out.uv[2 * like + 1]; }
  return out;
}

const SLEEVES = [REGION.sleeveL, REGION.sleeveR];
/** Hauteur des coutures d'un groupe de morceaux dans un repère commun : deux pièces cousues bord à bord y descendent ensemble. */
function levelled(part, size, panels, frames) {
  const xy = (i) => [part.uv[2 * i] * size, part.uv[2 * i + 1] * size], owners = new Map(), shift = new Map([[0, 0]]);
  panels.forEach((panel, n) => new Set(panel.rim.filter((e) => !e.free).flatMap(({ a, b }) => [a, b])).forEach((i) => { const s = part.simIndex[i], list = owners.get(s) ?? []; owners.set(s, [...list, [n, frames[n].to(xy(i))[1]]]); }));
  const gaps = new Map();
  for (const list of owners.values()) for (const [a, ha] of list) for (const [b, hb] of list) if (a !== b) { const key = a * 64 + b, g = gaps.get(key) ?? [0, 0]; gaps.set(key, [g[0] + ha - hb, g[1] + 1]); }
  for (let round = 0; round < panels.length; round++) for (const [key, [total, n]] of gaps) { const a = Math.floor(key / 64), b = key % 64; if (shift.has(a) && !shift.has(b)) shift.set(b, shift.get(a) + total / n); }
  return panels.map((_, n) => shift.get(n) ?? 0);
}

/** Raccourcit (`by` négatif) ou allonge le bas d'un groupe de morceaux, en mètres. `from` : part du groupe, en haut, qui ne bouge pas. */
function lengthened(part, layout, wanted, by, { from = 0, disc = null, flip = false, keep = 0 } = {}) {
  const { panels, size } = panelsOf(part, layout), xy = (i) => [part.uv[2 * i] * size, part.uv[2 * i + 1] * size], bound = (list, pick) => list.reduce((a, b) => pick(a, b), pick === Math.max ? -Infinity : Infinity);
  // Seul le bord du bas se déplace : l'encolure, l'emmanchure d'un bustier et la taille sont libres elles aussi. Un volant cousu entre deux autres n'a pas de bas.
  const chosen = panels.filter(wanted).flatMap((panel) => {
    const frame = frameOf(part, size, panel, disc?.(panel), flip), heights = panel.points.map((i) => frame.to(xy(i))[1]), low = hemLineOf(part, size, panel, frame, (bound(heights, Math.min) + bound(heights, Math.max)) / 2);
    return low ? [{ panel, frame, heights, low }] : [];
  });
  if (!chosen.length || !by) return part;
  const level = levelled(part, size, chosen.map((c) => c.panel), chosen.map((c) => c.frame)), of = new Map(chosen.map((c, n) => [c.panel, { ...c, level: level[n] }]));
  const end = Math.max(...chosen.map((c, n) => bound(c.heights, Math.max) + level[n])), top = Math.min(...chosen.map((c, n) => bound(c.heights, Math.min) + level[n]));
  // Ce qui est cousu à une pièce qui ne bouge pas, une manche à son emmanchure ou un volant au précédent, reste cousu là.
  const foreign = new Set(panels.filter((p) => !of.has(p)).flatMap((p) => p.points.map((i) => part.simIndex[i])));
  const held = Math.max(-Infinity, ...chosen.map((c, n) => bound(c.panel.points.flatMap((i, k) => (foreign.has(part.simIndex[i]) ? [c.heights[k] + level[n]] : [])), Math.max)));
  const start = Math.max(held, top + (end - top) * from);
  return resampled(part, layout, {
    disc, flip, keep: by > 0 ? (typeof keep === 'function' ? keep(chosen.flatMap(({ panel }) => panel.points.map((i) => xy(i)[1])), by) : keep) : 0,
    hem: (panel) => of.get(panel).low,
    move: (panel) => {
      const own = of.get(panel);
      return own && ((p) => { const [t, h] = own.frame.to(p), share = clamp((h + own.level - start) / (end - start)); return share ? own.frame.from(t, h + by * share) : null; });
    },
  });
}

/** Descend l'encolure du devant de `by` mètres au milieu, de moins en moins vers l'épaule. */
function lowered(part, layout, by) {
  const { panels, size } = panelsOf(part, layout), xy = (i) => [part.uv[2 * i] * size, part.uv[2 * i + 1] * size], front = panels.filter((p) => p.id === REGION.front);
  return resampled(part, layout, {
    held: true, // le bord descendu reste aussi tenu que l'ancien : le bord-côte y est cousu
    move: (panel) => {
      if (!front.includes(panel)) return null;
      const heights = panel.points.map((i) => xy(i)[1]), half = (Math.min(...heights) + Math.max(...heights)) / 2, rim = panel.rim.filter((e) => e.free).flatMap(({ a, b }) => [xy(a), xy(b)]).filter(([, y]) => y > half);
      if (!rim.length) return null;
      const xs = rim.map(([x]) => x), x0 = Math.min(...xs), x1 = Math.max(...xs), middle = (x0 + x1) / 2, wide = (x1 - x0) / 2, line = rim.toSorted((a, b) => a[0] - b[0]);
      const edge = (x) => { const k = line.findIndex(([v]) => v >= x); if (k <= 0) return line[0][1]; const [a, b] = [line[k - 1], line[k]]; return lerp(a[1], b[1], clamp((x - a[0]) / (b[0] - a[0] || 1))); };
      return ([x, y]) => {
        const side = Math.abs(x - middle) / wide;
        if (side >= 1) return null;
        const open = (1 - side * side) ** 1.4, share = 1 - clamp((edge(x) - y) / (PLUNGE + by));
        return share > 0 ? [x, y - by * open * share] : null;
      };
    },
  });
}

/** Élargit (`by` positif) ou resserre une jupe, de la hanche à l'ourlet : en part de son rayon, ou de ce qui dépasse des hanches. */
function flared(part, by) {
  const { position } = part, out = Float32Array.from(position), heights = position.filter((_, i) => i % 3 === 1), top = Math.max(...heights), low = Math.min(...heights), hip = top - HIPS;
  const TURNS = 48, ring = new Float64Array(TURNS), seen = new Uint16Array(TURNS), turn = (x, z) => ((Math.atan2(x, z) / (2 * Math.PI) + 1) % 1) * TURNS;
  for (let i = 0; i < position.length; i += 3) if (Math.abs(position[i + 1] - hip) < 0.02) { const k = Math.floor(turn(position[i], position[i + 2])) % TURNS; ring[k] += Math.hypot(position[i], position[i + 2]); seen[k]++; }
  const known = Array.from(ring, (v, k) => { for (let d = 0; d < TURNS; d++) for (const i of [(k + d) % TURNS, (k - d + TURNS) % TURNS]) if (seen[i]) return ring[i] / seen[i]; return v; });
  for (let i = 0; i < position.length; i += 3) {
    const [x, y, z] = [position[i], position[i + 1], position[i + 2]], r = Math.hypot(x, z), share = smoothstep(hip, low, y), k = turn(x, z), a = Math.floor(k) % TURNS, near = lerp(known[a], known[(a + 1) % TURNS], k % 1);
    const wide = by > 0 ? r * (1 + by * share) : r > near ? near + (r - near) * (1 + by * share) : r;
    if (r > 1e-6) { out[i] = (x * wide) / r; out[i + 2] = (z * wide) / r; }
  }
  return { ...part, position: out };
}

/**
 * Une pièce retouchée. Longueurs en mètres : `long` et `manche` positives allongent, `col` descend l'encolure ; `ample` : part d'ampleur ajoutée ou retirée.
 * @param {object} part pièce cousue, dans la coupe et le tombé du moment @param {object} layout sa feuille de patron
 * @param {{ long?: number, manche?: number, col?: number, ample?: number }} cuts
 * @param {{ disc?: (panel: { id: unknown }) => number[]|null, hem?: (panel: { id: unknown }) => boolean, from?: number, flip?: boolean, keep?: number | ((heights: number[], by: number) => number) }} [shape] `disc` : pointe d'une jupe en cercle, en mètres sur la feuille ; `hem` : morceaux dont on déplace l'ourlet ; `from` : part du haut qui reste en place ; `flip` : manches rangées poignet en haut sur la feuille ;
 *   `keep` : part du chemin qu'un tissu allongé ne fait pas sur la feuille, faute de place sous l'ourlet ; son motif s'étire d'autant. 1 : il y garde sa place
 */
export function recut(part, layout, { long = 0, manche = 0, col = 0, ample = 0 }, { disc = null, hem = ({ id }) => !SLEEVES.includes(id), from = 0, flip = false, keep = 0 } = {}) {
  let out = ample ? flared(part, ample) : part;
  if (long) out = lengthened(out, layout, hem, long, { disc, from, keep });
  if (manche) for (const sleeve of SLEEVES) out = lengthened(out, layout, ({ id }) => id === sleeve, manche, { flip });
  if (col > 0) out = lowered(out, layout, col);
  return out;
}
