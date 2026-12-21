// Génère src/assets/geometrie.bin : mannequin et vêtements, avec poids d'animation et patrons.
import { mkdirSync, writeFileSync } from 'node:fs';
import * as shapes from '../src/body/shapes.js';
import { brows, HAIR, head as headShape, lips } from '../src/body/face.js';
import { humanize, humanizeNormal } from '../src/body/proportions.js';
import { ARM_DIR, bonePos } from '../src/body/skeleton.js';
import { bodyWeights, garmentWeights, packWeights } from '../src/body/weights.js';
import { centroid, compact, gradient, keep, relax, smoothstep, splitMesh, surfaceNets, weld } from '../src/core/sdf.js';
import { COLLAR_LENGTH, collarUV, REGION, uvFor } from '../src/garment/atlas.js';

const S = bonePos('armL');
const SEAM_Z = S[2];
const chunks = [];
let offset = 0;
const pack = (typed) => {
  const buf = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
  const pad = Buffer.alloc((4 - (buf.length % 4)) % 4);
  const ref = { type: typed.constructor.name, offset, length: typed.length };
  chunks.push(buf, pad);
  offset += buf.length + pad.length;
  return ref;
};
const skin = (verts, weights) => {
  const all = verts.map((p) => packWeights(weights(p)));
  return { skinIndex: pack(new Uint8Array(all.flatMap((w) => w.idx))), skinWeight: pack(new Uint8Array(all.flatMap((w) => w.wt))) };
};
const flat = (verts) => pack(new Float32Array(verts.flat()));
// Tout est dessiné sur le patron, puis amené aux proportions humaines au moment d'écrire le fichier.
const placed = (verts) => flat(verts.map(humanize)), turned = (verts, normals) => flat(verts.map((p, i) => humanizeNormal(p, normals[i])));
const indices = (tris) => pack(new Uint32Array(tris.flat()));

const net = (sdf, min, max, cell, rounds = 4) => relax(surfaceNets(sdf, min, max, cell), sdf, rounds);
const cutAbove = (mesh, f) => keep(splitMesh(mesh, f), (c) => f(c) < 0);
const bothSides = ({ verts, tris }) => ({
  verts: [...verts, ...verts.map(([x, y, z]) => [-x, y, z])],
  tris: [...tris, ...tris.map(([a, b, c]) => [a + verts.length, c + verts.length, b + verts.length])],
});
const part = (mesh, sdf, weights) => ({
  position: placed(mesh.verts),
  normal: turned(mesh.verts, mesh.verts.map((p) => gradient(sdf, [Math.abs(p[0]), p[1], p[2]]).dir.map((v, i) => (i === 0 && p[0] < 0 ? -v : v)))),
  index: indices(mesh.tris), ...skin(mesh.verts, weights),
});

function bakeBody() {
  const t = (p) => (p[0] - S[0]) * ARM_DIR[0] + (p[1] - S[1]) * ARM_DIR[1];
  const wrist = 0.54;
  const arm = cutAbove(net(shapes.armBare, [0.1, 0.96, -0.1], [0.56, 1.5, 0.1], 0.0085), (p) => t(p) - wrist + 0.004);
  const hand = cutAbove(net(shapes.hand, [0.48, 0.75, -0.08], [0.72, 1.04, 0.1], 0.0036, 3), (p) => wrist - 0.001 - t(p));
  const leg = cutAbove(cutAbove(net(shapes.leg, [0, 0.03, -0.12], [0.2, 1.04, 0.12], 0.0095), (p) => 0.07 - p[1]), (p) => p[1] - 0.83);
  const shoe = cutAbove(net(shapes.shoe, [0.03, -0.01, -0.13], [0.17, 0.2, 0.22], 0.0058), (p) => p[1] - 0.122 - p[2] * 0.25);
  const sole = net(shapes.sole, [0.03, -0.02, -0.13], [0.17, 0.07, 0.22], 0.0052);
  const torso = cutAbove(cutAbove(net(shapes.torso, [-0.26, 0.74, -0.18], [0.26, 1.56, 0.18], 0.0115), (p) => p[1] - 1.5), (p) => 0.93 - p[1]);
  const head = cutAbove(net(headShape, [-0.13, 1.46, -0.15], [0.13, 1.86, 0.15], 0.0044, 3), (p) => 1.498 - p[1]);
  return {
    torso: part(torso, shapes.torso, bodyWeights.trunk), head: part(head, headShape, bodyWeights.head),
    arms: part(bothSides(arm), shapes.armBare, bodyWeights.arm), hands: part(bothSides(hand), shapes.hand, bodyWeights.arm),
    legs: part(bothSides(leg), shapes.leg, bodyWeights.leg), shoes: part(bothSides(shoe), shapes.shoe, bodyWeights.foot),
    soles: part(bothSides(sole), shapes.sole, bodyWeights.foot),
  };
}

