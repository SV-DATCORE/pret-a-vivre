// Pièces de maroquinerie montées dans Blender (tools/couture) : lecture des places entières du fichier, et grain du cuir.
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, RGBAFormat } from 'three';

/** Places d'une pièce en mètres. @param {{ position: Int16Array }} part @param {{ fine: number, middle: number[] }} scale pas des places et point d'où elles sont mesurées */
export const placesOf = ({ position }, { fine, middle }) => Float32Array.from(position, (v, i) => v * fine + middle[i % 3]);

/** Normales de longueur 1. @param {{ normal: Int8Array }} part */
export const normalsOf = ({ normal }) => Float32Array.from(normal, (v, i) => { const o = i - (i % 3); return v / Math.hypot(normal[o], normal[o + 1], normal[o + 2]); });

const SIDE = 256, CELLS = 22; // pixels et pores par tuile
export const TILE = 0.026; // côté de la tuile, en mètres

const chance = (x, y, k) => { const n = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return n - Math.floor(n); };

/** Relief du cuir : des pores serrés séparés par de fins sillons, qui se raccordent d'une tuile à l'autre. */
export function grainHeights() {
  const seed = Array.from({ length: CELLS * CELLS }, (_, i) => [i % CELLS, Math.floor(i / CELLS)].map((c, k, at) => c + 0.15 + 0.7 * chance(at[0], at[1], k)));
  return Float32Array.from({ length: SIDE * SIDE }, (_, i) => {
    const x = ((i % SIDE) / SIDE) * CELLS, y = (Math.floor(i / SIDE) / SIDE) * CELLS, cx = Math.floor(x), cy = Math.floor(y);
    let near = 9, next = 9;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const wx = (cx + dx + CELLS) % CELLS, wy = (cy + dy + CELLS) % CELLS, [sx, sy] = seed[wy * CELLS + wx];
      const d = Math.hypot(sx + cx + dx - wx - x, sy + cy + dy - wy - y);
      if (d < near) { next = near; near = d; } else if (d < next) next = d;
    }
    return Math.min(1, (next - near) * 2.6) ** 0.6;
  });
}

let shared = null;
/** Carte de normales du grain, commune à toutes les pièces de cuir. */
export function grain() {
  if (shared) return shared;
  const h = grainHeights(), at = (x, y) => h[((y + SIDE) % SIDE) * SIDE + ((x + SIDE) % SIDE)], data = new Uint8Array(SIDE * SIDE * 4);
  for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) {
    const dx = at(x - 1, y) - at(x + 1, y), dy = at(x, y - 1) - at(x, y + 1), l = Math.hypot(dx, dy, 1);
    data.set([dx / l, dy / l, 1 / l].map((v) => Math.round((v * 0.5 + 0.5) * 255)).concat(255), (y * SIDE + x) * 4);
  }
  shared = Object.assign(new DataTexture(data, SIDE, SIDE, RGBAFormat), {
    wrapS: RepeatWrapping, wrapT: RepeatWrapping, magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, colorSpace: NoColorSpace, needsUpdate: true,
  });
  shared.repeat.set(1 / TILE, 1 / TILE);
  return shared;
}
