// Les gestes animés dans Blender, tels que l'application les lit : au bon temps, les pieds au sol, et raccordés les uns aux autres.
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ATTITUDES } from '../src/body/attitudes.js';
import { parseClips, sampleClip } from '../src/body/clips.js';
import { createDirector } from '../src/body/motion.js';
import { createMannequin } from '../src/body/mannequin.js';
import { humanize } from '../src/body/proportions.js';
import { BONE_INDEX as B, BONES, restPos } from '../src/body/skeleton.js';
import { MAISON, paceOf, TENDANCES } from '../src/body/tendances.js';
import { clips, geo, joints, jolt } from './gestes.js';

const all = { Marche: MAISON, ...TENDANCES }, named = Object.entries(all), marches = named.filter(([, t]) => t.kind === 'defile'), director = createDirector(clips);
const phraseOf = (id) => director.phrase(id === 'Marche' ? 'defiler' : id), DEG = Math.PI / 180;
const cycle = (id, n = 48) => { const clip = clips[`AN_${id}`]; return Array.from({ length: n }, (_, i) => sampleClip(clip, (i / n) * clip.duration)); };
const span = (list, pick) => { const v = list.map(pick); return Math.max(...v) - Math.min(...v); }, mean = (list, pick) => list.reduce((s, p) => s + pick(p), 0) / list.length;

describe('fichier des mouvements', () => {
  it('contient chaque geste du catalogue, sur les os du mannequin', () => {
    const wanted = named.flatMap(([id, { kind, nonstop }]) => (kind !== 'defile' ? [''] : nonstop ? ['', '_volte'] : ['', '_volte', '_pose', '_sortie']).map((end) => `AN_${id}${end}`));
    expect(Object.keys(clips).sort()).toEqual(wanted.sort());
    Object.values(clips).forEach((c) => { expect(c.bones).toBe(BONES.length); expect(c.q).toHaveLength(c.frames * c.bones * 4); expect(c.x).toHaveLength(c.frames); expect(c.z).toHaveLength(c.frames); expect(c.yaw).toHaveLength(c.frames); });
  });
  it('referme ses boucles sans saut, jusqu’aux mains', () => {
    for (const [id, { kind }] of Object.entries(TENDANCES)) if (kind === 'pose') { const clip = clips[`AN_${id}`]; expect([id, jolt(sampleClip(clip, 0), sampleClip(clip, clip.duration - 1 / 60)) < 0.008]).toEqual([id, true]); }
  });
  it('tombe sur les temps du catalogue', () => {
    for (const [id, trend] of named) {
      const { beat } = paceOf(trend), long = (end) => clips[`AN_${id}${end}`].duration;
      if (trend.kind !== 'defile') { expect([id, long('')]).toEqual([id, expect.closeTo(phraseOf(id).duration, 3)]); continue; }
      expect([id, long('')]).toEqual([id, expect.closeTo(2 * beat, 3)]); expect([id, long('_volte')]).toEqual([id, expect.closeTo(2 * beat, 3)]);
      if (!trend.nonstop) expect([id, long('_pose')]).toEqual([id, expect.closeTo(phraseOf(id).duration, 3)]);
    }
  });
  it('refuse un fichier abîmé', () => { expect(() => parseClips(new ArrayBuffer(16))).toThrow(); });
});

