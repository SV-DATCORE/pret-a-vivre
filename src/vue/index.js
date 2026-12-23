// La vue de l'atelier : modes d'affichage, repère, touches et historique, posés par-dessus le studio.
import { PARADE } from '../collection.js';
import { createBar, DISPLAY } from './barre.js';
import { createGizmo } from './repere.js';
import { createHistory } from './historique.js';
import { createShading } from './matieres.js';
import { bindKeys } from './raccourcis.js';
import { createTransform } from './transformation.js';
import './vue.css';

const SHOT = { logo: 'logo', exemples: 'exemples', tenue: 'tenue', defile: 'tenue' };

/** @param {{ studio: object, store: object, canvas: HTMLElement, host: HTMLElement, busy: () => boolean, render: object }} options `render` : le rendu réaliste (rendu/index.js) */
export function createView({ studio, store, canvas, host, busy, render }) {
  let mode = 'matiere';
  const { rig } = studio, history = createHistory({ store }), shading = createShading({ studio });
  const coarse = () => matchMedia('(pointer: coarse)').matches, away = () => ['accueil', PARADE].includes(store.get().step);
  const editing = () => { const s = store.get(); return s.step === 'tenue' && s.tab === 'logo' && Boolean(s.logoId); };
  const transform = createTransform({ studio, store, history, onChange: (live) => { document.body.classList.toggle('en-transformation', Boolean(live)); bar.showLive(live, !live ? undefined : { hint: transform.hint(live.mode), touch: coarse(), onConfirm: () => transform.confirm(), onCancel: () => transform.cancel() }); } });
  const setMode = (next) => {
    if (next === mode) return;
    mode = next; document.body.dataset.vue = mode; bar.setMode(mode); render.show(mode === 'rendu');
  };
  const start = (kind) => { if (!editing()) return false; if (mode === 'rendu') setMode('matiere'); return transform.begin(kind); };
  const gizmo = createGizmo({ rig });
  const bar = createBar({ gizmo, history, onMode: setMode, onTransform: (kind) => { start(kind); canvas.focus({ preventScroll: true }); } });
  host.append(bar.root); bar.setMode(mode); document.body.dataset.vue = mode;
  bindKeys({
    active: () => !away() && !busy(), scene: canvas, bar: bar.root, transform,
    actions: {
      annuler: () => { history.undo(); }, retablir: () => { history.redo(); }, vue: ({ view }) => rig.look(view), recadrer: () => rig.to(SHOT[store.get().step]),
      mode: () => { const list = DISPLAY.filter((d) => d.id !== 'rendu' || render.fits(store.get().step)); setMode(list[(list.findIndex((d) => d.id === mode) + 1) % list.length].id); }, transformer: ({ mode: kind }) => start(kind),
    },
  });
  const sync = (state, before) => {
    bar.root.hidden = away(); bar.showTools(editing()); bar.allow('rendu', render.fits(state.step));
    if (transform.live && (!editing() || state.logoId !== before?.logoId)) transform.confirm();
    // Le rendu réaliste montre la tenue portée : il n'existe que là où on la voit.
    // Au grand défilé, ni argile ni fil de fer : la salle éteint et rallume les vraies matières.
    if (state.step !== before?.step && (state.step === PARADE || (mode === 'rendu' && !render.fits(state.step)))) setMode('matiere');
  };
  store.subscribe(sync); sync(store.get());
  return {
    history, transform, setMode, get mode() { return mode; },
    advance(dt) { if (mode === 'rendu') render.advance(dt); else studio.advance(dt); gizmo.update(); },
    render() {
      if (mode === 'rendu') render.render();
      else if (mode === 'matiere') studio.render();
      else shading.render(mode, () => studio.render());
    },
  };
}
