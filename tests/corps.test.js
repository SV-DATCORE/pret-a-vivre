// Le mannequin de vitrine : proportions, tête sans visage, corps continu, poids, poses et mouvements.
import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { parseClips, sampleClip } from '../src/body/clips.js';
import { arm, armParam, FIGURE, torso } from '../src/body/figure.js';
import { createDirector, cycles, RUNWAY } from '../src/body/motion.js';
import { blendPoses, dress, fittingPose, POSES, stancePose } from '../src/body/poses.js';
import { createMannequin } from '../src/body/mannequin.js';
import { humanize, level, onPattern } from '../src/body/proportions.js';
import { BONE_INDEX, BONES, bonePos, restPos } from '../src/body/skeleton.js';
import { pairOf, SHOES } from '../src/body/souliers.js';
import { armReach, createBodySurface, finishOf } from '../src/body/surface.js';
import { bodyWeights, garmentWeights, packWeights } from '../src/body/weights.js';
import { MANNEQUINS } from '../src/config.js';
import { coverOf } from '../src/garment/cover.js';
import { isMoulded, isWhole, MODELS } from '../src/garment/models.js';
import { all, bytes, gap, geo } from './outils.js';

const clips = parseClips(bytes('src/assets/mouvements.bin')), TOPS = Object.keys(MODELS).filter((type) => !isWhole(type));

describe('proportions', () => {
  it('conserve la silhouette de référence et dégage le col', () => {
    const { position } = geo.body.figure;
    let vertex = 0, chin = Infinity;
    for (let i = 0; i < position.length; i += 3) {
      vertex = Math.max(vertex, position[i+1]);
      if (position[i+2] > .055 && position[i+1] > 1.54) chin = Math.min(chin, position[i+1]);
    }
    expect(vertex).toBeCloseTo(1.81, 2);
    expect(vertex / (vertex - chin)).toBeGreaterThan(7.8); expect(vertex / (vertex - chin)).toBeLessThan(8.1);
    expect(chin - restPos('armL')[1]).toBeGreaterThan(.11);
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
    const avatar = createMannequin(geo), p = new Vector3();
    for (const kind of Object.keys(SHOES)) for (const pose of [fittingPose(), stancePose('R'), ...Object.values(POSES)]) {
      avatar.apply({ pose, walk: 0, yaw: 0 });
      const soles = avatar.meshes[`${kind}-sole`], { position } = soles.geometry.attributes, low = [Infinity, Infinity, Infinity, Infinity];
      for (let i = 0; i < position.count; i++) {
        const part = (position.getX(i) > 0 ? 2 : 0) + (position.getZ(i) > .02 ? 1 : 0);
        low[part] = Math.min(low[part], soles.getVertexPosition(i,p).y);
      }
      expect([kind, Math.max(...low.map(Math.abs)) < .005]).toEqual([kind, true]);
    }
  });

  it('donne une carrure humaine', () => {
    const height = 1.8, upper = gap(restPos('armL'), restPos('foreL')), fore = gap(restPos('foreL'), restPos('handL'));
    expect(restPos('armL')[1] / height).toBeCloseTo(0.81, 1);
    expect(restPos('thighL')[1] / height).toBeCloseTo(0.53, 1);
    expect(upper / height).toBeGreaterThan(0.155); expect(upper / height).toBeLessThan(0.19);
    expect(fore).toBeLessThan(upper);
  });
  it('reste symétrique et laisse les pieds au sol', () => {
    const p = [0.21, 1.2, 0.03], a = humanize(p), b = humanize([-p[0], p[1], p[2]]);
    expect(b).toEqual([-a[0], a[1], a[2]]);
    expect(level(0)).toBe(0);
    expect(humanize([0.1, 0.05, 0])[1]).toBeCloseTo(0.05);
  });
  it('relie chaque os à un parent déjà posé', () => {
    BONES.forEach((b, i) => b.parent && expect(BONE_INDEX[b.parent]).toBeLessThan(i));
    expect(bonePos('armR')[0]).toBe(-bonePos('armL')[0]);
  });
});