describe('gestes', () => {
  it('ne sautent jamais, et les marches bouclent', () => {
    for (const [name, clip] of Object.entries(clips)) {
      let last = sampleClip(clip, 0);
      for (let t = 1 / 60; t <= clip.duration + (clip.loop ? 0.02 : 0); t += 1 / 60) { const now = sampleClip(clip, t); expect([name, t, jolt(now, last) < 0.2, Math.hypot(now.shift.x - last.shift.x, now.shift.z - last.shift.z) < 0.03]).toEqual([name, t, true, true]); last = now; }
    }
  });
  it('se raccordent les uns aux autres', () => {
    const near = (id, what, a, b) => expect([id, what, jolt(a, b) < 4 * DEG, a.shift.distanceTo(b.shift) < 0.01]).toEqual([id, what, true, true]);
    for (const [id, { nonstop }] of marches) {
      const gait = clips[`AN_${id}`], half = sampleClip(gait, gait.duration / 2), clip = (end) => clips[`AN_${id}_${end}`], end = (c) => sampleClip(c, c.duration);
      near(id, 'vers la volte', half, sampleClip(clip('volte'), 0)); near(id, 'après la volte', end(clip('volte')), half);
      if (nonstop) continue;
      near(id, 'vers la pose', half, sampleClip(clip('pose'), 0)); near(id, 'vers la sortie', end(clip('pose')), sampleClip(clip('sortie'), 0)); near(id, 'après la sortie', end(clip('sortie')), sampleClip(gait, 0));
    }
  });
  it('font demi-tour à la volte et à la sortie, et finissent leur phrase de face', () => {
    const turned = (clip) => clip.yaw.at(-1) - clip.yaw[0];
    for (const [id, { nonstop, beats }] of marches) {
      expect([id, turned(clips[`AN_${id}_volte`])]).toEqual([id, expect.closeTo(Math.PI, 2)]);
      if (nonstop) continue;
      expect([id, turned(clips[`AN_${id}_sortie`])]).toEqual([id, expect.closeTo(Math.PI, 2)]);
      expect([id, turned(clips[`AN_${id}_pose`])]).toEqual([id, expect.closeTo(beats.reduce((s, b) => s + (b.spin ?? 0), 0) * Math.PI, 2)]);
    }
  });
  it('arrivent dans les poses du catalogue', () => {
    const ARMS = ['armL', 'foreL', 'armR', 'foreR'];
    for (const [id, { kind, beats }] of named) {
      if (beats.every((b) => !b.pose)) continue;
      const clip = clips[kind === 'defile' ? `AN_${id}_pose` : `AN_${id}`], { marks } = phraseOf(id);
      beats.forEach(({ pose, mirror, hold }, i) => {
        if (mirror || hold === 0) return;
        const now = sampleClip(clip, marks[i] + 0.1), aim = ATTITUDES[pose];
        ARMS.forEach((bone) => expect([id, pose, bone, now.q[B[bone]].angleTo(aim.q[B[bone]]) < 14 * DEG]).toEqual([id, pose, bone, true]));
      });
    }
  });
});

describe('pieds au sol', () => {
  const SOLE = { foot: [0.097, 0, -0.085], toe: [0.101, 0.002, 0.115] }, FAST = 60;
  const mannequin = createMannequin(geo), soles = ['L', 'R'].flatMap((side) => Object.entries(SOLE).map(([bone, p]) => { const at = humanize([side === 'L' ? p[0] : -p[0], p[1], p[2]]), rest = restPos(bone + side); return { bone: mannequin.bones[B[bone + side]], local: new Vector3(...at.map((v, k) => v - rest[k])) }; }));
  // Vitesse du point qui porte, en mètres par seconde : nulle quand le pied tient. Médiane et pire dixième du geste.
  const slip = (clip) => {
    let last = null; const speeds = [];
    for (let i = 0; i <= clip.duration * FAST; i++) {
      const pose = sampleClip(clip, i / FAST); mannequin.apply({ pose, yaw: pose.yaw, walk: 1 });
      const now = soles.map(({ bone, local }) => bone.localToWorld(local.clone()));
      if (last) { const k = now.reduce((best, p, j) => (Math.max(p.y, last[j].y) < Math.max(now[best].y, last[best].y) ? j : best), 0); speeds.push(Math.hypot(now[k].x - last[k].x, now[k].z - last[k].z) * FAST); }
      last = now;
    }
    const sorted = speeds.sort((a, b) => a - b); return { usual: sorted[Math.floor(sorted.length / 2)], worst: sorted[Math.floor(sorted.length * 0.9)] };
  };
  it('ne glissent pas, en marche, en demi-tour ni en pose', () => {
    for (const [id, { nonstop }] of marches) for (const end of nonstop ? ['', '_volte'] : ['', '_volte', '_pose', '_sortie']) {
      const { usual, worst } = slip(clips[`AN_${id}${end}`]); expect([id, end, usual < 0.03, worst < 0.16]).toEqual([id, end, true, true]);
    }
  });
  // Distance entre les axes des deux chaussures, vues de dessus : du talon au bout de la semelle.
  const between = (pose) => {
    mannequin.apply({ pose, yaw: pose.yaw ?? 0, walk: 1 });
    const [a, b, c, d] = soles.map(({ bone, local }) => bone.localToWorld(local.clone())), line = (heel, toe) => Array.from({ length: 9 }, (_, i) => [heel.x + (toe.x - heel.x) * i / 7, heel.z + (toe.z - heel.z) * i / 7]), one = line(a, b), two = line(c, d);
    return Math.min(...one.flatMap(([x, z]) => two.map(([u, v]) => Math.hypot(x - u, z - v))));
  };
  it('ne se traversent jamais, même dans un tour sur place', () => {
    // La pose « croisé » de la maison, tenue dans les quarts de tour, croise les pieds de plus près.
    for (const [name, clip] of Object.entries(clips)) for (let t = 0; t <= clip.duration; t += 1 / 20) expect([name, t, between(sampleClip(clip, t)) > (name === 'AN_quarts' ? 0.045 : 0.055)]).toEqual([name, t, true]);
  });
  it('font des pas de la longueur demandée', () => {
    for (const [id, trend] of marches) {
      mannequin.root.position.set(0, 0, 0); const clip = clips[`AN_${id}`];
      for (let i = 0; i <= 4 * clip.duration * FAST; i++) mannequin.apply({ pose: sampleClip(clip, i / FAST), yaw: 0, walk: 1 });
      expect([id, Math.abs(mannequin.root.position.z / 8 / trend.style.step - 1) < 0.08]).toEqual([id, true]);
    }
  });
});

