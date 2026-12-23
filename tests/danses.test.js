// Les danses : vingt temps sur place, des pieds qui tiennent leurs appuis, une musique composée pour chacune et une vidéo qui tourne en boucle.
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ATTITUDES } from '../src/body/attitudes.js';
import { sampleClip } from '../src/body/clips.js';
import { COUNTS, DANSES } from '../src/body/danses.js';
import { createMannequin } from '../src/body/mannequin.js';
import { createDirector, dances } from '../src/body/motion.js';
import { BONE_INDEX as B } from '../src/body/skeleton.js';
import { paceOf, TENDANCES } from '../src/body/tendances.js';
import { planAt, sceneFor, VIDEO } from '../src/export/video.js';
import { createRig } from '../src/scene/camera.js';
import { podiumHeight, PODIUM_TOP } from '../src/scene/stage.js';
import { BARS, BEATS, notesOf, RYTHMES } from '../src/ui/rythmes.js';
import { clips, createScene, geo, jolt } from './gestes.js';

const DT = 1 / 60, list = Object.entries(DANSES), clipOf = (id) => clips[`AN_${id}`], beatOf = (id) => paceOf(DANSES[id]).beat;
const TIP = { handL: [0.12, -0.13, 0], handR: [-0.12, -0.13, 0], footL: [0, -0.06, 0.16], footR: [0, -0.06, 0.16], head: [0, 0.22, 0] };
/** Suit une danse sur le vrai mannequin, posé sur le bouton. `each` reçoit le temps en secondes et la place d'un point d'un os. */
function follow(id, each, step = DT) {
  const mannequin = createMannequin(geo), clip = clipOf(id), { root, bones } = mannequin;
  for (let t = 0; t < clip.duration - 1e-6; t += step) {
    const pose = sampleClip(clip, t); root.position.set(0, PODIUM_TOP, 0); mannequin.apply({ pose, yaw: pose.yaw, walk: 0 }); root.updateMatrixWorld(true);
    each(t, (name, at = [0, 0, 0]) => bones[B[name]].localToWorld(new Vector3(...at)), mannequin);
  }
}

