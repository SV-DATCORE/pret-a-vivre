// Mise en scène du mannequin. Les gestes viennent de captures réelles recalées dans Blender
// (src/assets/mouvements.bin) ; ce module les enchaîne par couches : geste, pose, bras, regard.
import { Quaternion, Vector3 } from 'three';
import { sampleClip } from './clips.js';
import { ARM_DIR, BONES, BONE_INDEX as B } from './skeleton.js';
import { clamp, lerp, smoothstep } from '../core/sdf.js';

const DEG = Math.PI / 180;
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const rot = (axis, deg) => new Quaternion().setFromAxisAngle(axis, deg * DEG);
const mul = (...qs) => qs.reduce((a, b) => a.clone().multiply(b));
const armDir = { L: new Vector3(...ARM_DIR), R: new Vector3(-ARM_DIR[0], ARM_DIR[1], 0) };
const sign = { L: 1, R: -1 };

// Position d'essayage commune au studio et à la fiche. Les bras du patron
// sont à 40° de la verticale. On les abaisse à 20° avec les coudes droits.
export function fittingPose() {
  const q = BONES.map(() => new Quaternion());
  q[B.armL] = rot(Z, -20);
  q[B.armR] = rot(Z, 20);
  return { q, shift: new Vector3() };
}

const armQ = (side, { hang, swing, flex, twist }) => {
  const s = sign[side], axis = armDir[side].clone().cross(Z).normalize();
  return { [`arm${side}`]: mul(rot(X, -swing), rot(Z, -s * (40 - hang)), rot(armDir[side], s * twist)), [`fore${side}`]: rot(axis, flex) };
};
const legQ = (side, hips, { hip, knee, adduct, out, toe }) => {
  const s = sign[side];
  const thigh = mul(rot(Z, -s * adduct), rot(X, -hip), rot(Y, s * out)), shin = rot(X, knee);
  // Compenser l'inclinaison de toute la chaîne pour poser la semelle à plat.
  const foot = mul(hips, thigh, shin).invert().multiply(rot(Y, s * toe));
  return { [`thigh${side}`]: thigh, [`shin${side}`]: shin, [`foot${side}`]: foot };
};

// Pose de podium : poids sur une jambe, main sur la hanche. `side` : jambe d'appui et main.
export function stancePose(side = 'L') {
  const o = side === 'L' ? 'R' : 'L', s = sign[side];
  const upper = mul(rot(X, 17), rot(Z, -s * 3));
  const aim = new Vector3(-s * 0.6, -0.62, 0.42).normalize(), grip = new Vector3(-s * 0.1, -0.8, 0.6).normalize();
  const fore = new Quaternion().setFromUnitVectors(armDir[side], aim.clone().applyQuaternion(upper.clone().invert()));
  const hold = upper.clone().multiply(fore).invert();
  const hips = mul(rot(Z, s * 5), rot(Y, s * 6));
  const map = {
    hips, spine: mul(rot(Z, -s * 6), rot(Y, -s * 3)), chest: mul(rot(Z, s * 4), rot(Y, -s * 8), rot(X, -2.5)),
    neck: mul(rot(Z, -s * 1.5), rot(Y, s * 2)), head: mul(rot(Y, s * 4), rot(Z, -s * 2)),
    [`arm${side}`]: upper, [`fore${side}`]: fore,
    [`hand${side}`]: new Quaternion().setFromUnitVectors(armDir[side], grip.applyQuaternion(hold)),
    ...armQ(o, { hang: 10, swing: -3, flex: 14, twist: 16 }),
    ...legQ(side, hips, { hip: 0, knee: 0, adduct: 9, out: 4, toe: 10 }),
    ...legQ(o, hips, { hip: 12, knee: 15, adduct: -12, out: 17, toe: 16 }),
  };
  return { q: BONES.map((b) => map[b.name] ?? new Quaternion()), shift: new Vector3(s * 0.03, 0, 0) };
}