describe('caractère des marches', () => {
  const tilt = (bone) => (pose) => new Vector3(1, 0, 0).applyQuaternion(joints(pose).turn[bone]).y, wide = (pose) => { const { at } = joints(pose); return Math.abs(at.handL.x - at.handR.x); };
  const house = cycle('Marche'), stride = (pose) => { const { at } = joints(pose); return Math.abs(at.footL.z - at.footR.z); };
  it('balance davantage le bassin au pas déhanché', () => { expect(span(cycle('dehanche'), tilt('hips'))).toBeGreaterThan(span(house, tilt('hips')) * 1.3); });
  it('lève bien le genou au pas haut', () => {
    const knee = (id) => Math.max(...cycle(id).map((p) => { const { at } = joints(p); return Math.max(at.shinL.y, at.shinR.y); })); expect(knee('haut')).toBeGreaterThan(knee('Marche') + 0.06);
  });
  it('pose un pied devant l’autre, et l’écarte au passage', () => {
    const list = cycle('dehanche'), feet = (pose) => { const { at } = joints(pose); return at.footL.x - at.footR.x; }, open = Math.max(...list.map(stride));
    list.filter((p) => stride(p) > open * 0.9).forEach((p) => expect(Math.abs(feet(p))).toBeLessThan(0.07)); list.filter((p) => stride(p) < 0.1).forEach((p) => expect(feet(p)).toBeGreaterThan(0.07));
  });
  it('garde la main sur la hanche au pas du soir', () => { expect(span(cycle('soir'), (p) => joints(p).at.handL.z - joints(p).at.hips.z)).toBeLessThan(0.12); });
  it('fait des petits pas lents, coudes ouverts et mains tenues, à la marche habitée', () => {
    const own = cycle('habitee'); expect(paceOf(TENDANCES.habitee).speed).toBeLessThan(paceOf(MAISON).speed * 0.5);
    expect(mean(own, wide)).toBeGreaterThan(mean(house, wide) + 0.12); expect(Math.max(...own.map(stride))).toBeLessThan(Math.max(...house.map(stride)) * 0.75);
    // Les mains ne partent pas l'une sans l'autre, et les genoux ne se croisent pas : la démarche reste celle de la maison.
    own.forEach((p) => { const { at } = joints(p); expect(Math.abs(Math.abs(at.handL.x) - Math.abs(at.handR.x))).toBeLessThan(0.12); expect(at.footL.x - at.footR.x).toBeGreaterThan(0.02); });
  });
  it('se fige vraiment quand la pose est figée', () => {
    const drift = (id, i) => { const { marks } = phraseOf(id), clip = clips[TENDANCES[id].kind === 'defile' ? `AN_${id}_pose` : `AN_${id}`]; return jolt(sampleClip(clip, marks[i] + 0.6), sampleClip(clip, marks[i] + 0.6 + TENDANCES[id].beats[i].hold * paceOf(TENDANCES[id]).beat * 0.5)); };
    expect(drift('habitee', 0)).toBeLessThan(0.0005); expect(drift('calme', 1)).toBeGreaterThan(0.0015);
  });
});
