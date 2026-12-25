// Mode « Rendu réaliste » : fige la tenue, lance les rayons, et rend la main dès que la création change.
import { stillOutfit } from '../garment/fige.js';
import { LENS } from '../scene/camera.js';
import { lighting, slabs } from './decor.js';
import { DEFAULTS, densityOf, grainAt, lensOf, levelFor } from './niveaux.js';
import { createSettings } from './reglages.js';
import { freeze } from './scene.js';
import './rendu.css';

const WATCHED = ['design', 'placements', 'logo', 'mannequin', 'silhouette', 'set', 'step', 'animation'], STEPS = ['tenue', 'defile'];
// Secondes : pose immobile avant de figer, caméra immobile avant de calculer, fondu d'arrivée.
const REST = 0.9, STILL = 0.16, FADE = 0.45, FIRST = 3;
// L'amorti de la caméra n'en finit pas : on part dès que son pas est négligeable (CALM), et on ne recommence que si l'écart se voit (MOVED).
const CALM = 1e-5, MOVED = 4e-4;
export const SAY = { charge: 'Allumage des lampes…', pose: 'La pose se fixe…', montage: 'La scène se monte…', compile: 'Les rayons se préparent…', calcul: 'Rendu en cours', fini: 'Rendu terminé', panne: 'Rendu indisponible' };

const painted = () => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); });

/** @param {{ studio: object, store: object, host: HTMLElement, notify: Function, onSave: Function }} options */
export function createRender({ studio, store, host, notify, onSave }) {
  const { rig, renderer, mannequin, timeline, stage } = studio, level = levelFor(), floor = slabs();
  let on = false, phase = 'charge', turn = 0, rest = 0, still = 0, tracer = null, outfit = null, staging = '', seen = null, last = null, compiled = null, veil = 0, settings = { ...DEFAULTS, focal: LENS };
  const lens = () => lensOf(rig.camera.position, mannequin.root.position, settings.blur);
  const light = () => tracer.lights(lighting(stage, settings.light));
  const change = (patch) => { settings = { ...settings, ...patch }; };
  const panel = createSettings({
    settings, onSave: () => onSave({ ...settings, angles: rig.angles }), onBlur: (blur) => { change({ blur }); seen = null; },
    onLight: (angle) => { change({ light: angle }); if (phase === 'calcul') light(); }, onFocal: (focal) => { change({ focal }); if (on) rig.lens(focal); },
  });
  host.append(panel.root);

  const drop = () => { turn += 1; rest = 0; outfit?.dispose(); outfit = null; };
  const restart = () => { drop(); phase = tracer ? 'pose' : 'charge'; if (on && !tracer) load(); };
  const fail = (e) => { console.error(e); phase = 'panne'; notify(renderer.getContext().isContextLost() ? 'La carte graphique s’est arrêtée. Fermez quelques onglets, puis relancez le rendu.' : 'Le rendu réaliste n’est pas disponible sur cet appareil. Les autres affichages fonctionnent.'); };

  // Une préparation ratée se retente la fois suivante.
  const compile = () => (compiled ??= tracer.ready().catch((e) => { compiled = null; throw e; }));

  async function load() {
    try {
      const { createTracer } = await import('./traceur.js'); tracer ??= createTracer({ renderer, level });
      // Les programmes ne dépendent pas de la scène : ils se préparent pendant que la pose se fixe.
      compile().catch(() => {});
      if (on && phase === 'charge') phase = 'pose';
    } catch (e) { if (on) fail(e); }
  }
  // Un montage plus récent annule le précédent : seul le dernier a le droit d'afficher.
  async function build() {
    const mine = ++turn, stale = () => mine !== turn || !on;
    phase = 'montage';
    try {
      await painted(); if (stale()) return;
      studio.revers.reset(); // le rendu montre la création, pas son revers
      stage.rush();
      outfit ??= stillOutfit(studio, store.get());
      staging = stage.staging;
      await tracer.load(freeze({ studio, outfit }), { panorama: stage.panorama, wall: stage.gallery.bay(renderer), floor, fresh: () => !stale() });
      if (stale()) return;
      phase = 'compile'; await compile(); if (stale()) return;
      light(); seen = null; phase = 'calcul';
    } catch (e) { if (!stale()) fail(e); }
  }
  const viewOf = ({ camera }) => [...camera.matrixWorld.elements, ...camera.projectionMatrix.elements];
  // La caméra bouge : image ordinaire, qui répond au doigt. Elle s'arrête : les rayons reprennent.
  function follow(dt) {
    const now = viewOf(rig), far = (from, limit) => !from || now.some((v, i) => Math.abs(v - from[i]) > limit), moved = far(seen, MOVED), calm = !far(last, CALM), { w, h } = studio.size(), ratio = densityOf(w, h, renderer.getPixelRatio(), level.scale);
    last = now; tracer.resize(w * ratio, h * ratio);
    if (moved) { seen = now; still = 0; veil = 0; tracer.aim(rig.camera, lens()); return; }
    still = calm || tracer.samples > 0 ? still + dt : 0;
    if (still < STILL) return;
    if (stage.staging !== staging) { build(); return; }
    try { tracer.work(level.passes); } catch (e) { fail(e); return; }
    if (tracer.samples >= FIRST) veil = Math.min(1, veil + dt / FADE);
  }

  store.subscribe((s, b) => { if (on && WATCHED.some((k) => s[k] !== b[k])) restart(); });
  return {
    fits: (step) => STEPS.includes(step),
    show(next) {
      on = next; panel.root.hidden = !on; document.body.classList.toggle('en-rendu', on);
      rig.steady(on); rig.lens(on ? settings.focal : LENS);
      restart(); if (!on) tracer?.release();
    },
    advance(dt) {
      // Tant que la tenue bouge, l'atelier vit normalement. Ensuite seule la caméra répond.
      if (phase === 'charge' || phase === 'pose' || phase === 'panne') studio.advance(dt);
      else { rig.update(dt, mannequin.root.position); studio.arrange(); }
      // Un corps ou une pièce en cours de chargement arrivera après : on ne fige pas ce qui était porté.
      if (phase === 'pose') { rest = timeline.busy || studio.recasting || studio.fetching ? 0 : rest + dt; if (rest > REST) build(); }
      if (phase === 'calcul') follow(dt);
    },
    render() {
      const live = phase === 'calcul' && veil > 0, { samples = 0 } = tracer ?? {};
      if (veil < 1 || !live) studio.render();
      if (live) tracer.show({ grain: grainAt(samples), veil });
      panel.update(SAY[phase === 'calcul' && samples >= level.passes ? 'fini' : phase], phase === 'calcul' ? samples : 0, level.passes);
    },
    /** Un tournage prend le plateau : la scène de l'écran rend sa mémoire, puis se remonte au retour. */
    pause() { if (on) { restart(); tracer?.release(); } },
    get settings() { return settings; }, get phase() { return phase; }, get tracer() { return tracer; },
  };
}
