// Les tendances : une main posée où l'on veut, des poses qui tombent sur le temps, et un mannequin qui passe de l'une à l'autre sans saut.
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ankle, ATTITUDES } from '../src/body/attitudes.js';
import { cueOf, createDirector, RUNWAY, walks } from '../src/body/motion.js';
import { createMannequin } from '../src/body/mannequin.js';
import { createPhrase } from '../src/body/phrase.js';
import { POSES } from '../src/body/poses.js';
import { humanize } from '../src/body/proportions.js';
import { reach } from '../src/body/reach.js';
import { BONE_INDEX, restPos } from '../src/body/skeleton.js';
import { paceOf } from '../src/body/tendances.js';
import { clips, fakeClips, gap, geo, joints, jolt, spot, wrap } from './gestes.js';

describe('main posée', () => {
  const targets = { L: [[0.17, 1.05, 0.1], [0.05, 1.4, 0.16], [0.02, 1.62, -0.14], [0.25, 1.0, -0.12]], R: [[-0.17, 1.05, 0.1], [0.1, 1.3, 0.2]] };
  it('arrive au point demandé, des deux côtés, sans allonger le bras', () => {
    for (const [side, list] of Object.entries(targets)) for (const to of list) {
      const { at } = joints(reach(side, { to, elbow: [side === 'L' ? 1 : -1, -0.4, -0.3] }));
      expect(gap(spot(at[`hand${side}`]), to)).toBeLessThan(0.004);
      expect(gap(spot(at[`fore${side}`]), spot(at[`arm${side}`]))).toBeCloseTo(gap(restPos(`fore${side}`), restPos(`arm${side}`)), 4);
    }
  });
  it('envoie le coude du côté demandé', () => {
    const elbow = (dir) => spot(joints(reach('L', { to: [0.17, 1.05, 0.08], elbow: dir })).at.foreL);
    expect(elbow([1, 0, 0])[0]).toBeGreaterThan(0.3); expect(elbow([0, 0, -1])[2]).toBeLessThan(-0.12);
  });
  it('tend le bras vers un point trop loin, sans erreur', () => {
    const { at } = joints(reach('L', { to: [2, 1.4, 0], elbow: [0, -1, 0] }));
    expect(at.handL.x).toBeGreaterThan(0.6); expect(at.handL.x).toBeLessThan(0.8); expect(spot(at.handL).every(Number.isFinite)).toBe(true);
  });
});

describe('attitudes', () => {
  const avatar = createMannequin(geo), spots = { talon: [[0.097, 0, -0.085], 'foot'], pointe: [[0.101, 0.002, 0.115], 'toe'] };
  const floor = (pose) => {
    avatar.apply({ pose, yaw: 0, walk: 0 });
    return Object.fromEntries(['L', 'R'].flatMap((side) => Object.entries(spots).map(([name, [p, bone]]) => {
      const at = humanize([side === 'L' ? p[0] : -p[0], p[1], p[2]]), rest = restPos(bone + side);
      return [name + side, spot(new Vector3(...at.map((v, k) => v - rest[k])).applyMatrix4(avatar.bones[BONE_INDEX[bone + side]].matrixWorld))];
    })));
  };
  const own = Object.entries(ATTITUDES).filter(([id]) => !POSES[id]);
  it('posent les deux pieds au sol, le gauche à plat', () => {
    expect(own.length).toBeGreaterThan(12);
    for (const [id, pose] of own) {
      const { talonL, pointeL, pointeR } = floor(pose);
      expect([id, ...[talonL, pointeL].map((p) => Math.abs(p[1]) < 0.004), pointeR[1] < 0.012]).toEqual([id, true, true, true]);
    }
  });
  it('gardent le pied d’appui à la même place, tenu par la tige', () => {
    const home = ankle(POSES.poser);
    for (const [id, pose] of own) { const at = ankle(pose); expect([id, Math.hypot(at.x - home.x, at.z - home.z) < 0.002]).toEqual([id, true]); }
  });
  it('laissent la main dans le prolongement de l’avant-bras, à peine cassée', () => {
    for (const [id, pose] of own) for (const side of ['L', 'R']) {
      const line = new Vector3(...restPos(`hand${side}`)).sub(new Vector3(...restPos(`fore${side}`))), broken = line.clone().applyQuaternion(pose.q[BONE_INDEX[`hand${side}`]]).angleTo(line);
      expect([id, side, broken < 0.8]).toEqual([id, side, true]);
    }
  });
});

