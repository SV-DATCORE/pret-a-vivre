// De la table au mannequin : chaque pièce se soulève à plat, se dresse, s'ouvre, puis s'enroule autour du corps. Sans rien de la scène : des nombres en entrée, des nombres en sortie.
import { clamp, lerp, smoothstep } from '../core/sdf.js';
import { REGION } from '../garment/atlas.js';

const { front: FRONT, back: BACK, sleeveL: LEFT, sleeveR: RIGHT, skirt: SKIRT } = REGION, PARTS = [FRONT, BACK, LEFT, RIGHT, SKIRT];
const LAYER = { low: 0.001, thick: 0.0045 }; // le tissu posé à plat : hauteur du dos au-dessus du verre, et épaisseur jusqu'au pli le plus en avant, en mètres
const SLICES = 9, PEEL = 0.7; // tranches d'une pièce, du bas vers le haut (nombre impair : une au milieu), et retard du bas sur le haut quand elle se redresse
const RINGS = 20, SLEEVE = 0.05, TRUNK = 0.15; // anneaux relevés le long d'une manche ; rayon d'une manche et d'un buste déroulés
const FAN = 0.42; // une jupe ne s'ouvre pas tout à fait à plat : son ourlet ferait trois mètres
const WAVE = { high: 0.03, long: 6, fast: 7 }; // ondulation du tissu en vol, par mètre et par seconde
/** Où une pièce attend avant de s'enrouler : distance au corps, en mètres. */
const AWAY = { [FRONT]: 0.42, [BACK]: 0.4, [LEFT]: 0.3, [RIGHT]: 0.3, [SKIRT]: 0.45 };
const TURN = 2 * Math.PI;

const unit = ([x, y, z]) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Tourné autour de la verticale : toute la pièce pivote d'un bloc, sans se cisailler. */
const turned = ([x, y, z], a) => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];
/** Angle ramené au tour le plus proche de `ref`. */
const nearest = (angle, ref) => angle - TURN * Math.round((angle - ref) / TURN);

/**
 * Angle de chaque point autour de l'axe de sa pièce, quand il ne se lit pas seul : au dos d'une jupe et sous un bras, la feuille dit de quel côté de la couture on est.
 * @param {{ parts: Uint8Array, uv: Float32Array, centers: Record<number, number> }} feuille `centers` : milieu de chaque pièce sur la feuille
 */
export function guides({ parts, uv, centers }) {
  const top = {}, wide = {};
  parts.forEach((p, i) => { if (p === SKIRT) top[p] = Math.max(top[p] ?? -Infinity, uv[2 * i + 1]); else wide[p] = Math.max(wide[p] ?? 1e-6, Math.abs(uv[2 * i] - centers[p])); });
  return Float32Array.from(parts, (p, i) => {
    const u = uv[2 * i] - centers[p];
    if (p === SKIRT) return 2 * Math.atan2(u, Math.max(1e-4, top[p] - uv[2 * i + 1]));
    return p === LEFT || p === RIGHT ? (u / wide[p]) * Math.PI : 0;
  });
}

/**
 * Prépare l'envol d'une tenue.
 * @param {{ flat: Float32Array, dessous: Uint8Array, relief: Float32Array, parts: Uint8Array, uv: Float32Array, centers: Record<number, number>, scale: number, position: Float32Array }} tenue
 *   `flat` : place sur la table ; `dessous` : 1 pour le dos ; `relief` : du dos (0) au devant (1) ; `position` : la tenue portée, au départ
 */
