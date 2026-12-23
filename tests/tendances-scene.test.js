// La mise en scène des tendances : la caméra part avec le geste, la lumière éclate quand la pose tombe, la musique garde son temps.
import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { sampleClip } from '../src/body/clips.js';
import { createDirector, RUNWAY, walks } from '../src/body/motion.js';
import { ATTITUDES } from '../src/body/attitudes.js';
import { paceOf, TENDANCES } from '../src/body/tendances.js';
import { PASSAGES } from '../src/collection.js';
import { BONE_INDEX } from '../src/body/skeleton.js';
import { ANIMATIONS } from '../src/config.js';
import { createMannequin } from '../src/body/mannequin.js';
import { createTimeline } from '../src/core/tween.js';
import { poseFor } from '../src/export/image.js';
import { planAt, sceneFor, VIDEO } from '../src/export/video.js';
import { createRig, SHOTS } from '../src/scene/camera.js';
import { createShow } from '../src/studio/show.js';
import { clips, fakeClips, geo, jolt, wrap } from './gestes.js';

const DT = 1 / 60, style = { step: 0.6 };
const trends = {
  piste: { kind: 'defile', style, shots: { aller: 'passage-bas' }, beats: [{ pose: 'vitrine', hold: 2, move: 2, flash: true }, { pose: 'croise', hold: 2, move: 2, shot: 'portrait', flash: true }] },
  lente: { kind: 'defile', style, tempo: 0.5, pulse: 2, slow: 0.5, beats: [{ pose: 'poser', hold: 2, move: 2 }] },
  volte: { kind: 'defile', style, beats: [{ pose: 'vitrine', hold: 1, move: 2 }, { pose: 'poser', hold: 0, move: 3, spin: 1, change: true, flash: true }, { pose: 'taille', hold: 1, move: 3, spin: 1 }] },
  socle: { kind: 'pose', shot: 'tenue', beats: [{ pose: 'poser', hold: 2, move: 1 }, { pose: 'croise', hold: 2, move: 1, shot: 'portrait', flash: true, turn: 180 }, { pose: 'vitrine', hold: 1, move: 1, turn: 360 }] },
};

/** Une scène sans image : elle note les cadrages, les éclairs et les sons. */
function setup({ calm = false } = {}) {
  const root = { position: new Vector3(), rotation: {} }, log = { shots: [], sounds: [], light: 0, lamp: 0, yaw: 0, worn: [] }, timeline = createTimeline(), director = createDirector(fakeClips(trends), trends);
  const stage = { top: 0.1, sunk: 0, sink(v) { this.sunk = v; }, flash(v) { log.light = Math.max(log.light, v); log.lamp = v; }, podium: { rotation: {} } };
  const runway = { open: 0, unroll(v) { this.open = v; }, update: vi.fn() };
  const rig = { orbit: { az: 0, el: 0, zoom: 1 }, to: (shot, options) => log.shots.push({ shot, ...options }) };
  // Le sol avance avec la marche, comme sous les pieds du vrai mannequin.
  const mannequin = { root, stand: { show: vi.fn() }, apply({ yaw, walk }) { log.yaw = yaw; if (walk > 0.5) { root.position.z += Math.cos(yaw) * 0.015 * walk; } } };
  const revers = { turn: () => log.worn.push({ yaw: log.yaw, lamp: log.lamp }), reset: () => log.worn.push('création') };
  const show = createShow({ revers, mannequin, director, stage, runway, rig, timeline, calm, trends, emit: (kind, value) => { if (kind === 'sound') log.sounds.push(value); } });
  const run = (seconds, each = () => {}) => { for (let i = 0; i < seconds / DT; i++) { timeline.update(DT); show.update(DT); each(i * DT); } };
  return { show, director, rig, root, log, run, stage };
}
const names = ({ shots }) => shots.map((s) => s.shot), count = (list, name) => list.filter((n) => n === name).length;

/** Ce qui dépasse du cadre : 1 au bord de l'image, pour les mains, les pieds et la tête. */
function overflow({ camera }, { bones }) {
  const at = (name, y) => bones[BONE_INDEX[name]].localToWorld(new Vector3(0, y, 0)).project(camera);
  return Math.max(...[at('handL', -0.17), at('handR', -0.17), at('footL', -0.06), at('footR', -0.06), at('head', 0.22)].map(({ x, y }) => Math.max(Math.abs(x), Math.abs(y))));
}

