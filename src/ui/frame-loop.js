// Boucle d'affichage : avance la scène, dessine les bobines du panneau et adapte la finesse à la machine.
const SLOW = 1 / 34, FAST = 1 / 56, SAMPLE = 50, MAX_STEP = 1 / 20, MIN_RATIO = 0.75, STALL = 0.25, MAX_DROPS = 3;

/**
 * Finesse d'affichage conseillée d'après le temps moyen par image.
 * @param {{ ratio: number, mean: number, max: number }} sample
 * @returns {number}
 */
export function nextRatio({ ratio, mean, max }) {
  if (mean > SLOW) return Math.max(MIN_RATIO, ratio * 0.82);
  if (mean < FAST) return Math.min(max, ratio * 1.12);
  return ratio;
}

/** @param {{ steady?: () => boolean }} options `steady` : faux pendant un montage, où la lenteur ne dit rien de la machine */
export function createFrameLoop({ studio, insets, pickers, drawSpools, steady = () => true }) {
  const best = () => Math.min(window.devicePixelRatio || 1, 2);
  let paused = true, last = 0, sum = 0, frames = 0, ratio = best(), drops = 0, handle = 0;
  const resize = () => studio.resize(innerWidth, innerHeight, ratio);
  const measure = () => studio.rig.setInsets(insets());
  const judge = (dt) => {
    sum += dt; frames += 1;
    if (frames < SAMPLE) return;
    // Après plusieurs baisses, on garde la finesse trouvée : pas d'aller-retour visible.
    const next = nextRatio({ ratio, mean: sum / frames, max: drops >= MAX_DROPS ? ratio : best() });
    sum = 0; frames = 0;
    if (Math.abs(next - ratio) < 0.02) return;
    if (next < ratio) drops += 1;
    ratio = next; resize();
  };
  const frame = (now) => {
    handle = requestAnimationFrame(frame);
    const raw = (now - last) / 1000, dt = Math.min(MAX_STEP, raw);
    last = now;
    if (dt <= 0) return;
    if (raw < STALL && steady()) judge(raw);
    pickers().filter((p) => p.tick(dt)).forEach(drawSpools);
    studio.advance(dt); studio.render();
  };
  addEventListener('resize', () => { if (!paused) resize(); measure(); });
  return {
    measure, get paused() { return paused; }, get ratio() { return ratio; },
    pause() { paused = true; cancelAnimationFrame(handle); },
    resume() { if (!paused) return; paused = false; resize(); last = performance.now(); sum = frames = 0; handle = requestAnimationFrame(frame); },
  };
}