describe('danses', () => {
  it('durent vingt temps, au tempo des vidéos courtes', () => {
    for (const [id, { beats, tempo }] of list) {
      expect([id, beats.every((b) => b.move > 0 && b.hold >= 0)]).toEqual([id, true]); expect([id, beats.reduce((s, b) => s + b.hold + b.move, 0)]).toEqual([id, expect.closeTo(COUNTS, 6)]);
      expect([id, 60 / beatOf(id) >= 112 && 60 / beatOf(id) <= 120, tempo > 1]).toEqual([id, true, true]);
      expect(clipOf(id).duration).toBeCloseTo(COUNTS * beatOf(id), 5);
    }
  });
  it('posent chaque figure sur un temps', () => {
    const director = createDirector(clips);
    for (const [id, { beats, still }] of list) {
      director.phrase(id).marks.forEach((m) => expect([id, m / beatOf(id)]).toEqual([id, expect.closeTo(Math.round(m / beatOf(id)), 6)]));
      beats.forEach(({ pose }) => expect([id, pose in ATTITUDES]).toEqual([id, true])); expect(still in ATTITUDES).toBe(true);
    }
  });
  it('sont toutes différentes, et aucune ne porte un nom de réseau', () => {
    expect(new Set(list.map(([, d]) => d.beats.map((b) => b.pose).join())).size).toBe(list.length);
    list.forEach(([, { label, note }]) => expect(`${label} ${note}`).not.toMatch(/tik|tok|trend/i));
  });
  it('se referment sans saut', () => {
    for (const [id] of list) { const clip = clipOf(id), a = sampleClip(clip, 0), b = sampleClip(clip, clip.duration - 1 / 60); expect([id, jolt(a, b) < 0.02, a.shift.distanceTo(b.shift) < 0.004]).toEqual([id, true, true]); }
  });
  it('gardent les pieds dans le creux du bouton, loin du fil qui le coud', () => {
    for (const [id] of list) follow(id, (t, at) => ['footL', 'footR'].forEach((name) => [[0, 0, 0.2], [0, 0, -0.07], [0.045, 0, 0.1], [-0.045, 0, 0.1]].forEach((p) => { const { x, z } = at(name, p); expect([id, t, name, podiumHeight(x, z)]).toEqual([id, t, name, PODIUM_TOP]); })), 1 / 15);
  });
  it('ne glissent pas : un pied à plat reste où il s’est posé', () => {
    for (const [id] of list) {
      const last = {};
      follow(id, (t, at) => ['L', 'R'].forEach((s) => {
        const toe = at(`toe${s}`), heel = at(`foot${s}`), flat = toe.y - PODIUM_TOP < 0.034 && heel.y - PODIUM_TOP < 0.094;
        if (flat && last[s]) expect([id, t, s, Math.hypot(toe.x - last[s].x, toe.z - last[s].z) < 0.003]).toEqual([id, t, s, true]);
        last[s] = flat ? toe : null;
      }));
    }
  });
  it('ne lèvent pas le pied qui porte : le bassin est déjà du côté de l’autre', () => {
    for (const [id, { beats }] of list) {
      const { marks } = createDirector(clips).phrase(id), turning = (t) => beats.some((b, i) => b.spin && t > marks[i] - b.move * beatOf(id) && t < marks[i]); let up = null;
      follow(id, (t, at) => {
        const toe = { L: at('toeL'), R: at('toeR') }, high = ['L', 'R'].filter((s) => toe[s].y - PODIUM_TOP > 0.045), now = high.length === 1 ? high[0] : null, leaves = now && now !== up; up = now;
        if (!leaves || turning(t)) return;
        // 0 : au-dessus du pied posé ; 1 : au-dessus de celui qui part.
        const off = toe[now], on = toe[now === 'L' ? 'R' : 'L'], hips = at('hips');
        expect([id, t, now, (hips.x - on.x) / (off.x - on.x) < 0.5]).toEqual([id, t, now, true]);
      });
    }
  });
  it('rebondissent sur chaque temps, et se figent sur l’arrêt', () => {
    for (const [id, { beats }] of list) {
      const height = []; follow(id, (t, at) => height.push(at('head').y));
      const spread = (from, to) => { const part = height.slice(Math.round(from * beatOf(id) / DT), Math.round(to * beatOf(id) / DT)); return Math.max(...part) - Math.min(...part); };
      const freeze = createDirector(clips).phrase(id).marks[beats.findIndex((b) => b.still)] / beatOf(id);
      expect([id, spread(0, 1) > 0.015, spread(freeze + 0.6, freeze + 1.7) < 0.004]).toEqual([id, true, true]);
    }
  });
  it('ne font pas passer un avant-bras à travers l’autre', () => {
    const near = (a, b, p) => { const d = b.clone().sub(a), k = Math.min(1, Math.max(0, p.clone().sub(a).dot(d) / d.lengthSq())); return a.clone().addScaledVector(d, k).distanceTo(p); };
    for (const [id] of list) follow(id, (t, at) => {
      const [a, b, c, d] = ['foreL', 'handL', 'foreR', 'handR'].map((name) => at(name)); let gap = 1;
      for (let k = 0; k <= 10; k++) gap = Math.min(gap, near(a, b, c.clone().lerp(d, k / 10)), near(c, d, a.clone().lerp(b, k / 10)));
      expect([id, t, gap > 0.055]).toEqual([id, t, true]);
    }, 1 / 30);
  });
});

