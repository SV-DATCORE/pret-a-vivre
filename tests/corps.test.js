// Le mannequin : proportions, poids, mouvements et regard.
import { readFileSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { parseClips, sampleClip } from '../src/body/clips.js';
import { HAIR, head, lips, brows } from '../src/body/face.js';
import { blinkAt, glanceAt } from '../src/body/head.js';
import { addMotion, blendPoses, createDirector, cycles, dress, fittingPose, RUNWAY, stancePose } from '../src/body/motion.js';
import { createMannequin } from '../src/body/mannequin.js';
import { humanize, humanizeNormal, level } from '../src/body/proportions.js';
import { armBare, GARMENTS, hand, leg, NECKLINES, necklineCurve, shoe, shorts, sole, torso, trousers } from '../src/body/shapes.js';
import { BONE_INDEX, BONES, bonePos, restPos } from '../src/body/skeleton.js';
import { bodyWeights, garmentWeights, packWeights } from '../src/body/weights.js';
import { parseGeometry } from '../src/core/geometry.js';

const read = (name) => { const b = readFileSync(new URL(`../src/assets/${name}`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const clips = parseClips(read('mouvements.bin')), geo = parseGeometry(read('geometrie.bin'));
const gap = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

describe('proportions', () => {
  it('conserve la silhouette de référence hors coiffure et dégage le col', () => {
    const { position } = geo.body.head;
    let vertex = 0, chin = Infinity;
    for (let i = 0; i < position.length; i += 3) {
      vertex = Math.max(vertex, position[i+1]);
      if (position[i+2] > .04) chin = Math.min(chin, position[i+1]);
    }
    expect(vertex).toBeCloseTo(1.81, 2);
    expect(vertex / (vertex - chin)).toBeCloseTo(7.9, 1);
    expect(chin - restPos('armL')[1]).toBeGreaterThan(.13);
    expect(restPos('shinL')[1]).toBeCloseTo(.53, 2);
  });

  it('présente les deux bras à 20° avec les coudes droits', () => {
    const pose = fittingPose(), vertical = new Vector3(0, -1, 0);
    for (const side of ['L', 'R']) {
      const direction = new Vector3(...restPos('fore'+side)).sub(new Vector3(...restPos('arm'+side)));
      direction.applyQuaternion(pose.q[BONE_INDEX['arm'+side]]);
      expect(direction.angleTo(vertical) * 180 / Math.PI).toBeCloseTo(20, 1);
      expect(pose.q[BONE_INDEX['fore'+side]].angleTo(new Quaternion())).toBeCloseTo(0);
    }
  });

  it('pose réellement les deux semelles sur le sol pendant les poses statiques et au repos', () => {
    const avatar = createMannequin(geo), soles = avatar.meshes.soles, p = new Vector3();
    const { position } = soles.geometry.attributes;
    const rest = cycles(clips).AN_Repos;
    const samples = Array.from({ length: 12 }, (_, i) => rest.at(i * rest.duration / 12));
    for (const pose of [fittingPose(), stancePose('L'), stancePose('R'), ...samples]) {
      avatar.apply({ pose, walk: 0, yaw: 0 });
      const low = [Infinity, Infinity, Infinity, Infinity];
      for (let i = 0; i < position.count; i++) {
        const part = (position.getX(i) > 0 ? 2 : 0) + (position.getZ(i) > .02 ? 1 : 0);
        low[part] = Math.min(low[part], soles.getVertexPosition(i,p).y);
      }
      expect(Math.max(...low.map(Math.abs))).toBeLessThan(.005);
    }
  });

  it('donne une carrure humaine', () => {
    const height = 1.8, upper = gap(restPos('armL'), restPos('foreL')), fore = gap(restPos('foreL'), restPos('handL'));
    expect(restPos('armL')[1] / height).toBeCloseTo(0.81, 1);
    expect(restPos('thighL')[1] / height).toBeCloseTo(0.53, 1);
    expect(upper / height).toBeGreaterThan(0.17); expect(upper / height).toBeLessThan(0.195);
    expect(fore).toBeLessThan(upper);
  });
  it('reste symétrique et laisse les pieds au sol', () => {
    const p = [0.21, 1.2, 0.03], a = humanize(p), b = humanize([-p[0], p[1], p[2]]);
    expect(b).toEqual([-a[0], a[1], a[2]]);
    expect(level(0)).toBe(0);
    expect(humanize([0.1, 0.05, 0])[1]).toBeCloseTo(0.05);
  });
  it('garde des normales unitaires', () => {
    const n = humanizeNormal([0.3, 1.25, 0], [0.7071, 0, 0.7071]);
    expect(Math.hypot(...n)).toBeCloseTo(1);
    expect(n[0]).toBeGreaterThan(0.3);
  });
  it('relie chaque os à un parent déjà posé', () => {
    BONES.forEach((b, i) => b.parent && expect(BONE_INDEX[b.parent]).toBeLessThan(i));
    expect(bonePos('armR')[0]).toBe(-bonePos('armL')[0]);
  });
});

describe('formes', () => {
  it('place la matière au bon endroit', () => {
    const inside = [[torso, [0, 1.2, 0]], [armBare, bonePos('foreL')], [leg, [0.093, 0.7, 0]], [shoe, [0.1, 0.05, 0.03]], [sole, [0.1, 0.017, 0.03]], [head, [0, 1.66, 0]]];
    inside.forEach(([f, p]) => { expect(f(p)).toBeLessThan(0); expect(f([p[0], p[1] + 3, p[2]])).toBeGreaterThan(0); });
    [shorts, trousers, hand, lips, brows, ...Object.values(HAIR)].forEach((f) => expect(f([3, 3, 3])).toBeGreaterThan(0));
  });
  it('ferme l’encolure sur la nuque comme devant', () => {
    for (const kind of Object.keys(NECKLINES)) {
      const { sdf, neck, hem } = GARMENTS[kind], angles = Array.from({ length: 48 }, (_, i) => (i / 48) * Math.PI * 2), line = necklineCurve(kind, angles);
      // Chaque point du bord touche le tissu, et deux voisins restent proches : pas d'encoche.
      line.forEach(({ p }, i) => { expect(Math.abs(sdf(p))).toBeLessThan(0.002); expect(gap(p, line[(i + 1) % 48].p)).toBeLessThan(0.02); });
      expect(neck([0, 1.1, 0.1])).toBeLessThan(0);
      expect(neck([0, 1.5, -0.016])).toBeGreaterThan(0);
      expect(hem([0, 0.5, 0.1])).toBeGreaterThan(0);
    }
  });
});

describe('poids', () => {
  const total = (w) => Object.values(w).reduce((s, v) => s + v, 0);
  it('répartit toujours un poids entier', () => {
    const points = [[0.02, 1.0, 0.05], [0.12, 1.4, 0], [-0.3, 1.2, 0], [0.09, 0.5, 0], [-0.1, 0.08, 0.1], [0.01, 1.57, 0.04], [0.05, 0.15, 0]];
    points.forEach((p) => {
      Object.values(bodyWeights).forEach((f) => expect(total(f(p))).toBeCloseTo(1, 6));
      Object.values(GARMENTS).forEach((g) => expect(total(garmentWeights(g)(p))).toBeCloseTo(1, 6));
    });
  });
  it('emballe quatre os au plus, somme 255', () => {
    const { idx, wt } = packWeights({ hips: 0.1, spine: 0.3, chest: 0.2, neck: 0.15, head: 0.25 });
    expect(wt.reduce((a, b) => a + b)).toBe(255);
    expect(idx[0]).toBe(BONE_INDEX.spine);
    expect(idx).not.toContain(BONE_INDEX.hips === 0 ? -1 : BONE_INDEX.hips);
  });
  it('livre une géométrie saine', () => {
    for (const g of [geo.garments.maillot, geo.garments.chemise]) {
      expect(g.position.every(Number.isFinite)).toBe(true);
      for (let i = 0; i < g.skinWeight.length; i += 4) expect(g.skinWeight[i] + g.skinWeight[i + 1] + g.skinWeight[i + 2] + g.skinWeight[i + 3]).toBe(255);
    }
  });
});

describe('mouvements', () => {
  const unit = (pose) => pose.q.forEach((q) => expect(q.length()).toBeCloseTo(1, 4));
  it('boucle sans saut', () => {
    for (const clip of Object.values(clips).filter((c) => c.loop)) {
      const a = sampleClip(clip, 0), b = sampleClip(clip, clip.duration - 1e-4), c = sampleClip(clip, -0.5);
      a.q.forEach((q, i) => expect(q.angleTo(b.q[i])).toBeLessThan(0.02));
      unit(c);
    }
  });
  it('s’arrête à la fin d’un geste unique', () => {
    const pivot = clips.AN_DemiTour, end = sampleClip(pivot, 99);
    expect(Math.abs(end.yaw)).toBeCloseTo(Math.PI, 0);
    expect(end.yaw).toBeCloseTo(sampleClip(pivot, pivot.duration).yaw);
  });
  it('pose la main sur la hanche du côté demandé', () => {
    const L = stancePose('L'), R = stancePose('R');
    expect(L.shift.x).toBeCloseTo(-R.shift.x);
    expect(L.q[BONE_INDEX.foreL].angleTo(new Quaternion())).toBeGreaterThan(1);
    expect(R.q[BONE_INDEX.foreR].angleTo(new Quaternion())).toBeGreaterThan(1);
    unit(L); unit(R);
  });
  it('mélange, ajoute et habille les poses', () => {
    const a = stancePose('L'), b = stancePose('R');
    expect(blendPoses(a, b, 0)).toBe(a); expect(blendPoses(a, b, 1)).toBe(b);
    unit(blendPoses(a, b, 0.5));
    addMotion(a, b, b, 1).q.forEach((q, i) => expect(q.angleTo(a.q[i])).toBeLessThan(1e-3));
    const looking = dress(a, { open: 4, look: { yaw: 0.5, pitch: 0 }, gaze: 1 });
    expect(looking.q[BONE_INDEX.head].angleTo(a.q[BONE_INDEX.head])).toBeGreaterThan(0.05);
  });
  it('propose la marche et les deux poses à exporter', () => {
    const loops = cycles(clips);
    expect(Object.keys(loops)).toEqual(['AN_Marche', 'AN_Catalogue', 'AN_Repos']);
    Object.values(loops).forEach((l) => unit(l.at(l.duration / 3)));
  });
  it('enchaîne aller, pose, demi-tour et retour', () => {
    const director = createDirector(clips), steps = [];
    director.setMode('defiler');
    let z = RUNWAY.back;
    for (let i = 0; i < 60 * 40; i++) {
      const { step, yaw, pose } = director.update(1 / 60, { x: 0.1, z });
      z += director.state.walk * Math.cos(yaw) * 0.018; // pas d'un mètre par seconde environ
      if (steps.at(-1) !== step) steps.push(step);
      if (i % 200 === 0) unit(pose);
      expect(z).toBeLessThan(RUNWAY.front + 0.5); expect(z).toBeGreaterThan(RUNWAY.back - 0.6);
    }
    expect(steps.slice(0, 5)).toEqual(['aller', 'pose', 'demi-tour', 'retour', 'retour-face']);
  });
  it('borne le regard et revient à zéro', () => {
    const director = createDirector(clips);
    director.lookAt(9, -9);
    expect(director.state.target).toEqual({ yaw: 0.85, pitch: -0.35 });
    director.swapSide(); expect(director.state.side).toBe('R');
    director.update(0.5); director.reset();
    expect(director.state.clock).toBe(0);
  });
  it('cligne des yeux par moments et bouge peu le regard', () => {
    const samples = Array.from({ length: 4000 }, (_, i) => blinkAt(i * 0.01));
    expect(Math.min(...samples)).toBeLessThan(0.1);
    expect(samples.filter((v) => v === 1).length).toBeGreaterThan(3500);
    for (let t = 0; t < 60; t += 1.7) expect(Math.abs(glanceAt(t).x)).toBeLessThanOrEqual(0.07);
  });
});
