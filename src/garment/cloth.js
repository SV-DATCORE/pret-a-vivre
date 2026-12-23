/*
 * Tissu : chaque point suit le corps mais garde une liberté limitée (`slack`).
 * Petits pas successifs : inertie, gravité, flexion, arêtes (double passe), limite de pliage, collisions, laisse.
 */
import { HITS } from '../body/skeleton.js';
import { batched, buildConstraints, relax, unfold } from './liens.js';

export const SUBSTEPS = 4;
const GRAVITY = -9.81;
const FOLD_LIMIT = 0.88; // écart minimal entre les deux côtés d'une arête, en part de l'écart à plat : le tissu plisse sans se retourner
const SPACING = 0.003; // jour laissé entre deux tissus, en mètres
const GROUND = 0.35, GRIP = 0.5; // sous cette hauteur, un point peut toucher le sol ; part de son élan qu'il y perd
const DEFAULTS = { bend: 0.16, stretch: 0.95, squash: 0.58, damp: 0.980, gravity: 1.0, follow: 0.010, hold: 0 };

/** Part du segment de la capsule `c` la plus proche du point (0 : son début, 1 : sa fin). */
const along = (c, x, y, z) => Math.min(1, Math.max(0, ((x - c.ax) * c.bx + (y - c.ay) * c.by + (z - c.az) * c.bz) / c.ll));

/**
 * Profondeur de chaque point dans chaque volume, 0 dehors. Les capsules débordent du vrai corps, contre lequel le tissu a été cousu :
 * cette marge, propre à chaque point, évite qu'elles le repoussent hors de sa place. Aucune contre un soulier : l'ourlet s'écarte de lui, même au repos.
 * @param {Float32Array} position tissu au repos
 * @param {object[]} bodies volumes au repos (voir `resting`, body/volumes.js)
 */
export function depths(position, bodies) {
  return Float32Array.from({ length: (position.length / 3) * bodies.length }, (_, k) => {
    const p = 3 * Math.floor(k / bodies.length), c = bodies[k % bodies.length], [x, y, z] = position.subarray(p, p + 3), t = along(c, x, y, z);
    if (c.group === HITS.pieds) return 0;
    return Math.max(0, c.ra + (c.rb - c.ra) * t - Math.hypot(x - c.ax - c.bx * t, y - c.ay - c.by * t, z - c.az - c.bz * t));
  });
}

/**
 * `groups` : zones du corps heurtées par chaque point, un bit par zone (voir body/volumes.js).
 * `inner` : marge de chaque point dans chaque volume, rangée comme le rend `depths` ; aucune par défaut.
 * `out` : sens dans lequel un point est poussé, trois nombres chacun ; il ne revient pas en deçà de sa place de plus que `room`, en mètres (voir enjambee.js).
 */