describe('salut du grand défilé', () => {
  it('se filme dans le cadre de la pose, jusqu’au bout', () => {
    const { show, log, run } = setup();
    show.enter({ aller: 'passage-bas', pose: 'passage-salut' }, 'piste');
    for (let i = 0; i < 20 && !show.state.posed; i++) run(0.5);
    expect(show.state.posed).toBe(true); expect(names(log).at(-1)).toBe('passage-salut');
    const before = log.shots.length; show.salute(); run(8); expect(log.shots.length).toBe(before);
  });
});

describe('danse', () => {
  it('garde les bras ouverts dans le cadre de la vidéo', () => {
    const { mode, z, plan } = sceneFor({ animation: 'danse' }), rig = createRig(), own = createDirector(clips), mannequin = createMannequin(geo), { root } = mannequin; own.setMode(mode); own.reset(); root.position.set(0, 0, z);
    let clock = 0; rig.film({ ...VIDEO, shot: ({ x, z: far }) => { const p = planAt(clock, plan); return { ...p, at: [x * p.f, p.y, far * p.f] }; } });
    for (; clock < VIDEO.seconds; clock += DT) { mannequin.apply(own.update(DT, root.position)); root.updateMatrixWorld(true); rig.update(DT, root.position); if (clock > 3) expect([clock, overflow(rig, mannequin) < 1]).toEqual([clock, true]); }
  });
});

describe('pose de tendance sur le socle', () => {
  it('cadre avec le geste, éclaire à l’arrivée, et recommence à chaque boucle', () => {
    const { show, log, run, director } = setup(), beat = director.beat('socle');
    show.perform('socle', true); run(beat * 1.9);
    expect(names(log)).toEqual(['tenue']); expect(log.light).toBe(0);
    run(beat * 0.6); expect(names(log)).toEqual(['tenue', 'portrait']); expect(count(log.sounds, 'declic')).toBe(0);
    run(beat * 0.7); expect(count(log.sounds, 'declic')).toBe(1); expect(log.light).toBeGreaterThan(0.6);
    run(beat * 8); expect(names(log)).toEqual(['tenue', 'portrait', 'tenue', 'portrait']); expect(count(log.sounds, 'declic')).toBe(2);
  });
  it('reste sur le socle et bat la mesure', () => {
    const { show, log, run, root, director, stage } = setup();
    show.perform('socle', true); run(director.beat('socle') * 8.5);
    expect(count(log.sounds, 'pas')).toBe(8); expect(root.position.z).toBeCloseTo(0, 5); expect(stage.sunk).toBeCloseTo(0, 5);
  });
  it('laisse la vue choisie par le visiteur', () => {
    const { show, log, run, rig } = setup();
    rig.orbit = { az: 0.4, el: 0, zoom: 1 }; show.perform('socle', true); run(6);
    expect(names(log)).toEqual([]); expect(count(log.sounds, 'declic')).toBeGreaterThan(0);
  });
  it('se tait et garde sa caméra pour qui préfère moins de mouvement', () => {
    const { show, log, run } = setup({ calm: true });
    show.perform('socle', true); run(6);
    expect(names(log)).toEqual(['tenue']); expect(log.light).toBe(0); expect(count(log.sounds, 'declic')).toBe(0);
  });
  it('hors de l’étape Défilé, ne touche ni à la caméra ni au son', () => {
    const { show, log, run } = setup();
    show.perform('socle', false); run(6);
    expect(names(log)).toEqual([]); expect(log.sounds).toEqual([]);
  });
});

