/*
 * Tissu : chaque point suit le corps mais garde une liberté limitée (`slack`).
 * Petits pas successifs : inertie, gravité, longueurs d'arêtes, collisions, laisse.
 */
const SUBSTEPS = 3, GRAVITY = -9.81;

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

export function createCloth({ position, tris, slack, groups }) {
  const n = position.length / 3;
  const { edges, edgeLen, bends, bendLen } = buildConstraints(position, tris);
  const pos = Float32Array.from(position), prev = Float32Array.from(position), normal = new Float32Array(position.length);
  const from = Float32Array.from(position), goal = new Float32Array(position.length);
  const invMass = Float32Array.from(slack, (s) => (s < 0.003 ? 0.15 : 1));

  const solve = (list, rest, stretch, squash) => {
    for (let i = 0; i < rest.length; i++) {
      const ia = list[2 * i], ib = list[2 * i + 1], a = ia * 3, b = ib * 3;
      const dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1], dz = pos[b + 2] - pos[a + 2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, wa = invMass[ia], wb = invMass[ib];
      const k = ((d - rest[i]) / d) * (d > rest[i] ? stretch : squash) / (wa + wb);
      pos[a] += dx * k * wa; pos[a + 1] += dy * k * wa; pos[a + 2] += dz * k * wa;
      pos[b] -= dx * k * wb; pos[b + 1] -= dy * k * wb; pos[b + 2] -= dz * k * wb;
    }
  };

  const collide = (colliders) => {
    for (let i = 0; i < n; i++) {
      const g = groups[i], p = i * 3;
      for (const c of colliders) {
        if (c.group !== g) continue;
        const px = pos[p] - c.ax, py = pos[p + 1] - c.ay, pz = pos[p + 2] - c.az;
        const t = Math.min(1, Math.max(0, (px * c.bx + py * c.by + pz * c.bz) / c.ll));
        const x = px - c.bx * t, y = py - c.by * t, z = pz - c.bz * t, r = c.ra + (c.rb - c.ra) * t, d2 = x * x + y * y + z * z;
        if (d2 >= r * r || d2 < 1e-10) continue;
        const d = Math.sqrt(d2), k = (r - d) / d;
        pos[p] += x * k; pos[p + 1] += y * k; pos[p + 2] += z * k;
        // Frottement léger au contact du corps.
        prev[p] += (pos[p] - prev[p]) * 0.12; prev[p + 1] += (pos[p + 1] - prev[p + 1]) * 0.12; prev[p + 2] += (pos[p + 2] - prev[p + 2]) * 0.12;
      }
    }
  };

  const leash = (t) => {
    for (let i = 0; i < n; i++) {
      const p = i * 3, gx = from[p] + (goal[p] - from[p]) * t, gy = from[p + 1] + (goal[p + 1] - from[p + 1]) * t, gz = from[p + 2] + (goal[p + 2] - from[p + 2]) * t;
      const dx = pos[p] - gx, dy = pos[p + 1] - gy, dz = pos[p + 2] - gz, d = Math.sqrt(dx * dx + dy * dy + dz * dz), m = slack[i];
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

  return {
    pos, normal, goal, count: n,
    // Replace le tissu d'un coup sur le corps (changement de tenue, saut de caméra).
    reset() { pos.set(goal); prev.set(goal); from.set(goal); updateNormals(); },
    step(dt, colliders) {
      const h = dt / SUBSTEPS, g = GRAVITY * h * h, damp = 0.982, follow = 0.018;
      for (let s = 1; s <= SUBSTEPS; s++) {
        const t = s / SUBSTEPS;
        for (let i = 0; i < pos.length; i++) {
          const v = (pos[i] - prev[i]) * damp, target = from[i] + (goal[i] - from[i]) * t;
          prev[i] = pos[i];
          pos[i] += v + (i % 3 === 1 ? g : 0) + (target - pos[i]) * follow;
        }
        solve(bends, bendLen, 0.12, 0.12);
        solve(edges, edgeLen, 0.95, 0.6);
        collide(colliders);
        leash(t);
      }
      from.set(goal);
      updateNormals();
    },
  };
}