export function createCloth({ position, tris, slack, groups, inner, params, out = null, room = null }) {
  const n = position.length / 3;
  const { edges, edgeLen, bends, bendLen } = buildConstraints(position, tris);
  const pos = Float32Array.from(position), prev = Float32Array.from(position), normal = new Float32Array(position.length);
  const from = Float32Array.from(position), goal = new Float32Array(position.length);
  const crease = new Float32Array(n);
  // Points épinglés (ceinture rentrée : slack = 0) ont une masse infinie ; l'encolure et les épaules restent tenues.
  const invMass = Float32Array.from(slack, (s) => (s <= 1e-4 ? 0 : s < 0.006 ? 0.10 : 1));
  // Rappel progressif : ferme aux coutures tenues, léger sur les pans libres pour laisser agir la gravité.
  const followAt = Float32Array.from(slack, (s) => (s <= 1e-4 ? 1 : 0.25 + 0.75 * Math.exp(-s / 0.022)));
  // La gravité s'exerce pleinement là où le tissu a de l'aisance, sans tasser les zones tendues (encolure, taille rentrée).
  const gravAt = Float32Array.from(slack, (s) => Math.min(1, s / 0.022));
  const invDeg = new Float32Array(n);
  for (let i = 0; i < bends.length; i++) invDeg[bends[i]] += 1;
  for (let i = 0; i < n; i++) invDeg[i] = invDeg[i] ? 1 / invDeg[i] : 0;

  // Les points que chaque zone du corps peut heurter ; un point épinglé ne heurte rien.
  const near = new Map(), touching = (group) => {
    if (!near.has(group)) near.set(group, Uint32Array.from({ length: n }, (_, i) => i).filter((i) => invMass[i] && groups[i] & group));
    return near.get(group);
  };
  const links = batched(edges, edgeLen, invMass), hinges = batched(bends, bendLen, invMass);
  const cfg = { ...DEFAULTS, ...params };
  const away = new Float32Array(position.length), around = new Float32Array(position.length), invLinks = new Float32Array(n);
  for (let i = 0; i < edges.length; i++) invLinks[edges[i]] += 1;
  for (let i = 0; i < n; i++) invLinks[i] = invLinks[i] ? 1 / invLinks[i] : 0;

  // Tenue des plis cousus (`hold`) : un point s'écarte de sa place avec ses voisins, pas tout seul. Le tissu se balance sans se cabosser.
  const keepFolds = (t) => {
    for (let k = 0; k < pos.length; k++) away[k] = pos[k] - from[k] - (goal[k] - from[k]) * t;
    around.fill(0);
    for (let i = 0; i < edges.length; i += 2) {
      const a = edges[i] * 3, b = edges[i + 1] * 3;
      around[a] += away[b]; around[a + 1] += away[b + 1]; around[a + 2] += away[b + 2];
      around[b] += away[a]; around[b + 1] += away[a + 1]; around[b + 2] += away[a + 2];
    }
    for (let i = 0; i < n; i++) if (invMass[i]) for (let p = i * 3; p < i * 3 + 3; p++) pos[p] += (around[p] * invLinks[i] - away[p]) * cfg.hold;
  };

  const collide = (colliders) => {
    const many = colliders.length;
    for (let j = 0; j < many; j++) {
      const { group, ax, ay, az, bx, by, bz, ll, ra, rb } = colliders[j], wide = rb - ra, most = Math.max(ra, rb), list = touching(group);
      // La boîte du volume écarte d'abord les points hors de portée : la plupart, et c'est le calcul le plus long de l'image.
      const x0 = Math.min(0, bx) - most, x1 = Math.max(0, bx) + most, y0 = Math.min(0, by) - most, y1 = Math.max(0, by) + most, z0 = Math.min(0, bz) - most, z1 = Math.max(0, bz) + most;
      for (let q = 0; q < list.length; q++) {
        const i = list[q], p = 3 * i, py = pos[p + 1] - ay;
        if (py <= y0 || py >= y1) continue;
        const px = pos[p] - ax, pz = pos[p + 2] - az;
        if (px <= x0 || px >= x1 || pz <= z0 || pz >= z1) continue;
        const u = (px * bx + py * by + pz * bz) / ll, t = u < 0 ? 0 : u > 1 ? 1 : u;
        const x = px - bx * t, y = py - by * t, z = pz - bz * t, d2 = x * x + y * y + z * z, r = ra + wide * t - (inner ? inner[i * many + j] : 0);
        if (r <= 0 || d2 >= r * r || d2 < 1e-10) continue;
        // Sous le milieu d'un soulier, le tissu s'écarte de côté : poussé vers le bas, l'ourlet passerait sous la semelle et la pointe le traverserait.
        const flat = x * x + z * z, aside = group === HITS.pieds && y < 0 && flat > 1e-6, k = aside ? Math.sqrt((r * r - y * y) / flat) - 1 : r / Math.sqrt(d2) - 1;
        pos[p] += x * k; pos[p + 1] += aside ? 0 : y * k; pos[p + 2] += z * k;
        // Frottement textile au contact du corps : les plis de tension tiennent sur les hanches et les épaules.
        prev[p] += (pos[p] - prev[p]) * 0.18; prev[p + 1] += (pos[p + 1] - prev[p + 1]) * 0.18; prev[p + 2] += (pos[p + 2] - prev[p + 2]) * 0.18;
      }
    }
  };

  const leash = (t) => {
    for (let i = 0; i < n; i++) {
      const p = i * 3, gx = from[p] + (goal[p] - from[p]) * t, gy = from[p + 1] + (goal[p + 1] - from[p + 1]) * t, gz = from[p + 2] + (goal[p + 2] - from[p + 2]) * t;
      const m = slack[i];
      if (m <= 1e-4) { pos[p] = gx; pos[p + 1] = gy; pos[p + 2] = gz; continue; }
      const dx = pos[p] - gx, dy = pos[p + 1] - gy, dz = pos[p + 2] - gz, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > m) { const k = m / d; pos[p] = gx + dx * k; pos[p + 1] = gy + dy * k; pos[p + 2] = gz + dz * k; }
      if (!out) continue;
      const back = (pos[p] - gx) * out[p] + (pos[p + 1] - gy) * out[p + 1] + (pos[p + 2] - gz) * out[p + 2];
      const deep = back + (room ? room[i] : 0);
      if (deep < 0) { pos[p] -= out[p] * deep; pos[p + 1] -= out[p + 1] * deep; pos[p + 2] -= out[p + 2] * deep; }
    }
  };

  // Tissus portés dessous : chaque point relié s'appuie sur le sien, du bon côté. `lies` : [{ pos, normal, bind, press }] ; `press` : ce dont le tissu du dessous s'efface, plaqué par celui-ci.
  let lies = [];
  const lean = ({ bind, pos: P, normal: N, press = null }) => {
    for (let i = 0; i < n; i++) {
      const k = bind[i] * 3;
      if (k < 0 || !invMass[i]) continue;
      const p = i * 3, short = SPACING - (pos[p] - P[k]) * N[k] - (pos[p + 1] - P[k + 1]) * N[k + 1] - (pos[p + 2] - P[k + 2]) * N[k + 2] - (press ? press[bind[i]] : 0);
      if (short > 0) { pos[p] += N[k] * short; pos[p + 1] += N[k + 1] * short; pos[p + 2] += N[k + 2] * short; }
    }
  };
  /** @param {(x: number, z: number) => number} ground hauteur du sol sous un point */
  const land = (ground) => {
    for (let p = 0; p < pos.length; p += 3) {
      if (pos[p + 1] > GROUND) continue;
      const y = ground(pos[p], pos[p + 2]) + SPACING;
      if (pos[p + 1] >= y) continue;
      pos[p + 1] = y;
      for (let k = 0; k < 3; k++) prev[p + k] += (pos[p + k] - prev[p + k]) * GRIP;
    }
  };

  const updateNormals = () => {
    normal.fill(0);
    for (let t = 0; t < tris.length; t += 3) {
      const a = tris[t] * 3, b = tris[t + 1] * 3, c = tris[t + 2] * 3, ax = pos[a], ay = pos[a + 1], az = pos[a + 2];
      const ux = pos[b] - ax, uy = pos[b + 1] - ay, uz = pos[b + 2] - az, vx = pos[c] - ax, vy = pos[c + 1] - ay, vz = pos[c + 2] - az;
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      normal[a] += x; normal[a + 1] += y; normal[a + 2] += z;
      normal[b] += x; normal[b + 1] += y; normal[b + 2] += z;
      normal[c] += x; normal[c + 1] += y; normal[c + 2] += z;
    }
    for (let i = 0; i < normal.length; i += 3) {
      const x = normal[i], y = normal[i + 1], z = normal[i + 2], l = Math.sqrt(x * x + y * y + z * z) || 1;
      normal[i] = x / l; normal[i + 1] = y / l; normal[i + 2] = z / l;
    }
  };

  // Mesure la flexion locale des charnières (bends) pour ombrer les plis dynamiques (aisselles, coudes, taille).
  const updateCrease = () => {
    crease.fill(0);
    for (let i = 0; i < bendLen.length; i++) {
      const restL = bendLen[i];
      if (restL < 1e-5) continue;
      const ia = bends[2 * i], ib = bends[2 * i + 1], a = ia * 3, b = ib * 3;
      const dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1], dz = pos[b + 2] - pos[a + 2];
      const comp = (restL - Math.sqrt(dx * dx + dy * dy + dz * dz)) / restL;
      if (comp > 0.012) {
        const c = Math.min(1, (comp - 0.012) * 8.5);
        crease[ia] += c; crease[ib] += c;
      }
    }
    for (let i = 0; i < n; i++) crease[i] = Math.min(1, crease[i] * invDeg[i] * 1.4);
  };

  return {
    pos, normal, goal, crease, count: n,
    setParams(next) { if (next) Object.assign(cfg, next); },
    /** Pose ce tissu sur un autre, ou l'en détache (`null`). @param {{ pos: Float32Array, normal: Float32Array, bind: Int32Array, press?: Float32Array }[]} below */
    layOn(below) { lies = below; },
    // Replace le tissu d'un coup sur le corps (changement de tenue, saut de caméra).
    /** Reprend le mouvement du même tissu, coupé autrement : chaque point garde son écart à sa place. @param {{ pos: Float32Array, goal: Float32Array }} before */
    carry(before) { for (let i = 0; i < pos.length; i++) pos[i] = prev[i] = goal[i] + before.pos[i] - before.goal[i]; from.set(goal); updateNormals(); },
    reset() { pos.set(goal); prev.set(goal); from.set(goal); crease.fill(0); updateNormals(); },
    /** `passes` : petits pas par image ; moins il y en a, plus c'est rapide et souple. */
    step(dt, colliders, ground = null, passes = SUBSTEPS) {
      const h = dt / passes, g = GRAVITY * cfg.gravity * h * h, damp = cfg.damp, baseFollow = cfg.follow;
      for (let s = 1; s <= passes; s++) {
        const t = s / passes;
        for (let i = 0; i < n; i++) {
          const p = i * 3;
          if (invMass[i] === 0) {
            prev[p] = pos[p] = from[p] + (goal[p] - from[p]) * t;
            prev[p + 1] = pos[p + 1] = from[p + 1] + (goal[p + 1] - from[p + 1]) * t;
            prev[p + 2] = pos[p + 2] = from[p + 2] + (goal[p + 2] - from[p + 2]) * t;
            continue;
          }
          const f = baseFollow * followAt[i], gi = g * gravAt[i];
          const x = pos[p], y = pos[p + 1], z = pos[p + 2];
          pos[p] = x + (x - prev[p]) * damp + (from[p] + (goal[p] - from[p]) * t - x) * f;
          pos[p + 1] = y + (y - prev[p + 1]) * damp + gi + (from[p + 1] + (goal[p + 1] - from[p + 1]) * t - y) * f;
          pos[p + 2] = z + (z - prev[p + 2]) * damp + (from[p + 2] + (goal[p + 2] - from[p + 2]) * t - z) * f;
          prev[p] = x; prev[p + 1] = y; prev[p + 2] = z;
        }
        relax(pos, links, cfg.stretch, cfg.squash);
        relax(pos, links, cfg.stretch, cfg.squash);
        unfold(pos, hinges, cfg.bend, FOLD_LIMIT);
        if (cfg.hold) keepFolds(t);
        collide(colliders);
        leash(t);
        lies.forEach(lean);
        if (ground) land(ground);
      }
      from.set(goal);
      updateNormals();
      updateCrease();
    },
  };
}
