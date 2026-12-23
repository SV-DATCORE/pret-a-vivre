// Mise en scène du mannequin : il tient une pose de vitrine, ou il défile. Tous les gestes sont animés dans Blender
// (src/assets/mouvements.bin) ; ici, on choisit lequel jouer et on les met bout à bout.
import { ATTITUDES } from './attitudes.js';
import { sampleClip } from './clips.js';
import { createPhrase } from './phrase.js';
import { blendPoses, dress, POSES } from './poses.js';
import { MAISON, paceOf, TENDANCES } from './tendances.js';
import { clamp, smoothstep } from '../core/sdf.js';

const OPEN = 1, HALF = 0.5; // bras à peine décollés du corps ; moment du cycle où le pied droit se pose
const standing = (pose) => dress(pose, { open: OPEN });
const still = (pose) => ({ duration: 1, fps: 1, at: () => standing(pose) });

/** Boucles prêtes à exporter : la marche sur place et les poses tenues. */
export function cycles({ AN_Marche: gait }) {
  return {
    AN_Marche: { duration: gait.duration, fps: gait.fps, at: (t) => sampleClip(gait, t) },
    AN_Catalogue: still(POSES.catalogue), AN_Repos: still(POSES.poser), AN_Vitrine: still(POSES.vitrine), AN_Croise: still(POSES.croise),
  };
}

const approach = (v, goal, rate) => (v < goal ? Math.min(goal, v + rate) : Math.max(goal, v - rate));
const ease = (t) => smoothstep(0, 1, clamp(t));
const wrap = (r) => Math.atan2(Math.sin(r), Math.cos(r));
export const RUNWAY = { back: -2.1, front: 2.2 };
const EARLY = 0.7; // part d'une foulée dont une arrivée peut devancer le bout de la piste
const EDGE = 0.15, STEER = { gain: 0.35, max: 0.14, rate: 0.2 }, FADE = 1.25; // marge au bout de la piste ; retour vers l'axe ; vitesse d'un changement de mouvement
/** Ce mouvement marche-t-il sur la piste ? Les autres se tiennent sur le socle. */
export const walks = (mode, trends = TENDANCES) => mode === 'defiler' || trends[mode]?.kind === 'defile';
/** Ce mouvement danse-t-il ? La tige du socle le gênerait. */
export const dances = (mode, trends = TENDANCES) => trends[mode]?.kind === 'danse';
/** Où un mouvement de piste quitte la marche pour venir en pose, un pas avant de s'arrêter. @param {{ style?: { step: number } }} trend */
export const cueOf = (trend) => RUNWAY.front - EDGE - paceOf(trend).step;

const pick = (clips, name) => { if (!clips[name]) throw new Error(`Mouvement absent : ${name}. Lancer « npm run mouvements ».`); return clips[name]; };
// Tout ce qu'un mouvement joue. Un temps dure un pas : la musique, les pas et les poses tombent ensemble.
const prepare = (clips, id, trend) => {
  const { kind, beats, nonstop = false } = trend, name = `AN_${id}`, { beat, step } = paceOf(trend), loop = kind === 'pose' || kind === 'danse';
  const phrase = createPhrase(beats, { beat, loop, arrival: kind === 'defile' });
  if (kind !== 'defile') return { beat, phrase, loop, said: pick(clips, name) };
  const gait = pick(clips, name), pivot = pick(clips, `${name}_volte`);
  return { beat, phrase, loop, nonstop, gait, pivot, stride: 2 * step, cue: cueOf(trend), said: nonstop ? pivot : pick(clips, `${name}_pose`), exit: nonstop ? null : pick(clips, `${name}_sortie`) };
};

/*
 * Étapes du défilé, en boucle : `aller`, `pose` (l'arrivée et la phrase), `demi-tour`, `retour`, `retour-face`. La marche s'arrête et repart
 * toujours sur le même appui, là où les clips se raccordent. L'avancée au sol vient ensuite du contact des pieds (mannequin.js).
 */