describe('marche de tendance sur la piste', () => {
  it('ouvre la piste, suit ses propres cadrages, puis joue sa phrase au bout', () => {
    const { show, log, run, root, stage } = setup();
    show.perform('piste', true); run(1.4); expect(names(log)).toEqual(['passage-bas']);
    run(14); expect(stage.sunk).toBeCloseTo(1); expect(root.position.z).toBeLessThan(RUNWAY.front + 0.5);
    expect(names(log).slice(0, 4)).toEqual(['passage-bas', 'defile-face', 'portrait', 'defile-face']);
    expect(count(log.sounds, 'declic')).toBe(2); expect(count(log.sounds, 'flash')).toBe(0);
  });
  it('sans tendance, garde ses quatre flashs au bout de la piste', () => {
    const { show, log, run } = setup();
    show.perform('defiler', true); run(9);
    expect(count(log.sounds, 'flash')).toBe(1); expect(count(log.sounds, 'declic')).toBe(0); expect(names(log)[0]).toBe('defile-large');
  });
  it('au ralenti, freine le tissu et garde la musique au tempo', () => {
    const { show, log, run } = setup();
    expect(show.pace).toBe(1);
    show.perform('lente', true); run(3); log.sounds.length = 0; run(4);
    expect(show.pace).toBeCloseTo(0.5, 1); expect(Math.abs(count(log.sounds, 'pas') - 4 / (clips.AN_Marche.duration / 2))).toBeLessThan(1.6);
    show.perform('poser', true); run(2); expect(show.pace).toBeCloseTo(1, 1);
  });
  it('hors de l’étape Défilé, se tient en pose', () => {
    const { show, director, run, root } = setup();
    show.perform('piste', false); run(1);
    expect(director.state.mode).toBe('poser'); expect(root.position.z).toBeCloseTo(0, 5);
  });
  it('prête son allure au grand défilé, dont les cadrages priment', () => {
    const { show, log, run, director } = setup(), shots = { aller: 'passage-large', pose: 'passage-griffe', 'demi-tour': 'defile-face', retour: 'defile-face' };
    show.enter(shots, 'piste'); expect(director.state.mode).toBe('piste');
    run(12); expect(names(log).slice(0, 3)).toEqual(['passage-large', 'passage-griffe', 'defile-face']); expect(count(log.sounds, 'declic')).toBe(2);
    show.enter(shots); expect(director.state.mode).toBe('defiler');
  });
  it('se filme sans toucher à la caméra de l’écran', () => {
    const { show, log, run, root } = setup();
    show.direct('piste', -1.5); expect(root.position.z).toBeCloseTo(-1.5); run(8);
    expect(names(log)).toEqual([]); expect(count(log.sounds, 'declic')).toBeGreaterThan(0);
    show.direct('socle'); run(4); expect(names(log)).toEqual([]); expect(count(log.sounds, 'declic')).toBeGreaterThan(1);
  });
});

describe('changement de tenue', () => {
  const swaps = (log) => log.worn.filter((w) => w !== 'création');
  it('se fait une fois par passage, le dos face au public', () => {
    const { show, log, run } = setup();
    show.perform('volte', true); run(14);
    expect(swaps(log)).toHaveLength(1); expect(Math.cos(swaps(log)[0].yaw)).toBeLessThan(-0.99);
    run(14); expect(swaps(log)).toHaveLength(2);
  });
  it('garde l’échange, sans éclair, pour qui préfère moins de mouvement', () => {
    const { show, log, run } = setup({ calm: true });
    show.perform('volte', true); run(14); expect(swaps(log)).toHaveLength(1); expect(log.light).toBe(0);
  });
  it('rend la création dès qu’on change de mouvement, qu’on exporte ou qu’une autre tenue entre', () => {
    const { show, log } = setup();
    for (const act of [() => show.perform('poser', true), () => show.direct('vitrine'), () => show.enter({}, 'piste')]) { log.worn.length = 0; act(); expect(log.worn).toEqual(['création']); }
  });
  it('tombe en plein mouvement dans la vidéo, entre trois et six secondes', () => {
    const { beats } = TENDANCES.volte, at = beats.findIndex((b) => b.change), own = createDirector(clips), mannequin = createMannequin(geo), { z } = sceneFor({ animation: 'volte' });
    expect(beats[at]).toMatchObject({ spin: 1, hold: 0, flash: true });
    own.setMode('volte'); own.reset(); mannequin.root.position.set(0, 0, z);
    let t = 0; for (; own.state.step === 'aller' && t < 6; t += DT) mannequin.apply(own.update(DT, mannequin.root.position));
    const swap = t + own.phrase('volte').marks[at]; expect(swap).toBeGreaterThan(3); expect(swap).toBeLessThan(6);
    expect(Math.cos(sampleClip(clips.AN_volte_pose, own.phrase('volte').marks[at]).yaw)).toBeLessThan(-0.99);
  });
  it('est portée par un seul passage du grand défilé', () => {
    expect(PASSAGES.filter(({ allure }) => TENDANCES[allure].beats.some((b) => b.change)).map((p) => p.id)).toEqual(['persienne']);
  });
});

describe('lumière rendue', () => {
  it('s’éteint quand une photo ou une vidéo interrompt un éclair', () => {
    const { show, log, run, director } = setup(), beat = director.beat('socle');
    show.perform('socle', true); let lit = false;
    for (let i = 0; i < 400 && !lit; i++) { run(DT); lit = log.lamp > 0.2; }
    expect(lit).toBe(true); expect(beat).toBeGreaterThan(0);
    show.direct('poser'); run(DT); expect(log.lamp).toBe(0);
  });
});