// Sourcils, lèvres et coiffures : des pièces rigides, accrochées à l'os de la tête.
function bakeFace() {
  const head = bonePos('head');
  const solid = (sdf, lo, hi, cell) => {
    const mesh = net(sdf, lo, hi, cell, 3);
    return { position: flat(mesh.verts.map((p) => p.map((v, k) => v - head[k]))), normal: flat(mesh.verts.map((p) => gradient(sdf, p).dir)), index: indices(mesh.tris) };
  };
  return {
    lips: solid(lips, [-0.034, 1.58, 0.05], [0.034, 1.63, 0.115], 0.0008), brows: solid(brows, [-0.064, 1.68, 0.03], [0.064, 1.715, 0.115], 0.001),
    hair: Object.fromEntries(Object.entries(HAIR).map(([name, sdf]) => [name, solid(sdf, [-0.15, 1.54, -0.18], [0.15, 1.89, 0.14], 0.0044)])),
  };
}

function bakeBottoms(name, hemY) {
  const sdf = shapes[name];
  const mesh = cutAbove(cutAbove(net(sdf, [-0.28, 0.02, -0.2], [0.28, 1.1, 0.2], 0.0125), (p) => p[1] - 0.99), (p) => hemY - p[1]);
  return part(mesh, sdf, bodyWeights.bottoms);
}

// Contours ouverts du tissu, sous forme de boucles ordonnées.
function boundaryLoops(tris) {
  const open = new Map();
  for (const t of tris) for (let i = 0; i < 3; i++) open.set(`${t[i]}_${t[(i + 1) % 3]}`, [t[i], t[(i + 1) % 3]]);
  const next = new Map();
  for (const [a, b] of open.values()) if (!open.has(`${b}_${a}`)) next.set(a, b);
  const loops = [];
  while (next.size) {
    const loop = [];
    let v = next.keys().next().value;
    while (next.has(v)) { loop.push(v); const n = next.get(v); next.delete(v); v = n; }
    loops.push(loop);
  }
  return loops.filter((l) => l.length > 8);
}

// Bord-côte du maillot ou col de la chemise, construits le long de l'encolure.
// Col déplié : longueur mesurée au milieu du tombant, hauteur mesurée depuis le pli.
const FOLD = 5, MID = 7;
function collarPattern(rings) {
  const placedRings = rings.map((r) => r.map(humanize)), far = (a, b) => Math.hypot(...a.map((v, k) => v - b[k]));
  const along = placedRings.reduce((s, r, i) => [...s, i ? s[i - 1] + far(r[MID], placedRings[i - 1][MID]) : 0], []), total = along.at(-1);
  console.log('col', `${(total * 100).toFixed(1)} cm, prévu ${COLLAR_LENGTH * 100}`);
  return placedRings.flatMap((r, i) => {
    const run = r.reduce((s, p, j) => [...s, j ? s[j - 1] + far(p, r[j - 1]) : 0], []);
    return r.map((_, j) => collarUV((along[i] / total - 0.5) * COLLAR_LENGTH, run[j] - run[FOLD]));
  });
}