describe('une danse en scène', () => {
  it('rentre la tige du socle, puis la rend à la pose suivante', () => {
    const { show, log, run, director } = createScene(); show.perform('fil', true); expect(dances(director.state.mode)).toBe(true);
    run(1); expect(log.rod.at(-1)).toBeLessThan(0.01); expect(log.shots.at(-1)).toBe('danse');
    show.perform('poser', true); run(1); expect(log.rod.at(-1)).toBeGreaterThan(0.99);
    show.direct('fil'); expect(log.rod.at(-1)).toBe(0); show.direct('poser'); expect(log.rod.at(-1)).toBe(1);
  });
  it('joue sa musique dès le premier temps, un temps à la fois, sans battre le pas', () => {
    for (const [id, { rhythm }] of list) {
      const { show, log, run } = createScene(), beat = beatOf(id); show.perform(id, true); run(beat * 21.5);
      const heard = log.sounds.filter((s) => s.name === 'rythme'); expect(log.sounds).not.toContain('pas');
      expect(heard.map((s) => s.n)).toEqual(Array.from({ length: 22 }, (_, i) => i)); expect(new Set(heard.map((s) => s.id))).toEqual(new Set([rhythm]));
      heard.forEach(({ late, beat: lasts }) => { expect(lasts).toBeCloseTo(beat, 6); expect(late).toBeGreaterThanOrEqual(0); expect(late).toBeLessThanOrEqual(DT + 1e-6); });
    }
  });
  it('change de danse en cours de route : la nouvelle musique part de son premier temps', () => {
    const { show, log, run } = createScene(); show.perform('fil', true); run(3.3); log.sounds.length = 0; show.perform('ciseaux', true); run(1.9);
    expect(log.sounds.filter((s) => s.name === 'rythme').map((s) => [s.id, s.n])).toEqual([['ciseaux', 0], ['ciseaux', 1], ['ciseaux', 2], ['ciseaux', 3]]);
    log.sounds.length = 0; show.perform('haut', true); run(4); expect(log.sounds.some((s) => s.name === 'rythme')).toBe(false); expect(log.sounds).toContain('pas');
  });
  it('danse sans éclair ni changement de cadre pour qui préfère moins de mouvement', () => {
    const { show, log, run } = createScene({ calm: true }); show.perform('mesure', true); run(beatOf('mesure') * 20);
    expect(log.sounds).not.toContain('declic'); expect(new Set(log.shots).size).toBe(1); expect(log.sounds.filter((s) => s.name === 'rythme').length).toBeGreaterThan(18);
  });
  it('se filme en entier, en boucle, sans couper les mains ni les pieds', () => {
    for (const [id] of list) {
      const { mode, z, plan, seconds, loop } = sceneFor({ animation: id }), rig = createRig(); let clock = 0;
      expect({ mode, z, loop }).toEqual({ mode: id, z: 0, loop: true }); expect(seconds).toBeCloseTo(clipOf(id).duration, 5); expect(Number.isInteger(+(seconds * VIDEO.fps).toFixed(6))).toBe(true);
      const first = planAt(0, plan), last = planAt(seconds, plan); ['y', 'h', 'w', 'az', 'el', 'f'].forEach((k) => expect([id, k, last[k]]).toEqual([id, k, expect.closeTo(first[k], 6)]));
      rig.film({ ...VIDEO, shot: () => { const p = planAt(clock, plan); return { ...p, at: [0, p.y, 0] }; } });
      follow(id, (t, at) => { clock = t; rig.update(DT, new Vector3()); const { camera } = rig; camera.updateMatrixWorld(); const out = Math.max(...Object.entries(TIP).map(([name, p]) => { const v = at(name, p).project(camera); return Math.max(Math.abs(v.x), Math.abs(v.y)); })); expect([id, t, out < 0.98]).toEqual([id, t, true]); }, 1 / 15);
    }
  });
});

describe('rythmes', () => {
  it('accompagnent chacun leur danse', () => {
    expect(list.map(([, d]) => d.rhythm).sort()).toEqual(Object.keys(RYTHMES).sort()); expect(BARS * BEATS).toBe(COUNTS);
    Object.values(TENDANCES).forEach(({ rhythm }) => expect(rhythm === undefined || rhythm in RYTHMES).toBe(true));
  });
  it('sont écrits sur des mesures de seize doubles croches', () => {
    for (const [id, { drums, tunes, chords, scale }] of Object.entries(RYTHMES)) {
      Object.entries({ ...drums, ...tunes }).forEach(([voice, bars]) => expect([id, voice, bars.map((b) => b.length)]).toEqual([id, voice, Array(BARS).fill(16)]));
      expect(chords.length).toBe(BARS); expect(scale.length).toBe(7);
    }
  });
  it('donnent des notes audibles, rangées dans leur temps, et recommencent au vingt et unième', () => {
    for (const id of Object.keys(RYTHMES)) {
      const all = Array.from({ length: COUNTS }, (_, n) => notesOf(id, n)); expect(notesOf(id, COUNTS + 3)).toEqual(all[3]);
      all.flat().forEach(({ voice, at, force, notes }) => { expect(at >= 0 && at < 1 && force > 0 && force <= 1).toBe(true); notes.forEach((hz) => expect([id, voice, hz > 50 && hz < 900]).toEqual([id, voice, true])); });
      expect(all[0].some((n) => n.voice === 'kick' && n.at === 0)).toBe(true);
    }
  });
  it('retiennent leur souffle pendant l’arrêt', () => {
    for (const id of Object.keys(RYTHMES)) { const played = (bar) => [0, 1, 2, 3].reduce((s, i) => s + notesOf(id, bar * BEATS + i).length, 0); expect([id, played(4) < played(0) * 0.7]).toEqual([id, true]); }
  });
});