// Déhanché léger, mains libres et buste dégagé pour lire le plastron.
export function cataloguePose() {
  const pose = stancePose('L');
  const upper = {
    ...armQ('L', { hang: 11, swing: -2, flex: 10, twist: 12 }),
    ...armQ('R', { hang: 12, swing: 2, flex: 7, twist: 9 }),
    handL: new Quaternion(), handR: new Quaternion(),
    chest: mul(rot(Z, 1), rot(Y, -6)), neck: rot(Y, 2), head: rot(Y, 1),
  };
  for (const [name, q] of Object.entries(upper)) pose.q[B[name]] = q;
  return pose;
}

export const blendPoses = (a, b, t) => {
  if (t <= 0) return a;
  if (t >= 1) return b;
  return { q: a.q.map((q, i) => q.clone().slerp(b.q[i], t)), shift: a.shift.clone().lerp(b.shift, t) };
};

// Couche additive : rejoue par-dessus `base` les petits écarts d'un geste réel autour de sa pose moyenne.
export const addMotion = (base, live, mean, amount) => ({
  q: base.q.map((q, i) => q.clone().multiply(new Quaternion().slerp(mean.q[i].clone().invert().multiply(live.q[i]), amount))),
  shift: base.shift.clone().addScaledVector(live.shift.clone().sub(mean.shift), amount),
});

// Décolle les bras du buste et oriente la tête vers un point (angles en radians, repère du corps).
export function dress(pose, { open = 0, look = { yaw: 0, pitch: 0 }, gaze = 0 }) {
  const q = pose.q.map((v) => v.clone());
  q[B.armL].premultiply(rot(Z, open)); q[B.armR].premultiply(rot(Z, -open));
  if (gaze > 0) {
    const trunk = mul(q[B.hips], q[B.spine], q[B.chest]);
    const goal = mul(new Quaternion().setFromAxisAngle(Y, look.yaw), new Quaternion().setFromAxisAngle(X, look.pitch));
    const neck = trunk.clone().slerp(goal, 0.5);
    q[B.neck].slerp(trunk.clone().invert().multiply(neck), gaze);
    q[B.head].slerp(mul(trunk, q[B.neck]).invert().multiply(goal), gaze);
  }
  return { q, shift: pose.shift };
}

// Boucles prêtes à exporter : la marche sur place et les deux poses.
export function cycles(clips) {
  const { AN_Marche: gait, AN_Repos: rest } = clips, mean = sampleClip(rest, rest.duration / 2), stance = stancePose('L'), catalogue = cataloguePose();
  return {
    AN_Marche: { duration: gait.duration, fps: gait.fps, at: (t) => dress(sampleClip(gait, t), { open: 6 }) },
    AN_Catalogue: { duration: rest.duration, fps: rest.fps, at: (t) => dress(addMotion(catalogue, sampleClip(rest, t), mean, .7), { open: 1 }) },
    AN_Repos: { duration: rest.duration, fps: rest.fps, at: (t) => dress(addMotion(stance, sampleClip(rest, t), mean, 1.5), { open: 1 }) },
  };
}

const approach = (v, goal, rate) => (v < goal ? Math.min(goal, v + rate) : Math.max(goal, v - rate));
const ease = (t) => smoothstep(0, 1, clamp(t));
export const RUNWAY = { back: -2.1, front: 2.2 };
const TURN_RATE = 1.75, HOLD = 2.9;

/*
 * Choisit la pose à chaque instant. Les étapes du défilé s'enchaînent en boucle ;
 * l'avancée au sol vient ensuite du contact des pieds (mannequin.js), pas d'une vitesse imposée.
 */