function bakeCollar(kind, sdf, weights) {
  const rings = [], tris = [];
  const closed = kind !== 'chemise' && kind !== 'polo';
  if (closed) {
    const prof = kind === 'tunique'
      ? [[.004,-.007],[.004,.003],[.001,.032],[-.001,.034],[-.004,.032],[-.003,.003],[-.002,-.006]]
      : [[0.0035, -0.0075], [0.0058, -0.002], [0.005, 0.008], [0.0015, 0.0155], [-0.0025, 0.0168], [-0.0052, 0.0145], [-0.005, 0.006], [-0.0035, -0.0075]];
    const around = Array.from({ length: 96 }, (_, i) => (i / 96) * Math.PI * 2);
    shapes.necklineCurve(kind, around).forEach(({ p, out, axis }) => rings.push(prof.map(([o, h]) => p.map((v, k) => v + out[k] * o + axis[k] * h))));
  } else {
    // Col de chemise : un pied droit cousu à l'encolure, puis un tombant couché sur le tissu.
    const N = 96, gap = 0.5;
    const angles = Array.from({ length: N + 1 }, (_, i) => gap + (i / N) * (2 * Math.PI - 2 * gap));
    const outside = (p, lift) => {
      let q = p;
      for (let k = 0; k < 4; k++) { const d = sdf(q); if (d >= lift) break; const g = gradient(sdf, q).dir; q = q.map((v, i) => v + g[i] * (lift - d)); }
      return q;
    };
    shapes.necklineCurve(kind, angles).forEach(({ p, out, axis }, i) => {
      const front = Math.max(0, Math.cos(angles[i])), edge = Math.min(i, N - i) / N, tip = Math.exp(-((edge / 0.075) ** 2));
      const stand = 0.03 - 0.006 * front, drop = 0.047 + 0.036 * tip, flare = 0.02 + 0.018 * front, slide = tip * 0.02 * (i < N / 2 ? 1 : -1);
      const at = (o, h, s = 0) => p.map((v, k) => v + out[k] * o + axis[k] * h + (k === 0 ? s : 0));
      rings.push([
        at(-0.003, -0.012), at(-0.0035, 0.008), at(-0.004, stand * 0.75), at(-0.0015, stand), at(0.003, stand + 0.003), at(0.0075, stand),
        ...[0.3, 0.6, 0.85, 1].map((t) => outside(at(0.009 + flare * t, stand - drop * t, slide * t), 0.0075 - 0.0025 * t)),
        outside(at(0.008 + flare, stand - drop + 0.001, slide), 0.0022),
      ]);
    });
  }
  const m = rings[0].length, n = rings.length;
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let j = 0; j < m - 1; j++) {
    const a = i * m + j, b = ((i + 1) % n) * m + j;
    // La face visible du col (le tombant) se parcourt vers le bas : on inverse le sens pour que sa normale sorte.
    if (closed) tris.push([a, b, b + 1], [a, b + 1, a + 1]); else tris.push([a, b + 1, b], [a, a + 1, b + 1]);
  }
  const all = rings.flat();
  // Bord du tombant rapporté sur le patron du buste : c'est là que le col fait de l'ombre.
  const border = closed ? [] : [...rings[0].slice(6, 9), ...rings.map((r) => r[9]), ...rings.at(-1).slice(6, 9).reverse()];
  const line = border.flatMap((p) => uvFor(p[2] > SEAM_Z ? REGION.front : REGION.back, p));
  const uv = closed ? rings.flatMap((r, i) => r.map((_, j) => [i / n, j / (m - 1)])) : collarPattern(rings);
  // Le col suit le buste comme le bord de l'encolure auquel il est cousu.
  return { collar: { position: placed(all), index: indices(tris), uv: pack(new Float32Array(uv.flat())), ...skin(all, (p) => weights([p[0] * 0.6, Math.min(p[1], 1.47), p[2]])) }, collarLine: pack(new Float32Array(line)) };
}

const regionOf = (c, def) => {
  const isArm = def.arms(c) < def.trunk(c) && Math.abs(c[0]) > 0.12;
  if (isArm) return c[0] > 0 ? REGION.sleeveL : REGION.sleeveR;
  return c[2] > SEAM_Z ? REGION.front : REGION.back;
};

