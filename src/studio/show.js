// Mise en scène : marche sur le mètre ruban, pose, rotation, regard et cadrages du défilé.
import { Vector3 } from 'three';
import { blendPoses, fittingPose } from '../body/motion.js';
import { clamp, lerp } from '../core/sdf.js';
import { damp, easing } from '../core/tween.js';

const TURN = Math.PI * 2;
const RUNWAY_SHOTS = { aller: 'defile-large', pose: 'defile-face', 'demi-tour': 'defile-face', retour: 'defile-profil', 'retour-face': 'defile-large' };
const FLASHES = 4;

export function createShow({ mannequin, director, stage, runway, rig, timeline, clips, emit, calm }) {
  const fitting = fittingPose();
  let spin = 0, follow = false, last = '', beat = 0, fit = 0;
  const head = new Vector3(), from = new Vector3(), root = mannequin.root, headBone = mannequin.bones.find((b) => b.name === 'head');
  const podium = (walk) => (t) => { runway.unroll(t); stage.sink(walk ? t : 1 - t); };

  const gaze = () => {
    head.setFromMatrixPosition(headBone.matrixWorld);
    const c = rig.camera.position, yaw = Math.atan2(c.x - head.x, c.z - head.z) - root.rotation.y, turn = Math.atan2(Math.sin(yaw), Math.cos(yaw)), seen = Math.abs(turn) < 1.5;
    director.lookAt(seen ? turn * 0.8 : 0, seen ? Math.atan2(head.y - c.y, Math.hypot(c.x - head.x, c.z - head.z)) * 0.7 : 0);
  };
  const followRunway = () => {
    const { step } = director.state;
    if (!follow || step === last) return;
    last = step;
    if (rig.orbit.az === 0 && rig.orbit.el === 0) rig.to(RUNWAY_SHOTS[step], { speed: 1.7 });
    if (step !== 'pose') return;
    emit('sound', 'flash');
    if (!calm) timeline.run(1.3, (t) => stage.flash(Math.max(0, Math.sin(t * Math.PI * FLASHES)) ** 8), { ease: easing.linear, key: 'flash' });
  };

  return {
    // Passe d'une attitude à l'autre. `onStage` : on est à l'étape Défilé.
    perform(animation, onStage) {
      const walk = animation === 'defiler' && onStage, open = runway.open, sunk = stage.sunk;
      follow = walk; last = '';
      director.setMode(animation === 'defiler' && !walk ? 'poser' : animation);
      if (walk) timeline.cancel('retour');
      else { from.copy(root.position); timeline.run(0.9, (t) => root.position.set(from.x * (1 - t), root.position.y, from.z * (1 - t)), { key: 'retour' }); }
      timeline.run(walk ? 1.5 : 0.9, (t) => { runway.unroll(lerp(open, walk ? 1 : 0, t)); stage.sink(lerp(sunk, walk ? 1 : 0, clamp(t * 1.8))); }, { key: 'podium' });
    },
    // Installe directement une attitude, sans transition (exports).
    direct(animation, z = 0) {
      ['retour', 'podium', 'flash'].forEach((k) => timeline.cancel(k));
      const walk = animation === 'defiler';
      podium(walk)(walk ? 1 : 0);
      if (!walk) stage.sink(0);
      follow = false; spin = 0; last = ''; fit = 0;
      director.reset(); director.setMode('poser'); director.setMode(animation);
      root.position.set(0, 0, z);
    },
    update(dt, inspect = false) {
      if (director.state.mode === 'tourner') spin += dt * 0.62; else spin = damp(spin, Math.round(spin / TURN) * TURN, 3, dt);
      const ready = director.state.mode !== 'defiler' || runway.open > 0.8, frame = director.update(ready ? dt : 0, root.position);
      root.position.y = Math.max(stage.top, 0.005 * runway.open);
      fit = calm ? Number(inspect) : clamp(fit + dt * (inspect ? 2.5 : -2.5));
      const pose = blendPoses(frame.pose, fitting, fit * fit * (3 - 2 * fit));
      mannequin.apply({ ...frame, pose, yaw: frame.yaw + spin });
      mannequin.face.update(director.state.clock);
      stage.podium.rotation.y = spin;
      const strides = director.state.stride / (clips.AN_Marche.duration / 2);
      if (frame.walk > 0.5 && Math.floor(strides) !== Math.floor(beat)) emit('sound', 'pas');
      beat = strides;
      runway.update(beat, root.position);
      followRunway();
    },
    gaze,
  };
}