export function createDirector(clips) {
  const { AN_Marche: gait, AN_Repos: rest, AN_DemiTour: pivot } = clips;
  const mean = sampleClip(rest, rest.duration / 2), turnTime = pivot.duration / TURN_RATE;
  const fresh = { clock: 0, stride: 0, walk: 0, stance: 0, turn: 0, turnClock: 0, heading: 0, step: 'aller', stepTime: 0, look: { yaw: 0, pitch: 0 } };
  let state = { ...fresh, mode: 'poser', side: 'L', target: { yaw: 0, pitch: 0 } };

  const runway = (z) => {
    const { step, stepTime } = state, go = (next) => ({ step: next, stepTime: 0 });
    if (step === 'aller') return { walk: 1, stance: 0, turn: 0, ...(z > RUNWAY.front - 0.45 ? go('pose') : {}) };
    if (step === 'pose') return { walk: 0, stance: 1, turn: 0, ...(stepTime > HOLD ? { ...go('demi-tour'), turnClock: 0 } : {}) };
    if (step === 'retour') return { walk: 1, stance: 0, turn: 0, ...(z < RUNWAY.back + 0.45 ? { ...go('retour-face'), turnClock: 0 } : {}) };
    const done = stepTime >= turnTime;
    return { walk: 0, stance: 0, turn: 1, ...(done ? { ...go(step === 'demi-tour' ? 'retour' : 'aller'), heading: state.heading + Math.PI, turnClock: 0 } : {}) };
  };

  return {
    get state() { return state; },
    setMode(mode) { if (mode !== state.mode) state = { ...state, mode, ...(mode === 'defiler' ? { step: 'aller', stepTime: 0, heading: 0, turnClock: 0 } : { heading: 0, turnClock: 0 }) }; },
    swapSide() { state = { ...state, side: state.side === 'L' ? 'R' : 'L', stance: 0.15 }; },
    // Direction du regard, dans le repère du corps. Les cous humains ne tournent pas à l'infini.
    lookAt(yaw, pitch) { state = { ...state, target: { yaw: clamp(yaw, -0.85, 0.85), pitch: clamp(pitch, -0.35, 0.35) } }; },
    reset() { state = { ...state, ...fresh }; },
    update(dt, { x = 0, z = 0 } = {}) {
      const plan = state.mode === 'defiler' ? runway(z) : { walk: 0, stance: ['poser', 'catalogue'].includes(state.mode) ? 1 : 0, turn: 0 };
      const { walk: goW, stance: goS, turn: goT, ...patch } = plan;
      state = { ...state, stepTime: state.stepTime + dt, ...patch };
      const turning = goT > 0 && patch.heading === undefined, k = 1 - Math.exp(-dt * 3.2);
      state = {
        ...state, clock: state.clock + dt, stride: state.walk > 0 || goW > 0 ? state.stride + dt * lerp(0.82, 1, state.walk) : 0,
        walk: approach(state.walk, goW, dt * 2.4), stance: approach(state.stance, goS, dt * 1.25), turn: approach(state.turn, goT, dt * 4.5), turnClock: turning ? state.turnClock + dt : state.turnClock,
        look: { yaw: lerp(state.look.yaw, state.target.yaw, k), pitch: lerp(state.look.pitch, state.target.pitch, k) },
      };
      const live = sampleClip(rest, state.clock), stance = ease(state.stance), walk = ease(state.walk), turn = ease(state.turn);
      const spin = sampleClip(pivot, state.turnClock * TURN_RATE);
      const catalogue = state.mode === 'catalogue';
      const still = blendPoses(live, addMotion(catalogue ? cataloguePose() : stancePose(state.side), live, mean, catalogue ? .7 : 1.5), stance);
      const turned = blendPoses(still, spin, turn), moving = blendPoses(turned, sampleClip(gait, state.stride), walk);
      const steer = state.mode === 'defiler' ? clamp(x * 0.35, -0.14, 0.14) * walk * (Math.cos(state.heading) > 0 ? -1 : 1) : 0;
      const pose = dress(moving, { open: lerp(lerp(8, 1, stance), 6, Math.max(walk, turn)), look: state.look, gaze: lerp(0.85, 0.55, Math.max(walk, turn)) });
      return { pose, yaw: state.heading + (turning ? spin.yaw : 0) + steer, walk: Math.max(walk, turn, state.mode === 'defiler' ? 0.03 : 0), step: state.step };
    },
  };
}