describe('phrase de mouvement', () => {
  const beats = [{ pose: 'poser', hold: 1, move: 0.5 }, { pose: 'vitrine', hold: 2, move: 0.5, turn: 180 }, { pose: 'croise', hold: 1, move: 1, turn: 360 }];
  it('tient chaque pose sur son temps, puis passe à la suivante', () => {
    const phrase = createPhrase(beats, { beat: 1 });
    expect(phrase.duration).toBeCloseTo(6); expect(phrase.marks).toEqual([0, 1.5, 4.5]);
    expect(phrase.at(0.5)).toMatchObject({ index: 0, aim: 0 }); expect(phrase.at(1.25)).toMatchObject({ index: 0, aim: 1 }); expect(phrase.at(2)).toMatchObject({ index: 1, aim: 1 }); expect(phrase.at(5.8)).toMatchObject({ index: 2, aim: 0 });
  });
  it('boucle sans saut, et la rotation continue dans le même sens', () => {
    const phrase = createPhrase(beats, { beat: 0.6 }), dt = 1 / 60;
    let last = phrase.at(0);
    for (let t = dt; t < phrase.duration * 2.5; t += dt) {
      const now = phrase.at(t);
      expect(now.turn).toBeGreaterThanOrEqual(last.turn - 1e-9); expect(now.turn - last.turn).toBeLessThan(0.4); last = now;
    }
    expect(phrase.at(phrase.duration).turn).toBeCloseTo(2 * Math.PI, 5);
  });
  it('s’arrête sur la dernière pose quand elle ne boucle pas', () => {
    const phrase = createPhrase(beats, { beat: 1, loop: false });
    expect(phrase.at(99)).toMatchObject({ index: 2, aim: 2 }); expect(phrase.at(99).turn).toBeCloseTo(2 * Math.PI); expect(phrase.duration).toBeCloseTo(5.5);
  });
  it('commence par l’arrivée quand on vient de marcher', () => {
    const phrase = createPhrase([{ pose: 'poser', hold: 1, move: 2 }, { pose: 'vitrine', hold: 1, move: 1 }], { beat: 0.5, loop: false, arrival: true });
    expect(phrase.marks).toEqual([1, 2]); expect(phrase.duration).toBeCloseTo(2.5);
    expect(phrase.at(0.4)).toMatchObject({ index: -1, aim: 0 }); expect(phrase.at(1)).toMatchObject({ index: 0 });
  });
});

