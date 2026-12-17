// Fil souple tendu entre deux points : un tube fin recalculé à chaque image.
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, MeshPhysicalMaterial, Vector3 } from 'three';

export function createRope({ segments = 40, radius = 0.005, sides = 6, color = '#f7bd16' } = {}) {
  const ring = sides + 1, count = (segments + 1) * ring, index = [];
  for (let i = 0; i < segments; i++) for (let j = 0; j < sides; j++) { const a = i * ring + j, b = a + ring; index.push(a, b, a + 1, b, b + 1, a + 1); }
  const geometry = new BufferGeometry(), position = new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage), normal = new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position', position).setAttribute('normal', normal).setIndex(index);
  const mesh = new Mesh(geometry, new MeshPhysicalMaterial({ color, roughness: 0.5, sheen: 0.5 }));
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  const p = new Vector3(), next = new Vector3(), dir = new Vector3(), side = new Vector3(), up = new Vector3(), ref = new Vector3();
  return {
    mesh,
    // `curve(t, cible)` écrit le point du fil pour t ∈ [0, 1].
    shape(curve) {
      for (let i = 0; i <= segments; i++) {
        curve(i / segments, p); curve(Math.min(1, (i + 0.5) / segments), next);
        if (i === segments) { curve((i - 0.5) / segments, next); dir.subVectors(p, next); } else dir.subVectors(next, p);
        if (dir.lengthSq() < 1e-12) dir.set(0, 1, 0);
        dir.normalize();
        side.crossVectors(dir, Math.abs(dir.y) > 0.95 ? ref.set(1, 0, 0) : ref.set(0, 1, 0)).normalize(); up.crossVectors(side, dir);
        for (let j = 0; j < ring; j++) {
          const a = (j / sides) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = (i * ring + j) * 3;
          for (const [o, axis] of ['x', 'y', 'z'].entries()) { const n = side[axis] * c + up[axis] * s; normal.array[k + o] = n; position.array[k + o] = p[axis] + n * radius; }
        }
      }
      position.needsUpdate = normal.needsUpdate = true;
    },
    // Fil qui pend légèrement entre A et B.
    hang(a, b, sag) { this.shape((t, out) => { out.lerpVectors(a, b, t); out.y -= sag * 4 * t * (1 - t); }); },
  };
}