describe('catalogue des tendances', () => {
  const list = Object.entries(TENDANCES), director = createDirector(clips), shown = list.filter(([, t]) => t.kind !== 'salut');
  it('propose des marches et des poses, sans reprendre un mouvement de la maison', () => {
    const kinds = shown.map(([, t]) => t.kind);
    expect(count(kinds, 'defile')).toBeGreaterThanOrEqual(4); expect(count(kinds, 'pose')).toBeGreaterThanOrEqual(4);
    list.forEach(([id]) => expect(Object.keys({ ...ANIMATIONS, ...ATTITUDES })).not.toContain(id));
    shown.forEach(([, { label, note }]) => { expect(label.length).toBeLessThan(24); expect(note).toMatch(/\.$/); expect(`${label} ${note}`).not.toMatch(/tiktok/i); });
  });
  it('n’appelle que des poses et des cadres connus', () => {
    for (const [id, { still, shot, shots = {}, beats }] of list) {
      [shot, ...Object.values(shots), ...beats.map((b) => b.shot)].filter(Boolean).forEach((name) => expect([id, name, name in SHOTS]).toEqual([id, name, true]));
      if (still) expect([id, still in ATTITUDES]).toEqual([id, true]);
    }
  });
  it('tient dans une vidéo courte, et finit de face sur la piste', () => {
    for (const [id, { kind }] of list) {
      const { duration, at } = director.phrase(id);
      expect([id, duration > (TENDANCES[id].nonstop ? 1 : 3) && duration < 11]).toEqual([id, true]);
      if (kind === 'defile') expect(Math.abs(wrap(at(duration).turn))).toBeLessThan(1e-6);
    }
  });
  it('ne tourne qu’à petits pas sur la piste, sans glisser', () => {
    list.filter(([, t]) => t.kind === 'defile').forEach(([id, { beats }]) => expect([id, beats.filter((b) => b.turn)]).toEqual([id, []]));
  });
  it('n’éclaire jamais plus de deux fois par seconde', () => {
    for (const [id, { beats, kind }] of list) {
      const { marks, duration } = director.phrase(id), lit = beats.flatMap((b, i) => (b.flash ? [marks[i]] : [])), all = kind !== 'defile' && lit.length ? [...lit, lit[0] + duration] : lit;
      all.slice(1).forEach((t, i) => expect([id, t - all[i] >= 0.5]).toEqual([id, true]));
    }
  });
  it('bouge sans à-coup, à l’aller comme au retour', () => {
    for (const [id, { kind }] of list) {
      const own = createDirector(clips); own.setMode(id);
      let last = null, z = RUNWAY.back;
      for (let i = 0; i < 60 * 22; i++) {
        const now = own.update(DT, { x: 0, z }); if (kind === 'defile') z += own.state.walk * Math.cos(now.yaw) * paceOf(TENDANCES[id]).speed * DT;
        if (last) expect([id, i, jolt(now.pose, last.pose) < 0.24, Math.abs(wrap(now.yaw - last.yaw)) < 0.2]).toEqual([id, i, true, true]);
        last = now;
      }
    }
  }, 20000);
  it('passe d’un mouvement à n’importe quel autre sans saut, même en pleine marche', () => {
    const own = createDirector(clips), modes = ['poser', 'vitrine', 'defiler', 'tourner', ...Object.keys(TENDANCES)];
    for (const from of modes) for (const to of modes) for (const leave of walks(from) ? [83, 97] : [83]) {
      if (from === to) continue;
      own.setMode(from); own.reset();
      let last, turned = 0, jump = 0; for (let i = 0; i < leave; i++) last = own.update(DT, { x: 0, z: -1 });
      own.setMode(to);
      for (let i = 0; i < 30; i++) { const now = own.update(DT, { x: 0, z: -1 }); turned = Math.max(turned, Math.abs(wrap(now.yaw - last.yaw))); jump = Math.max(jump, jolt(now.pose, last.pose)); last = now; }
      expect([from, to, leave, turned < 0.2, jump < 0.24]).toEqual([from, to, leave, true, true]);
    }
  }, 20000);
  it('change de démarche à tout moment sans quitter le tapis', () => {
    // Avec le vrai mannequin : on change au milieu de chaque étape, puis on le suit jusqu'au tour suivant.
    const gaits = ['defiler', ...list.filter(([, t]) => t.kind === 'defile').map(([id]) => id)], mannequin = createMannequin(geo), { position } = mannequin.root;
    gaits.forEach((from, i) => ['aller', 'pose', 'demi-tour', 'retour', 'retour-face'].forEach((step, k) => {
      const to = gaits[(i + k + 1) % gaits.length], own = createDirector(clips); if (step === 'demi-tour' && TENDANCES[from]?.nonstop) return;
      own.setMode(from); own.reset(); position.set(0, 0, RUNWAY.back);
      const go = () => { const now = own.update(DT, position); mannequin.apply(now); return now; };
      while (own.state.step !== step) go(); for (let t = 0; t < 0.6; t += DT) go();
      own.setMode(to); let last = go(), far = 0, jump = 0, turned = 0, end = null;
      for (let t = 0; t < 26; t += DT) { const now = go(); far = Math.max(far, position.z); jump = Math.max(jump, jolt(now.pose, last.pose)); turned = Math.max(turned, Math.abs(wrap(now.yaw - last.yaw))); if (t > 3 && now.step === 'pose') end ??= t; last = now; }
      expect([from, to, step, far < RUNWAY.front + 0.45, jump < 0.24, turned < 0.2, end !== null, own.state.mode]).toEqual([from, to, step, true, true, true, true, to]);
    }));
  }, 30000);
  it('change deux fois d’avis en marchant sans saut', () => {
    const own = createDirector(clips); own.setMode('soir'); own.reset();
    let last; const go = (n) => { let jump = 0; for (let i = 0; i < n; i++) { const now = own.update(DT, { x: 0, z: -1 }); if (last) jump = Math.max(jump, jolt(now.pose, last.pose)); last = now; } return jump; };
    go(80); ['haut', 'defiler', 'dehanche', 'soir'].forEach((mode) => { own.setMode(mode); expect([mode, go(14) < 0.24]).toEqual([mode, true]); });
  });
  it('salue une fois au bout du défilé, puis reste droite', () => {
    const own = createDirector(clips); own.setMode('salut');
    let end; for (let i = 0; i < 60 * 14; i++) end = own.update(DT, { x: 0, z: 2 });
    expect(end.beat).toBe(TENDANCES.salut.beats.length - 1); expect(end.yaw).toBeCloseTo(0, 5);
  });
  it('donne une allure de marche à chaque passage de la collection', () => {
    PASSAGES.forEach(({ id, allure }) => expect([id, walks(allure)]).toEqual([id, true]));
    expect(new Set(PASSAGES.map((p) => p.allure)).size).toBe(PASSAGES.length);
  });
  it('se photographie dans une pose fixe et se filme en entier', () => {
    expect(poseFor({ animation: 'tourner' })).toBe('vitrine'); expect(poseFor({ animation: 'defiler' })).toBe('poser'); expect(poseFor({ animation: 'constructor' })).toBe('poser');
    expect(sceneFor({ animation: 'croise' })).toMatchObject({ mode: 'defiler' }); expect(sceneFor({ animation: 'toString' })).toMatchObject({ mode: 'defiler' });
    for (const [id, { still, kind }] of shown) {
      expect(poseFor({ animation: id })).toBe(still);
      const { mode, z, plan } = sceneFor({ animation: id }); expect(mode).toBe(id); expect(z === 0).toBe(kind !== 'defile');
      if (kind === 'defile') {
        // Avec le vrai mannequin : il arrive assez tôt pour que la phrase tienne dans le film, jusqu'à sa dernière pose.
        const mannequin = createMannequin(geo), own = createDirector(clips); own.setMode(id); own.reset(); mannequin.root.position.set(0, 0, z);
        let t = 0; for (; own.state.step === 'aller' && t < VIDEO.seconds; t += DT) mannequin.apply(own.update(DT, mannequin.root.position));
        expect([id, t > 1.4 && t < 4]).toEqual([id, true]); expect([id, t + (own.phrase(id).marks.at(-2) ?? own.phrase(id).duration) < VIDEO.seconds - 0.8]).toEqual([id, true]);
      }
      let last = planAt(0, plan);
      for (let t = 0; t <= VIDEO.seconds; t += 1 / VIDEO.fps) { const p = planAt(t, plan); expect(Math.abs(p.h - last.h)).toBeLessThan(0.05); last = p; }
    }
  }, 20000);
});