describe('formes', () => {
  it('place la matière au bon endroit', () => {
    for (const [f, p] of [[torso, [0, 1.2, 0]], [arm, bonePos('foreL')]]) { expect(f(p)).toBeLessThan(0); expect(f([p[0], p[1] + 3, p[2]])).toBeGreaterThan(0); }
  });
});

describe('poids', () => {
  const total = (w) => Object.values(w).reduce((s, v) => s + v, 0);
  it('répartit toujours un poids entier', () => {
    const points = [[0.02, 1.0, 0.05], [0.12, 1.4, 0], [-0.3, 1.2, 0], [0.09, 0.5, 0], [-0.1, 0.08, 0.1], [0.01, 1.57, 0.04], [0.05, 0.15, 0]];
    points.forEach((p) => {
      Object.values(bodyWeights).forEach((f) => expect(total(f(p))).toBeCloseTo(1, 6));
      expect(total(garmentWeights(FIGURE)(p))).toBeCloseTo(1, 6);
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
    const pivot = clips.AN_Marche_sortie, end = sampleClip(pivot, 99);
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
  it('mélange et habille les poses', () => {
    const a = stancePose('L'), b = stancePose('R');
    expect(blendPoses(a, b, 0)).toBe(a); expect(blendPoses(a, b, 1)).toBe(b);
    unit(blendPoses(a, b, 0.5));
    const chain = (pose) => ['hips', 'spine', 'chest', 'neck', 'head'].reduce((q, name) => q.multiply(pose.q[BONE_INDEX[name]]), new Quaternion());
    expect(chain(dress(a, { level: 0 })).angleTo(chain(a))).toBeCloseTo(0);
    expect(chain(dress(a, { level: 1 })).angleTo(new Quaternion())).toBeCloseTo(0, 3);
  });
  it('propose la marche et les poses tenues à exporter', () => {
    const loops = cycles(clips);
    expect(Object.keys(loops)).toEqual(['AN_Marche', 'AN_Catalogue', 'AN_Repos', 'AN_Vitrine', 'AN_Croise']);
    Object.values(loops).forEach((l) => unit(l.at(l.duration / 3)));
  });
  it('tient chaque pose immobile et passe de l’une à l’autre sans saut', () => {
    const director = createDirector(clips), step = () => director.update(1 / 60).pose;
    let last = step();
    for (const mode of ['catalogue', 'vitrine', 'croise', 'tourner', 'poser']) {
      director.setMode(mode);
      for (let i = 0; i < 90; i++) {
        const pose = step();
        pose.q.forEach((q, k) => expect(q.angleTo(last.q[k])).toBeLessThan(0.06));
        if (i > 60) pose.q.forEach((q, k) => expect(q.angleTo(last.q[k])).toBeLessThan(1e-6));
        last = pose;
      }
    }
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
  it('quitte la piste sans saut, même en plein demi-tour', () => {
    const wrap = (r) => Math.atan2(Math.sin(r), Math.cos(r)), seen = new Set();
    // On change d'avis à treize moments du défilé, demi-tours et retour compris.
    for (let leave = 60; leave < 60 * 14; leave += 60) {
      const director = createDirector(clips);
      director.setMode('defiler');
      let z = RUNWAY.back, last;
      for (let i = 0; i < leave; i++) { last = director.update(1 / 60, { x: 0.2, z }); z += director.state.walk * Math.cos(last.yaw) * 0.018; }
      seen.add(last.step);
      director.setMode('vitrine');
      let swing = 0, jolt = 0;
      for (let i = 0; i < 150; i++) {
        if (i === 20) director.setMode('poser');
        const next = director.update(1 / 60, { x: 0.2, z });
        swing = Math.max(swing, Math.abs(wrap(next.yaw - last.yaw)));
        next.pose.q.forEach((q, k) => { jolt = Math.max(jolt, q.angleTo(last.pose.q[k])); });
        last = next;
      }
      expect([leave, swing < 0.12, jolt < 0.2]).toEqual([leave, true, true]);
      expect(Math.abs(wrap(last.yaw))).toBeLessThan(1e-6);
    }
    expect([...seen].sort()).toEqual(['aller', 'demi-tour', 'pose', 'retour', 'retour-face']);
  });
  it('revient au départ sans changer de pose', () => {
    const director = createDirector(clips);
    director.setMode('vitrine'); director.update(0.2); director.reset();
    expect(director.state.clock).toBe(0);
    const first = director.update(1 / 60).pose, held = dress(POSES.vitrine, { open: 1 });
    first.q.forEach((q, i) => expect(q.angleTo(held.q[i])).toBeLessThan(1e-6));
  });
});

describe('mannequin de vitrine', () => {
  const { figure: body, hands } = geo.body, count = body.position.length / 3, at = (i) => [...body.position.subarray(3 * i, 3 * i + 3)];
  it('n’a ni visage, ni cheveux, ni oreilles', () => {
    expect(Object.keys(geo.body)).toEqual(['figure', 'hands']);
    // Une tête lisse est convexe : vu d'un point de la surface, aucun voisin ne passe devant le plan tangent. Un nez ou une orbite ferait des millimètres.
    let bump = 0, seen = 0;
    for (let i = 0; i < body.index.length; i++) {
      const a = body.index[i], c = body.index[i % 3 === 2 ? i - 2 : i + 1];
      if (body.position[3 * a + 1] < 1.67) continue;
      seen++;
      bump = Math.max(bump, [0, 1, 2].reduce((sum, k) => sum + (body.position[3 * c + k] - body.position[3 * a + k]) * body.normal[3 * a + k], 0));
    }
    expect(seen).toBeGreaterThan(500); expect(bump).toBeLessThan(2e-4);
  });
  it('a le corps d’un adulte : taille fine, hanches, bras à la hauteur de l’entrejambe', () => {
    const slice = (y, limit = 0.24) => {
      const box = [0, 1, 2, 3].map(() => 0);
      for (let i = 0; i < count; i++) { const [x, h, z] = at(i); if (Math.abs(h - y) < 0.006 && Math.abs(x) < limit) { box[0] = Math.max(box[0], x); box[1] = Math.max(box[1], z); box[2] = Math.min(box[2], z); } }
      return { width: 2 * box[0], depth: box[1] - box[2] };
    };
    const bust = slice(1.345, 0.16), waist = slice(1.2), hips = slice(0.99), thigh = slice(0.8), knee = slice(0.53), calf = slice(0.38), ankle = slice(0.13);
    expect(waist.width / hips.width).toBeGreaterThan(0.66); expect(waist.width / hips.width).toBeLessThan(0.78);
    expect(bust.width).toBeGreaterThan(waist.width * 1.15);
    for (const [low, high] of [[waist, bust], [waist, hips], [ankle, calf], [ankle, knee], [knee, thigh]]) expect(low.depth).toBeLessThan(high.depth);
    let crotch = 2;
    for (let i = 0; i < count; i++) { const [x, y] = at(i); if (Math.abs(x) < 1e-6) crotch = Math.min(crotch, y); }
    // Bras le long du corps, le poignet arrive à l'entrejambe : ni trop long, ni trop court.
    const arm = gap(restPos('armL'), restPos('foreL')) + gap(restPos('foreL'), restPos('handL'));
    expect(Math.abs(restPos('armL')[1] - arm - crotch)).toBeLessThan(0.03);
  });
  it('est symétrique, et ses poignets tombent sur les articulations', () => {
    const key = ([x, y, z]) => [Math.abs(x), y, z].map((v) => Math.round(v * 2e4)).join(), left = new Set(), right = [];
    for (let i = 0; i < count; i++) { const p = at(i); if (p[0] > 0) left.add(key(p)); else if (p[0] < 0) right.push(key(p)); }
    expect(right.filter((k) => !left.has(k))).toEqual([]);
    const cut = Array.from({ length: count }, (_, i) => onPattern(at(i))).filter((p) => p[0] > 0.4 && Math.abs(armParam(p) - 0.539) < 0.0008);
    const middle = [0, 1, 2].map((k) => (Math.min(...cut.map((p) => p[k])) + Math.max(...cut.map((p) => p[k]))) / 2);
    expect(cut.length).toBeGreaterThan(20); expect(gap(middle, bonePos('handL'))).toBeLessThan(0.006);
  });
  it('forme un seul volume fermé, sauf aux poignets et aux chevilles', () => {
    const edges = new Map();
    for (let i = 0; i < body.index.length; i += 3) for (let k = 0; k < 3; k++) { const e = [body.index[i + k], body.index[i + (k + 1) % 3]].sort((a, b) => a - b).join(); edges.set(e, (edges.get(e) ?? 0) + 1); }
    const open = [...edges].filter(([, n]) => n === 1).flatMap(([e]) => e.split(',').map(Number));
    expect(open.length).toBeGreaterThan(0);
    expect(open.map(at).filter(([x, y]) => Math.abs(x) <= 0.45 && y >= 0.08)).toEqual([]);
    const parent = Int32Array.from({ length: count }, (_, i) => i), top = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
    for (let i = 0; i < body.index.length; i += 3) { parent[top(body.index[i])] = top(body.index[i + 1]); parent[top(body.index[i + 1])] = top(body.index[i + 2]); }
    expect(new Set(Array.from({ length: count }, (_, i) => top(i))).size).toBe(1);
  });
  it('porte des chaussures qui entourent le pied', () => {
    // Autour de la cheville, dans chaque direction, la tige passe plus loin que la peau ; ou le pied, sous une chaussure décolletée.
    const [cx, cz] = [restPos('footL')[0], restPos('footL')[2]], turn = ([x, , z]) => Math.floor((Math.atan2(z - cz, x - cx) / Math.PI + 1) * 12) % 24, far = ([x, , z]) => Math.hypot(x - cx, z - cz);
    const widest = (list) => list.reduce((out, p) => { const k = turn(p); return out.map((v, i) => (i === k ? Math.max(v, far(p)) : v)); }, Array(24).fill(0));
    const between = ([x, y]) => x > 0 && y > 0.07 && y < 0.085;
    const skin = widest(all(body.position).filter(between));
    for (const kind of Object.keys(SHOES)) {
      const { foot, upper } = geo.shoes[kind], shoe = widest(all(pairOf(foot ?? upper).position).filter(between)), loose = foot ? 0.002 : 0; // les mailles du pied sont plus larges que celles de la peau
      expect([kind, skin.filter((v, i) => v >= shoe[i] + loose)]).toEqual([kind, []]);
    }
  });
  it('garde son ventre tant que le haut n’est pas tissé', () => {
    // La règle vit dans le shader : on la relit telle quelle, en JavaScript.
    const hiddenBy = (design) => {
      const { body: skinMaterial, uniforms } = createBodySurface(coverOf(design)), shader = { uniforms: {}, vertexShader: '', fragmentShader: '#include <common>\n#include <color_fragment>' };
      skinMaterial.onBeforeCompile(shader);
      const rule = shader.fragmentShader.match(/float reach = [\s\S]*?(?=#include <color_fragment>)/)[0].replace(/\b(float|bool) /g, 'let ').replace(/\bdiscard\b/g, 'return true');
      const run = new Function('vRest', 'uReveal', 'uBare', 'uWaist', 'uTop', 'uSleeve', 'uTuck', 'uCrop', 'hemAt', 'reachOf', 'abs', 'min', `${rule} return false;`), { hem, legs, waist, top, sleeve } = coverOf(design);
      expect(uniforms.uWaist.value).toBe(waist);
      return ([x, y, z], woven) => run({ x, y, z }, woven, legs, waist, top, sleeve, { x: hem[0], y: hem[1] }, Number(coverOf(design).crop), (p) => hem[0] + hem[1] * Math.min(1, p.x * p.x * 25), (p) => armReach([p.x, p.y, p.z]), Math.abs, Math.min);
    };
    const belly = [[0, 1.06, 0.09], [0.05, 1.12, 0.09], [0.11, 1.15, 0], [0, 1.2, 0.09], [0.09, 1.25, 0.06], [0, 1.1, -0.07]];
    for (const type of TOPS) for (const port of ['libre', 'rentre']) {
      const hidden = hiddenBy({ type, port });
      for (const woven of [0, 0.9, 1.05]) expect([type, port, woven, belly.filter((p) => hidden(p, woven))]).toEqual([type, port, woven, []]);
      // Le bas, lui, cache sa part à tout moment.
      expect(hidden([0.09, 0.9, 0.05], 0)).toBe(true);
      expect(hidden([0.11, 1.15, 0], 2)).toBe(true);
      // Une fois tissé, un haut rentré ou moulé remplace le ventre ; sorti, il flotte devant.
      expect([type, port, hidden([0, 1.1, 0.09], 2)]).toEqual([type, port, port === 'rentre' || isMoulded(type)]);
    }
  });
  it('lie en douceur le bassin aux cuisses et la taille au buste', () => {
    const weight = (i, bone) => [0, 1, 2, 3].reduce((s, k) => s + (body.skinIndex[4 * i + k] === BONE_INDEX[bone] ? body.skinWeight[4 * i + k] / 255 : 0), 0);
    const bones = ['hips', 'spine', 'chest', 'thighL', 'thighR', 'shinL', 'shinR', 'armL', 'armR'];
    let worst = 0;
    for (let i = 0; i < body.index.length; i += 3) {
      const [a, b] = [body.index[i], body.index[i + 1]];
      if (body.position[3 * a + 1] > 0.2) for (const bone of bones) worst = Math.max(worst, Math.abs(weight(a, bone) - weight(b, bone)));
    }
    expect(worst).toBeGreaterThan(0); expect(worst).toBeLessThan(0.45);
  });
  it('sépare les bras du buste et place la peau comme le tissu', () => {
    expect(armReach([0.1, 1.3, 0])).toBe(-1); expect(armReach([0.17, 0.95, 0])).toBe(-1);
    expect(armReach(restPos('foreR'))).toBeGreaterThan(0.25);
    for (let i = 0; i < hands.position.length; i += 300) expect(armReach([...hands.position.subarray(i, i + 3)])).toBeGreaterThan(0.45);
    // Du corps réel au patron et retour : la peau et le tissu lisent leurs poids au même endroit.
    for (let i = 0; i < count; i += 40) expect(gap(humanize(onPattern(at(i))), at(i))).toBeLessThan(1e-6);
  });
  it('change de finition, montre son socle et le range', () => {
    const avatar = createMannequin(geo), { body: skin } = avatar.materials;
    MANNEQUINS.forEach(({ id }) => { avatar.setFinish(id); expect(skin.color.getHexString()).toBe(finishOf(id).hex.slice(1)); expect(skin.metalness).toBe(finishOf(id).metal ?? 0); });
    expect(finishOf('inconnue')).toBe(MANNEQUINS[0]);
    for (const pose of Object.values(POSES)) {
      avatar.apply({ pose, walk: 0, yaw: 0.4 });
      const [plate, rod] = avatar.stand.root.children, feet = ['footL', 'footR'].map((n) => avatar.root.worldToLocal(new Vector3().setFromMatrixPosition(avatar.bones[BONE_INDEX[n]].matrixWorld)));
      feet.forEach((p) => expect(Math.hypot(p.x - plate.position.x, p.z - plate.position.z)).toBeLessThan(0.2));
      expect(Math.hypot(rod.position.x - plate.position.x, rod.position.z - plate.position.z)).toBeLessThan(0.2);
    }
    avatar.stand.show(0); expect(avatar.stand.root.visible).toBe(false);
    avatar.stand.show(1); expect(avatar.stand.root.scale.x).toBe(1);
    avatar.undress(); expect(avatar.meshes.trousers.visible).toBe(false);
  });
});