export function createDirector(clips, trends = TENDANCES) {
  const house = prepare(clips, 'Marche', MAISON), ready = Object.fromEntries(Object.entries(trends).map(([id, trend]) => [id, prepare(clips, id, trend)])), of = (mode) => ready[mode] ?? house;
  // `stride` : temps passé dans le pas, `null` avant le premier ; `beats` : temps de musique depuis le départ. `left` : mouvement quitté, `change` : avancée vers celui que l'on choisit.
  // `swing` : angle à rattraper pour revenir dans l'axe, `back` : avancée ; `hurry` : faire demi-tour dès qu'il y a la place ; `wanted` : marche choisie en plein demi-tour, qui prendra la suite.
  const fresh = { clock: 0, since: 0, stride: null, beats: 0, walk: 0, heading: 0, step: 'aller', stepTime: 0, hurry: false, left: () => standing(POSES.poser), change: 1, yaw: 0, steer: 0, swing: 0, back: 1, wanted: null };
  let state = { ...fresh, mode: 'poser' };
  const onRunway = () => walks(state.mode, trends), striding = ({ step }) => step === 'aller' || step === 'retour';
  const turning = ({ mode, step }) => !striding({ step }) && (step !== 'pose' || of(mode).nonstop);

  // Le geste à montrer, et l'angle qu'il donne au corps.
  const act = ({ mode, step, stepTime, stride, since }) => {
    const { gait, said, exit, pivot, phrase, loop } = of(mode);
    if (!walks(mode, trends)) return ready[mode] ? sampleClip(said, loop ? since % phrase.duration : Math.min(since, phrase.duration)) : { ...standing(ATTITUDES[mode] ?? POSES.poser), yaw: 0 };
    if (step === 'aller' || step === 'retour') return sampleClip(gait, stride ?? 0);
    return sampleClip({ pose: said, 'demi-tour': exit, 'retour-face': pivot }[step], stepTime);
  };
  const shown = () => { const { left, change } = state, k = ease(change), now = act(state); return k === 1 ? now : { ...blendPoses(left(state), now, k), yaw: now.yaw }; };
  // Où en est la phrase. En marchant, elle attend ; au retour, elle est dite.
  const line = () => {
    const { mode, step, stepTime, since } = state, { phrase } = of(mode);
    if (!onRunway()) return ready[mode] ? phrase.at(since) : { turn: 0, index: 0, aim: 0 };
    return phrase.at(step === 'pose' ? stepTime : step === 'aller' ? 0 : phrase.duration);
  };

  // Le pas de départ se choisit pour que l'arrivée tombe juste au bout de la piste.
  const started = (from, z) => {
    if (from.stride !== null) return from;
    // Un départ de la pose se lance peu à peu : ces premiers pas couvrent moins de chemin.
    const { gait, stride, cue } = of(from.mode), launch = from.change < 1 ? (stride / gait.duration) * (HALF / FADE) : 0, left = HALF - (cue + launch - z) / stride, phase = left - Math.floor(left);
    return { ...from, stride: phase * gait.duration, beats: 2 * phase };
  };
  const about = (from, step, stride) => ({ ...from, step, stride, stepTime: 0, heading: from.heading + Math.PI, hurry: false });
  // La marche : on ne la quitte qu'au moment où le pied droit se pose. Au bout, mieux vaut s'arrêter un peu tôt que trop loin.
  const walked = (before, now, z) => {
    const { gait, stride, cue } = of(now.mode), cycle = gait.duration, count = (t) => Math.floor(t / cycle - HALF), landed = count(now.stride) > count(before.stride);
    const due = now.step === 'aller' ? z > cue - stride * EARLY : z < (now.hurry ? cue - stride * HALF : RUNWAY.back + EDGE + stride);
    return landed && due ? { ...now, step: now.step === 'aller' ? 'pose' : 'retour-face', stepTime: now.stride - (count(now.stride) + HALF) * cycle } : now;
  };
  const played = (now) => {
    const { gait, said, exit, pivot, nonstop } = of(now.mode), half = HALF * gait.duration, over = (clip) => now.stepTime - clip.duration;
    if (now.step === 'pose' && over(said) >= 0) return nonstop ? about(now, 'retour', half + over(said)) : { ...now, step: 'demi-tour', stepTime: over(said) };
    if (now.step === 'demi-tour' && over(exit) >= 0) return about(now, 'retour', over(exit));
    return now.step === 'retour-face' && over(pivot) >= 0 ? about(now, 'aller', half + over(pivot)) : now;
  };
  const advance = (from, dt, z) => {
    const before = started(from, z), now = { ...before, stepTime: before.stepTime + dt, stride: before.stride + dt, beats: before.beats + dt / of(before.mode).beat }, next = striding(before) ? walked(before, now, z) : played(now);
    return { ...next, walk: next.step === 'pose' ? 0 : 1 };
  };

  // D'une marche à l'autre, le pas continue ; en pose, la nouvelle phrase prend la suite.
  const joined = (mode) => {
    const { step, stride, yaw } = state, next = of(mode);
    if (striding(state)) return stride === null ? {} : { left: running(), stride: (stride / of(state.mode).gait.duration) * next.gait.duration, hurry: step === 'retour' };
    return { heading: 0, swing: wrap(yaw), back: 0, left: frozen(), step, stepTime: next.nonstop ? 0 : next.phrase.marks[0] };
  };
  const frozen = () => { const pose = shown(); return () => pose; };
  // La marche quittée continue sous la nouvelle, au même moment du pas, le temps de s'effacer.
  const running = () => {
    const { left, change, mode } = state, k = ease(change), { gait } = of(mode);
    return (now) => { const own = sampleClip(gait, (now.stride / of(now.mode).gait.duration) * gait.duration); return k === 1 ? own : blendPoses(left(now), own, k); };
  };

  const change = (mode) => {
    const going = walks(mode, trends), first = going ? 0 : ready[mode]?.phrase.at(0).turn ?? 0;
    // Le geste en cours s'efface, et le corps revient de face par le plus court, compté depuis la première pose.
    const plain = { left: frozen(), step: 'aller', stepTime: 0, stride: null, heading: 0, steer: 0, swing: wrap(state.yaw - first), back: 0, hurry: false };
    state = { ...state, ...(going && onRunway() ? joined(mode) : plain), mode, wanted: null, change: 0, since: 0 };
  };

  return {
    get state() { return state; },
    /** Phrase d'une tendance, et durée d'un de ses temps. */
    phrase: (mode) => of(mode).phrase, beat: (mode) => of(mode).beat,
    /** Choisit un mouvement. Un demi-tour commencé se termine d'abord, puis la nouvelle marche prend la suite. */
    setMode(mode) {
      const later = onRunway() && walks(mode, trends) && turning(state);
      if (mode === state.mode || later) state = { ...state, wanted: later && mode !== state.mode ? mode : null };
      else change(mode);
    },
    /** Reprend du début, ou `since` secondes plus loin dans une phrase en boucle. */
    reset({ since = 0 } = {}) { state = { ...state, ...fresh, since }; },
    update(dt, { x = 0, z = 0 } = {}) {
      if (state.wanted && striding(state)) change(state.wanted);
      const going = onRunway(), next = going ? advance(state, dt, z) : { ...state, walk: 0 };
      const aim = going && striding(next) ? clamp(x * STEER.gain, -STEER.max, STEER.max) * (Math.cos(next.heading) > 0 ? -1 : 1) : 0;
      state = { ...next, clock: state.clock + dt, since: state.since + dt, change: approach(state.change, 1, dt * FADE), back: approach(state.back, 1, dt), steer: approach(state.steer, aim, dt * STEER.rate) };
      const { yaw: own, ...pose } = shown(), said = line(), yaw = state.heading + own + said.turn + state.steer + state.swing * (1 - ease(state.back));
      state = { ...state, yaw };
      // En pose, les pieds posés tiennent encore le corps en place : un contact léger suffit.
      return { pose, yaw, walk: going ? Math.max(state.walk, 0.05) : 0, step: state.step, beat: said.index, aim: said.aim };
    },
  };
}
