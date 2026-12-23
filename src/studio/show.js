// Mise en scène : poses de vitrine sur le socle, marche sur le mètre ruban, rotation et cadrages du défilé.
import { Vector3 } from 'three';
import { dances, walks } from '../body/motion.js';
import { blendPoses, fittingPose } from '../body/poses.js';
import { TENDANCES } from '../body/tendances.js';
import { clamp, lerp } from '../core/sdf.js';
import { damp, easing } from '../core/tween.js';
import { createAccents } from './accents.js';

const TURN = Math.PI * 2;
const RUNWAY_SHOTS = { aller: 'defile-large', pose: 'defile-face', 'demi-tour': 'defile-face', retour: 'defile-profil', 'retour-face': 'defile-large' };
const FLASHES = 4, WINGS = -1.4; // d'où partent les tenues du grand défilé

export function createShow({ mannequin, director, stage, runway, rig, timeline, emit, calm, trends = TENDANCES, revers = { turn() {}, reset() {} } }) {
  const fitting = fittingPose(), accents = createAccents({ director, stage, rig, timeline, emit, calm, change: revers.turn }), marching = (mode) => walks(mode, trends);
  // `follow` : cadrages à suivre le long de la piste, ou `null`.
  // `rod` : la tige du socle, 1 en place, 0 rentrée le temps d'une danse.
  let spin = 0, follow = null, last = '', beat = 0, fit = 0, rod = 1;
  const held = () => Number(!dances(director.state.mode, trends));
  const from = new Vector3(), root = mannequin.root;
  const podium = (walk) => (t) => { runway.unroll(t); stage.sink(walk ? t : 1 - t); };

  const followRunway = () => {
    const { step } = director.state;
    if (step === last) return;
    last = step;
    if (step === 'pose') accents.open(follow?.pose);
    if (!follow) return;
    if (rig.orbit.az === 0 && rig.orbit.el === 0) rig.to(follow[step] ?? RUNWAY_SHOTS[step], { speed: 1.7 });
    if (step !== 'pose' || trends[director.state.mode]) return;
    emit('sound', 'flash');
    if (!calm) timeline.run(1.3, (t) => stage.flash(Math.max(0, Math.sin(t * Math.PI * FLASHES)) ** 8), { ease: easing.linear, key: 'flash' });
  };

  return {
    /** Étape de la marche et place sur la piste. `posed` : l'arrivée est finie, la première pose tient. */
    get state() { const { step, stepTime, mode } = director.state; return { step, z: root.position.z, posed: step === 'pose' && stepTime >= (director.phrase(mode).marks[0] ?? 0) }; },
    /** Vitesse du temps pour le tissu : moins de 1 pendant un ralenti. */
    get pace() { return accents.pace; },
    /** Fait entrer une tenue déjà en marche, filmée par ces cadrages. `allure` : la marche qu'elle prend. */
    enter(shots, allure = 'defiler') { this.direct(allure, WINGS); follow = shots; },
    /** Salue au bout de la piste, puis y reste en pose au lieu de repartir. La caméra garde le cadre de l'arrivée. */
    salute() { follow = null; director.setMode(!calm && trends.salut ? 'salut' : 'poser'); accents.play(null); },
    // Passe d'une attitude à l'autre. `onStage` : on est à l'étape Défilé.
    perform(animation, onStage) {
      const walk = marching(animation) && onStage, trend = trends[animation], open = runway.open, sunk = stage.sunk;
      follow = walk ? { ...RUNWAY_SHOTS, ...trend?.shots } : null; last = ''; revers.reset();
      director.setMode(marching(animation) && !walk ? 'poser' : animation);
      accents.play(onStage ? trend : null, { framed: true });
      if (walk) timeline.cancel('retour');
      else { from.copy(root.position); timeline.run(0.9, (t) => root.position.set(from.x * (1 - t), root.position.y, from.z * (1 - t)), { key: 'retour' }); }
      timeline.run(walk ? 1.5 : 0.9, (t) => { runway.unroll(lerp(open, walk ? 1 : 0, t)); stage.sink(lerp(sunk, walk ? 1 : 0, clamp(t * 1.8))); }, { key: 'podium' });
    },
    // Installe directement une attitude, sans transition (exports). `since` : à cette seconde d'une phrase en boucle.
    direct(animation, z = 0, since = 0) {
      ['retour', 'podium', 'flash'].forEach((k) => timeline.cancel(k)); stage.flash(0); revers.reset();
      const walk = marching(animation);
      podium(walk)(walk ? 1 : 0);
      if (!walk) stage.sink(0);
      follow = null; spin = 0; last = ''; fit = 0;
      director.setMode(animation); director.reset({ since }); accents.play(trends[animation], { at: true }); rod = held();
      mannequin.stand.show(walk ? 0 : rod);
      root.position.set(0, 0, z);
    },
    update(dt, inspect = false) {
      if (director.state.mode === 'tourner') spin += dt * 0.62; else spin = damp(spin, Math.round(spin / TURN) * TURN, 3, dt);
      const walking = marching(director.state.mode), ready = !walking || runway.open > 0.8, frame = director.update(ready ? dt : 0, root.position);
      root.position.y = Math.max(stage.top, 0.005 * runway.open);
      fit = calm ? Number(inspect) : clamp(fit + dt * (inspect ? 2.5 : -2.5));
      const pose = blendPoses(frame.pose, fitting, fit * fit * (3 - 2 * fit));
      // Le socle disparaît avec le podium, avant le premier pas.
      rod = damp(rod, held(), 9, dt);
      mannequin.stand.show(rod * (1 - clamp(stage.sunk * 3)));
      mannequin.apply({ ...frame, pose, yaw: frame.yaw + spin });
      stage.podium.rotation.y = spin;
      // Au ralenti, la musique garde son tempo : elle bat plusieurs fois par pas.
      const strides = director.state.beats * (trends[director.state.mode]?.pulse ?? 1);
      if (frame.walk > 0.5 && Math.floor(strides + 1e-6) !== Math.floor(beat + 1e-6)) emit('sound', 'pas');
      beat = strides;
      runway.update(beat, root.position);
      followRunway();
      const { since, stepTime, step } = director.state;
      accents.update({ ...frame, dt, playing: !walking || step === 'pose', time: walking ? stepTime : since });
    },
  };
}
