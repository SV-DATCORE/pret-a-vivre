/*
 * Tissu : chaque point suit le corps mais garde une liberté limitée (`slack`).
 * Petits pas successifs : inertie, gravité, flexion, arêtes (double passe), collisions, laisse.
 */
const SUBSTEPS = 4, GRAVITY = -9.81;
const DEFAULTS = { bend: 0.16, stretch: 0.95, squash: 0.58, damp: 0.980, gravity: 1.0, follow: 0.010 };

export function buildConstraints(position, tris) {
  const seen = new Map(), edges = [], bends = [];
  for (let t = 0; t < tris.length; t += 3) for (let i = 0; i < 3; i++) {
    const a = tris[t + i], b = tris[t + ((i + 1) % 3)], c = tris[t + ((i + 2) % 3)];
    const key = a < b ? `${a}_${b}` : `${b}_${a}`;
    if (seen.has(key)) bends.push(seen.get(key), c); else { seen.set(key, c); edges.push(a, b); }
  }
  const length = (list) => Float32Array.from({ length: list.length / 2 }, (_, i) => {
    const a = list[2 * i] * 3, b = list[2 * i + 1] * 3;
    return Math.hypot(position[a] - position[b], position[a + 1] - position[b + 1], position[a + 2] - position[b + 2]);
  });
  return { edges: Uint32Array.from(edges), edgeLen: length(edges), bends: Uint32Array.from(bends), bendLen: length(bends) };
}

export function createCloth({ position, tris, slack, groups, params }) {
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

  const cfg = { ...DEFAULTS, ...params };

  const solve = (list, rest, stretch, squash) => {
    for (let i = 0; i < rest.length; i++) {
      const ia = list[2 * i], ib = list[2 * i + 1], wa = invMass[ia], wb = invMass[ib], wSum = wa + wb;
      if (!wSum) continue;
      const a = ia * 3, b = ib * 3;
      const dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1], dz = pos[b + 2] - pos[a + 2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
      const k = ((d - rest[i]) / d) * (d > rest[i] ? stretch : squash) / wSum;
      pos[a] += dx * k * wa; pos[a + 1] += dy * k * wa; pos[a + 2] += dz * k * wa;
      pos[b] -= dx * k * wb; pos[b + 1] -= dy * k * wb; pos[b + 2] -= dz * k * wb;
    }
  };

  const collide = (colliders) => {
    for (let i = 0; i < n; i++) {
      if (invMass[i] === 0) continue;
      const g = groups[i], p = i * 3;
      for (const c of colliders) {
        if (c.group !== g) continue;
        const px = pos[p] - c.ax, py = pos[p + 1] - c.ay, pz = pos[p + 2] - c.az;
        const t = Math.min(1, Math.max(0, (px * c.bx + py * c.by + pz * c.bz) / c.ll));
        const x = px - c.bx * t, y = py - c.by * t, z = pz - c.bz * t, r = c.ra + (c.rb - c.ra) * t, d2 = x * x + y * y + z * z;
        if (d2 >= r * r || d2 < 1e-10) continue;
        const d = Math.sqrt(d2), k = (r - d) / d;
        pos[p] += x * k; pos[p + 1] += y * k; pos[p + 2] += z * k;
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
    }
  };

  const updateNormals = () => {
    normal.fill(0);
    for (let t = 0; t < tris.length; t += 3) {
      const a = tris[t] * 3, b = tris[t + 1] * 3, c = tris[t + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      for (const i of [a, b, c]) { normal[i] += x; normal[i + 1] += y; normal[i + 2] += z; }
    }
    for (let i = 0; i < normal.length; i += 3) {
      const l = Math.hypot(normal[i], normal[i + 1], normal[i + 2]) || 1;
      normal[i] /= l; normal[i + 1] /= l; normal[i + 2] /= l;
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
    // Replace le tissu d'un coup sur le corps (changement de tenue, saut de caméra).
    reset() { pos.set(goal); prev.set(goal); from.set(goal); crease.fill(0); updateNormals(); },
    step(dt, colliders) {
      const h = dt / SUBSTEPS, g = GRAVITY * cfg.gravity * h * h, damp = cfg.damp, baseFollow = cfg.follow;
      for (let s = 1; s <= SUBSTEPS; s++) {
        const t = s / SUBSTEPS;
        for (let i = 0; i < n; i++) {
          const p = i * 3;
          if (invMass[i] === 0) {
            prev[p] = pos[p] = from[p] + (goal[p] - from[p]) * t;
            prev[p + 1] = pos[p + 1] = from[p + 1] + (goal[p + 1] - from[p + 1]) * t;
            prev[p + 2] = pos[p + 2] = from[p + 2] + (goal[p + 2] - from[p + 2]) * t;
            continue;
          }
          const f = baseFollow * followAt[i], gi = g * gravAt[i];
          for (let k = 0; k < 3; k++) {
            const idx = p + k, v = (pos[idx] - prev[idx]) * damp, target = from[idx] + (goal[idx] - from[idx]) * t;
            prev[idx] = pos[idx];
            pos[idx] += v + (k === 1 ? gi : 0) + (target - pos[idx]) * f;
          }
        }
        solve(bends, bendLen, cfg.bend, cfg.bend);
        solve(edges, edgeLen, cfg.stretch, cfg.squash);
        solve(edges, edgeLen, cfg.stretch, cfg.squash);
        collide(colliders);
        leash(t);
      }
      from.set(goal);
      updateNormals();
      updateCrease();
    },
  };
}