function bakeGarment(kind) {
  const def = shapes.GARMENTS[kind];
  const cell = 0.0142;
  let mesh = net(def.sdf, [-0.64, 0.68, -0.21], [0.64, 1.54, 0.21], cell, 6);
  const armT = (p) => (Math.abs(p[0]) - S[0]) * ARM_DIR[0] + (p[1] - S[1]) * ARM_DIR[1];
  const sleeveCut = (p) => (def.arms(p) < def.trunk(p) + 0.02 && Math.abs(p[0]) > 0.2 ? armT(p) - def.sleeveEnd : -0.05);
  mesh = cutAbove(cutAbove(cutAbove(mesh, def.neck), def.hem), sleeveCut);
  const armhole = (p) => (Math.abs(p[0]) > 0.12 ? def.arms(p) - def.trunk(p) : 0.05);
  mesh = weld(compact(splitMesh(splitMesh(mesh, armhole), (p) => p[2] - SEAM_Z, 0.0035)), 0.0035);
  const { verts, tris } = mesh;
  const normals = verts.map((p) => gradient(def.sdf, p).dir);
  const loops = boundaryLoops(tris);
  const meanY = (l) => l.reduce((s, i) => s + verts[i][1], 0) / l.length, spanX = (l) => Math.max(...l.map((i) => Math.abs(verts[i][0])));
  const neckLoop = loops.reduce((a, b) => (meanY(b) > meanY(a) && spanX(b) < 0.16 ? b : a));

  const simIndex = [], off = [], uv = [], index = [], cache = new Map();
  const render = (i, c, region, inner = 0) => {
    const p = verts[i];
    const side = c[2] > SEAM_Z ? 1 : -1;
    const key = `${i}_${region}_${region > 1 && Math.abs(p[2] - SEAM_Z) < 2e-3 ? side : 0}_${inner}`;
    if (!cache.has(key)) {
      const q = region > 1 && Math.abs(p[2] - SEAM_Z) < 2e-3 ? [p[0], p[1], SEAM_Z + side * 1e-5] : p;
      cache.set(key, simIndex.length);
      simIndex.push(i); off.push(inner); uv.push(...uvFor(region, q));
    }
    return cache.get(key);
  };
  const regions = tris.map((t) => regionOf(centroid(verts, t), def));
  tris.forEach((t, k) => { const c = centroid(verts, t); index.push(...t.map((i) => render(i, c, regions[k]))); });
  // Ourlets : une bande repliée vers l'intérieur donne son épaisseur au tissu.
  const near = verts.map(() => new Set());
  tris.forEach(([a, b, c]) => { near[a].add(b).add(c); near[b].add(a).add(c); near[c].add(a).add(b); });
  for (const loop of loops.filter((l) => l !== neckLoop)) {
    const edge = new Set(loop);
    const inward = loop.map((i) => [...near[i]].filter((j) => !edge.has(j)).sort((a, b) => Math.hypot(...verts[a].map((v, k) => v - verts[i][k])) - Math.hypot(...verts[b].map((v, k) => v - verts[i][k])))[0] ?? i);
    loop.forEach((a, k) => {
      const n = (k + 1) % loop.length, b = loop[n], c = verts[inward[k]];
      const region = regionOf(c, def);
      const [A, B, C, D] = [render(a, c, region), render(b, c, region), render(inward[n], c, region, -0.0045), render(inward[k], c, region, -0.0045)];
      index.push(B, A, D, B, D, C);
    });
  }
  // Liberté du tissu : nulle aux épaules, maximale à l'ourlet.
  const slack = verts.map((p) => {
    const arm = def.arms(p) < def.trunk(p), t = armT(p);
    const s = arm ? smoothstep(0.0, def.sleeveEnd, t) * (kind === 'maillot' ? 0.042 : 0.025) : smoothstep(1.42, 0.84, p[1]) * 0.081;
    return 0.0015 + s * (arm && kind === 'chemise' && t > 0.44 ? 0.25 : 1);
  });
  const weights = garmentWeights(def);
  const row = { chemise: [1.36, 1.28, 1.2, 1.12, 1.04, .96, .88], polo: [1.371, 1.314], tunique: [1.391,1.31,1.229,1.148,1.067,.986,.905] };
  const buttons = (row[kind] ?? []).map((y) => {
    const k = tris.findIndex((t) => {
      const [a, b, c] = t.map((i) => verts[i]);
      if (normals[t[0]][2] < 0.2) return false;
      const sgn = (p, q, r) => (p[0] - r[0]) * (q[1] - r[1]) - (q[0] - r[0]) * (p[1] - r[1]);
      const o = [kind === 'tunique' ? -.067 : .0004, y], d = [sgn(o, a, b), sgn(o, b, c), sgn(o, c, a)];
      return d.every((v) => v >= 0) || d.every((v) => v <= 0);
    });
    return tris[k];
  }).filter(Boolean);
  if (buttons.length !== (row[kind]?.length ?? 0)) throw new Error('Bouton hors du patron ' + kind);
  console.log(kind, { sim: verts.length, tris: tris.length, rendu: simIndex.length, boucles: loops.map((l) => l.length), boutons: buttons.length });
  return {
    position: placed(verts), normal: turned(verts, normals), simTris: indices(tris), slack: pack(new Float32Array(slack)), ...skin(verts, weights),
    simIndex: pack(new Uint32Array(simIndex)), offset: pack(new Float32Array(off)), uv: pack(new Float32Array(uv)), index: pack(new Uint32Array(index)),
    ...bakeCollar(kind, def.sdf, weights), buttons: indices(buttons), bottoms: def.bottoms,
  };
}

const t0 = Date.now();
const header = {
  body: bakeBody(), face: bakeFace(),
  bottoms: { shorts: bakeBottoms('shorts', 0.565), trousers: bakeBottoms('trousers', 0.078) },
  garments: Object.fromEntries(Object.keys(shapes.GARMENTS).map((kind) => [kind, bakeGarment(kind)])),
};
const json = Buffer.from(JSON.stringify(header));
const padded = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
const size = Buffer.alloc(4);
size.writeUInt32LE(padded.length);
mkdirSync('src/assets', { recursive: true });
writeFileSync('src/assets/geometrie.bin', Buffer.concat([size, padded, ...chunks]));
for (const [k, v] of Object.entries({ ...header.body, ...header.bottoms })) console.log(k, v.position.length / 3, 'sommets');
console.log(`${((offset + padded.length) / 1e6).toFixed(2)} Mo en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