export function createEnvol({ flat, dessous, relief, parts, uv, centers, scale, position }) {
  const count = parts.length, own = Object.fromEntries(PARTS.map((p) => [p, []])), guide = guides({ parts, uv, centers });
  parts.forEach((p, i) => { own[p]?.push(i); });
  const present = PARTS.filter((p) => own[p].length), boxes = Object.fromEntries(present.map((p) => {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity], low = Infinity, high = -Infinity;
    for (const i of own[p]) { x0 = Math.min(x0, flat[2 * i]); x1 = Math.max(x1, flat[2 * i]); y0 = Math.min(y0, flat[2 * i + 1]); y1 = Math.max(y1, flat[2 * i + 1]); low = Math.min(low, uv[2 * i + 1]); high = Math.max(high, uv[2 * i + 1]); }
    return [p, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, low: y0, tall: Math.max(1e-3, y1 - y0), from: high, long: Math.max(1e-3, high - low) }];
  }));
  const rise = Float32Array.from(parts, (p, i) => (boxes[p] ? (flat[2 * i + 1] - boxes[p].low) / boxes[p].tall : 0)), ring = Float32Array.from(parts, (p, i) => (p === LEFT || p === RIGHT ? ((boxes[p].from - uv[2 * i + 1]) / boxes[p].long) * (RINGS - 1) : 0));
  // Selon la main, la feuille d'une manche tourne dans un sens ou dans l'autre : on regarde une fois lequel.
  const hands = {};
  const axis = { x: 0, z: 0 };

  /** Milieu du corps sous le tissu. */
  function centre(P) {
    let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const p of [FRONT, BACK]) for (const i of own[p]) { const x = P[3 * i], z = P[3 * i + 2]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    if (x1 > x0) { axis.x = (x0 + x1) / 2; axis.z = (z0 + z1) / 2; }
  }
  /** Milieux successifs d'une manche, de l'épaule au poignet, avec la direction du bras et son côté extérieur. */
  function bones(P, p) {
    const sum = Array.from({ length: RINGS }, () => [0, 0, 0, 0]), side = p === LEFT ? 1 : -1;
    for (const i of own[p]) { const s = sum[Math.round(ring[i])]; for (let k = 0; k < 3; k++) s[k] += P[3 * i + k]; s[3] += 1; }
    const known = sum.map((s, k) => (s[3] ? { k, c: s.slice(0, 3).map((v) => v / s[3]) } : null)).filter(Boolean);
    const at = sum.map((_, k) => { const b = known.find((q) => q.k >= k) ?? known.at(-1), a = [...known].reverse().find((q) => q.k <= k) ?? known[0], t = b.k > a.k ? (k - a.k) / (b.k - a.k) : 0; return a.c.map((v, j) => lerp(v, b.c[j], t)); });
    const whole = unit(at.at(-1).map((v, j) => v - at[0][j])), out = unit([side - whole[0] * side * whole[0], -whole[1] * side * whole[0], -whole[2] * side * whole[0]]), ahead = unit(cross(whole, out)).map((v) => v * side);
    return { at, out, front: ahead[2] < 0 ? ahead.map((v) => -v) : ahead };
  }
  const around = (P, i, { at, out, front }) => {
    const r = Math.min(RINGS - 2, Math.floor(ring[i])), f = ring[i] - r, [a, b] = [at[r], at[r + 1]], v = [0, 1, 2].map((k) => P[3 * i + k] - lerp(a[k], b[k], f));
    const o = v[0] * out[0] + v[1] * out[1] + v[2] * out[2], w = v[0] * front[0] + v[1] * front[1] + v[2] * front[2];
    return { o, w, angle: Math.atan2(w, o), far: Math.hypot(o, w) };
  };
  centre(position);
  for (const p of [LEFT, RIGHT]) if (own[p].length) { const arm = bones(position, p); hands[p] = own[p].reduce((s, i) => { const { angle } = around(position, i, arm); return Math.abs(angle) < 2.4 ? s + angle * guide[i] : s; }, 0) < 0 ? -1 : 1; }

  // Deux brouillons par image : la pièce en vol, et la pièce qui s'enroule.
  const flying = { P: new Float32Array(3 * count), N: new Float32Array(3 * count) }, rolled = { P: new Float32Array(3 * count), N: new Float32Array(3 * count) };

  /**
   * Déplace la tenue simulée là où l'envol en est.
   * @param {Float32Array} P places, réécrites @param {Float32Array} N normales, réécrites
   * @param {{ table: { at: number[], right: number[], up: number[] }, time: number, gap: number, pieces: Record<number, { vole: number, ouvre: number, ferme: number }> }} moment
   *   `table` : milieu et directions du verre ; `gap` : jour laissé entre les pièces, en mètres ; pour chaque pièce, `vole` : de la table à sa place d'attente, `ouvre` : du dessin plat au tissu déroulé, `ferme` : du tissu déroulé au tissu porté
   */
  function bend(P, N, { table, time, gap, pieces }) {
    centre(P);
    for (const p of present) {
      const { vole, ouvre, ferme } = pieces[p];
      if (ferme >= 1 && ouvre >= 1 && gap <= 0) continue;
      const arm = p === LEFT || p === RIGHT ? bones(P, p) : null, open = p === SKIRT ? FAN : 0, flip = p === BACK ? -1 : 1;
      if (ouvre < 1) flown(p, { table, time, vole, target: meeting(P, p, arm, flip) });
      if (ouvre > 0) wrapped(P, N, p, { arm, flip, curl: open + (1 - open) * ferme, away: AWAY[p] * (1 - smoothstep(0.08, 1, ferme)) + gap, hand: hands[p] });
      const a = ouvre < 1 ? 1 - ouvre : 0, b = 1 - a;
      for (const i of own[p]) {
        const d = 3 * i;
        for (let k = d; k < d + 3; k++) { P[k] = (a && flying.P[k] * a) + (b && rolled.P[k] * b); N[k] = (a && flying.N[k] * a) + (b && rolled.N[k] * b); }
        const l = Math.hypot(N[d], N[d + 1], N[d + 2]) || 1;
        N[d] /= l; N[d + 1] /= l; N[d + 2] /= l;
      }
    }
  }
  /** Le tissu déroulé autour de son axe : `curl` 0 à plat, 1 tel qu'il est porté. */
  function wrapped(P, N, p, { arm, curl, away, flip, hand }) {
    const out = arm ? arm.out : [0, 0, flip], side = arm ? arm.front : [1, 0, 0], round = curl > 1e-4;
    for (const i of own[p]) {
      const d = 3 * i;
      let angle, far, x = axis.x, y = P[d + 1], z = axis.z;
      if (arm) {
        const q = around(P, i, arm);
        angle = nearest(q.angle, guide[i] * hand); far = q.far; x = P[d] - q.o * out[0] - q.w * side[0]; y -= q.o * out[1] + q.w * side[1]; z = P[d + 2] - q.o * out[2] - q.w * side[2];
      } else { const vx = P[d] - x, vz = (P[d + 2] - z) * flip; angle = nearest(Math.atan2(vx, vz), p === SKIRT ? guide[i] : 0); far = Math.hypot(vx, vz); }
      const bent = curl * angle, ray = round ? far / curl : 0, lateral = round ? ray * Math.sin(bent) : far * angle, deep = lerp(arm ? SLEEVE : p === SKIRT ? far : TRUNK, far, curl) + (round ? ray * (Math.cos(bent) - 1) : 0) + away;
      rolled.P[d] = x + out[0] * deep + side[0] * lateral; rolled.P[d + 1] = y + out[1] * deep + side[1] * lateral; rolled.P[d + 2] = z + out[2] * deep + side[2] * lateral;
      // La normale tourne avec le tissu : ses plis gardent leur lumière.
      const turn = bent - angle, c = Math.cos(turn), s = Math.sin(turn), no = N[d] * out[0] + N[d + 1] * out[1] + N[d + 2] * out[2], ns = N[d] * side[0] + N[d + 1] * side[1] + N[d + 2] * side[2], o = no * c - ns * s - no, w = no * s + ns * c - ns;
      for (let k = 0; k < 3; k++) rolled.N[d + k] = N[d + k] + out[k] * o + side[k] * w;
    }
  }
  /** Milieu de la place d'attente d'une pièce. */
  function meeting(P, p, arm, flip) {
    const mean = [0, 0, 0];
    for (const i of own[p]) for (let k = 0; k < 3; k++) mean[k] += P[3 * i + k] / own[p].length;
    return arm ? mean.map((v, k) => v + arm.out[k] * (AWAY[p] + SLEEVE)) : [axis.x, mean[1], axis.z + flip * (AWAY[p] + TRUNK)];
  }
  /** La pièce coupée, d'un bloc : du verre à sa place d'attente. Le haut se redresse le premier, le bas suit, sans s'étirer. */
  function flown(p, { table, time, vole, target }) {
    const { x, y, tall } = boxes[p], under = p === BACK, start = [0, 1, 2].map((k) => table.at[k] + table.right[k] * x + table.up[k] * y), t = clamp(vole), lay = unit(cross(table.right, table.up));
    // Le dos contourne le mannequin par la gauche de l'image ; les autres montent droit vers lui.
    const lift = under ? [start[0] - 1.05, Math.max(start[1], target[1]) + 0.25, lerp(start[2], target[2], 0.55)] : [lerp(start[0], target[0], 0.35), Math.max(start[1], target[1]) + 0.18, lerp(start[2], target[2], 0.3)];
    const grow = lerp(1, 1 / scale, t), wave = WAVE.high * Math.sin(Math.PI * t), sway = Math.sin(Math.PI * t) * (under ? -0.5 : p === LEFT ? 0.35 : p === RIGHT ? -0.35 : 0.12), right = turned(table.right, sway);
    const at = start.map((v, k) => v * (1 - t) ** 2 + 2 * lift[k] * t * (1 - t) + target[k] * t * t), slices = Array.from({ length: SLICES }, (_, s) => {
      const h = s / (SLICES - 1), up = smoothstep(0, 1, clamp(t * (1 + PEEL) * 1.2 - PEEL * (1 - h))), rose = turned(unit(table.up.map((v, k) => lerp(v, k === 1 ? 1 : 0, up))), sway);
      return { rose, out: up > 0 ? unit(cross(right, rose)) : lay };
    });
    // L'épine de la pièce : chaque tranche prolonge la précédente dans sa propre direction. Son milieu suit le trajet.
    const span = (tall * grow) / (SLICES - 1), spine = [[0, 0, 0]];
    for (let s = 1; s < SLICES; s++) spine.push(spine[s - 1].map((v, k) => v + ((slices[s - 1].rose[k] + slices[s].rose[k]) / 2) * span));
    const middle = spine[(SLICES - 1) / 2].map((v, k) => at[k] - v);
    for (const i of own[p]) {
      const d = 3 * i, r = rise[i] * (SLICES - 1), j = Math.min(SLICES - 2, Math.floor(r)), f = r - j, g = 1 - f, a = slices[j], b = slices[j + 1], across = (flat[2 * i] - x) * grow, over = LAYER.low + LAYER.thick * relief[i] + wave * Math.sin(WAVE.long * flat[2 * i + 1] - WAVE.fast * time + 3 * flat[2 * i]), face = dessous[i] ? -1 : 1;
      for (let k = 0; k < 3; k++) {
        const out = a.out[k] * g + b.out[k] * f;
        flying.P[d + k] = middle[k] + spine[j][k] * g + spine[j + 1][k] * f + right[k] * across + out * over;
        flying.N[d + k] = out * face;
      }
    }
  }
  return { bend, count, parts: present };
}