describe('mise en scène d’une tendance', () => {
  const style = { step: 0.6 };
  const trends = {
    pas: { kind: 'defile', tempo: 1.2, style, beats: [{ pose: 'vitrine', hold: 2, move: 2 }, { pose: 'croise', hold: 2, move: 6, spin: 2 }, { pose: 'poser', hold: 1, move: 1 }] },
    vire: { kind: 'defile', style, nonstop: true, beats: [{ hold: 1, move: 1 }] },
    tenue: { kind: 'pose', beats: [{ pose: 'poser', hold: 2, move: 1 }, { pose: 'croise', hold: 2, move: 1, turn: 180 }, { pose: 'vitrine', hold: 1, move: 1, turn: 360 }] },
  };
  const made = fakeClips(trends), DT = 1 / 60;
  // Le sol avance à la vitesse de la marche, comme sous les pieds du vrai mannequin.
  const walkOn = (director, seconds, z = RUNWAY.back, each = () => {}) => {
    let last;
    for (let i = 0; i < seconds * 60; i++) { last = director.update(DT, { x: 0, z }); z += director.state.walk * Math.cos(last.yaw) * paceOf(trends[director.state.mode] ?? { style }).speed * DT; each(last, z); }
    return { last, z };
  };
  const stepsOf = (mode, seconds) => { const director = createDirector(made, trends), steps = []; director.setMode(mode); walkOn(director, seconds, RUNWAY.back, ({ step }) => { if (steps.at(-1) !== step) steps.push(step); }); return steps; };
  it('reconnaît ce qui marche et ce qui pose', () => {
    expect([walks('defiler', trends), walks('pas', trends), walks('tenue', trends), walks('poser', trends)]).toEqual([true, true, false, false]);
  });
  it('marche, joue sa phrase au bout de la piste, fait demi-tour et revient', () => {
    const director = createDirector(made, trends); director.setMode('pas');
    let posed = 0, turned = 0, first = true;
    walkOn(director, 16, RUNWAY.back, (now, z) => { if (now.step === 'retour') first = false; if (now.step === 'pose' && first) { posed += DT; turned = Math.max(turned, now.yaw); } expect(z).toBeLessThan(RUNWAY.front + 0.5); });
    expect(stepsOf('pas', 26).slice(0, 5)).toEqual(['aller', 'pose', 'demi-tour', 'retour', 'retour-face']);
    expect(posed).toBeCloseTo(director.phrase('pas').duration, 1); expect(turned).toBeGreaterThan(5.8);
  });
  it('repart sans s’arrêter quand la tendance n’a pas de pose', () => {
    expect(stepsOf('vire', 26).slice(0, 5)).toEqual(['aller', 'pose', 'retour', 'retour-face', 'aller']);
    const director = createDirector(made, trends); director.setMode('vire');
    let there = null; walkOn(director, 7, RUNWAY.back, (now) => { if (now.step === 'retour') there ??= now.yaw; }); expect(Math.cos(there)).toBeLessThan(-0.98);
  });
  it('règle son premier pas pour arriver juste au bout de la piste', () => {
    for (const from of [-2.1, -1.83, -1.4]) {
      const director = createDirector(made, trends); director.setMode('pas'); director.reset();
      let z = from; while (director.state.step === 'aller') { director.update(DT, { x: 0, z }); z += paceOf(trends.pas).speed * DT; }
      expect([from, Math.abs(z - cueOf(trends.pas)) < 0.03]).toEqual([from, true]);
    }
  });
  it('presse le pas à la cadence demandée', () => {
    const beats = (mode) => { const d = createDirector(made, trends); d.setMode(mode); d.reset(); d.update(DT, { x: 0, z: -2 }); const start = d.state.beats; walkOn(d, 2, -2); return d.state.beats - start; };
    expect(beats('pas') / beats('defiler')).toBeCloseTo((2 / 3) / paceOf(trends.pas).beat, 5); expect(beats('pas')).toBeGreaterThan(beats('defiler') * 1.15); expect(beats('defiler')).toBeCloseTo(3, 1);
  });
  it('enchaîne ses poses en boucle sur le socle, sans avancer', () => {
    const director = createDirector(made, trends); director.setMode('tenue');
    const seen = new Set(); let last = null;
    for (let i = 0; i < 60 * 14; i++) { const now = director.update(DT); expect(now.walk).toBe(0); seen.add(now.beat); if (last) expect(Math.abs(wrap(now.yaw - last.yaw))).toBeLessThan(0.2); last = now; }
    expect([...seen]).toEqual([0, 1, 2]);
  });
  it('se quitte à tout moment sans saut, et revient de face', () => {
    for (const mode of Object.keys(trends)) for (let leave = 45; leave < 60 * 12; leave += 73) {
      const director = createDirector(made, trends); director.setMode(mode);
      let { last, z } = walkOn(director, leave / 60);
      director.setMode('vitrine');
      let swing = 0, jump = 0;
      for (let i = 0; i < 150; i++) { const now = director.update(DT, { x: 0, z }); swing = Math.max(swing, Math.abs(wrap(now.yaw - last.yaw))); jump = Math.max(jump, jolt(now.pose, last.pose)); last = now; }
      expect([mode, leave, swing < 0.2, jump < 0.2]).toEqual([mode, leave, true, true]); expect(Math.abs(wrap(last.yaw))).toBeLessThan(1e-6);
    }
  });
  it('fait demi-tour dès qu’il a la place quand on change de marche sur le retour', () => {
    const director = createDirector(made, trends); director.setMode('defiler');
    let z = RUNWAY.back; const go = () => { const now = director.update(DT, { x: 0, z }); z += director.state.walk * Math.cos(now.yaw) * 0.9 * DT; return now.step; };
    let step; for (let i = 0; i < 60 * 30 && step !== 'retour'; i++) step = go();
    expect(step).toBe('retour'); director.setMode('pas');
    let wait = 0; while (go() !== 'retour-face' && wait < 3) wait += DT;
    expect(wait).toBeLessThan(2.4); expect(z).toBeGreaterThan(0); expect(director.state.mode).toBe('pas');
  });
  it('termine le demi-tour commencé avant de changer de marche', () => {
    const director = createDirector(made, trends); director.setMode('defiler');
    let z = RUNWAY.back; const go = () => { const now = director.update(DT, { x: 0, z }); z += director.state.walk * Math.cos(now.yaw) * 0.9 * DT; return now.step; };
    let step; for (let i = 0; i < 60 * 30 && step !== 'demi-tour'; i++) step = go();
    director.setMode('pas'); expect(director.state.mode).toBe('defiler'); go(); director.setMode('defiler');
    for (let i = 0; i < 60 * 3; i++) go(); expect(director.state.mode).toBe('defiler');
    for (let i = 0; i < 60 * 30 && step !== 'retour-face'; i++) step = go();
    director.setMode('pas'); expect(director.state.mode).toBe('defiler'); while (go() === 'retour-face'); go(); expect(director.state).toMatchObject({ mode: 'pas', wanted: null, step: 'aller' });
    // Une pose, elle, n'attend pas.
    for (let i = 0; i < 60 * 30 && step !== 'demi-tour'; i++) step = go(); director.setMode('vitrine'); expect(director.state.mode).toBe('vitrine');
  });
  it('dit quel mouvement manque, et comment le refaire', () => {
    const { AN_pas_sortie, ...rest } = made; expect(AN_pas_sortie).toBeTruthy();
    expect(() => createDirector(rest, trends)).toThrow('Mouvement absent : AN_pas_sortie. Lancer « npm run mouvements ».');
    expect(() => createDirector(clips, trends)).toThrow(/AN_pas/);
  });
});
