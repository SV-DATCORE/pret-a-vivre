// Point d'entrée : relie l'état, le studio 3D, l'interface, le son et les téléchargements.
import '@fontsource-variable/archivo';
import '@fontsource/bagel-fat-one/latin-400.css';
import '@fontsource/bagel-fat-one/latin-ext-400.css';
import '@fontsource/graduate/latin-400.css';
import '@fontsource/yellowtail/latin-400.css';
import '@fontsource/yellowtail/latin-ext-400.css';
import './style.css';
import { NAME } from './config.js';
import { download as makeFile } from './export/index.js';
import { checkFile, prepareLogo } from './logo/pipeline.js';
import { createStore, INITIAL } from './state.js';
import { createStudio } from './studio.js';
import { createFilm } from './ui/film.js';
import { createFrameLoop } from './ui/frame-loop.js';
import { createExamplesPanel } from './ui/panels/examples.js';
import { createLogoPanel } from './ui/panels/logo.js';
import { createOutfitPanel } from './ui/panels/outfit.js';
import { createShowPanel } from './ui/panels/show.js';
import { bindPointer } from './ui/pointer.js';
import { createShell, isMobile, STEPS } from './ui/shell.js';
import { createSound } from './ui/sound.js';
import { createSpoolPicker, createSpoolRenderer } from './ui/spools.js';
import { createWindowMode } from './ui/window-mode.js';

const FACES = ['400 40px "Bagel Fat One"', '400 40px Graduate', '400 40px Yellowtail', '800 40px "Archivo Variable"', '500 16px "Archivo Variable"'];
const ACCEPT = '.png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, mobile = isMobile();
const store = createStore({ ...INITIAL, window: mobile, sound: true }), sound = createSound(), known = (step) => STEPS.some((s) => s.id === step);
const go = (step) => store.dispatch('set', { step });
const picker = Object.assign(document.createElement('input'), { type: 'file', accept: ACCEPT });
const shell = createShell({ store, go, pickFile: () => picker.click() });
// Pendant la fabrication d'un fichier, la scène est prêtée : rien ne doit changer l'état.
const filming = () => shell.dialog.open;
const addressOf = (step) => (step === 'accueil' ? location.pathname + location.search : `#${step}`);

// Logo importé : vérifié et préparé d'abord, montré ensuite.
let current = null, imports = 0;
async function useFile(file) {
  if (!file || filming()) return;
  let blob = null, src = null;
  try { blob = checkFile(file); } catch (e) { shell.notify(e.message); return; }
  const mine = ++imports, logo = () => ({ kind: 'fichier', src, vector: blob.type === 'image/svg+xml' });
  try {
    src = URL.createObjectURL(blob);
    await prepareLogo(logo());
  } catch (e) {
    if (src) URL.revokeObjectURL(src);
    if (mine === imports) shell.notify(e.message);
    return;
  }
  // Un fichier plus récent a été choisi entre-temps, ou un tournage a commencé.
  if (mine !== imports || filming()) { URL.revokeObjectURL(src); return; }
  store.dispatch('set', { logo: logo() });
  if (current) URL.revokeObjectURL(current);
  current = src;
  go('logo');
}

function bindFiles() {
  picker.addEventListener('change', () => { const [file] = picker.files; useFile(file).finally(() => { picker.value = ''; }); });
  addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('depot'); });
  addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('depot'); });
  addEventListener('drop', (e) => { e.preventDefault(); document.body.classList.remove('depot'); useFile(e.dataTransfer.files[0]); });
}

// Chaque étape a son adresse : les boutons Précédent et Suivant du navigateur fonctionnent.
function bindHistory() {
  store.subscribe((s, b) => {
    if (s.step !== b.step && (location.hash.slice(1) || 'accueil') !== s.step) history.pushState(null, '', addressOf(s.step));
  });
  addEventListener('popstate', () => { if (filming()) { history.pushState(null, '', addressOf(store.get().step)); return; } const step = location.hash.slice(1); go(known(step) ? step : 'accueil'); });
}

// Le nom de la maison se brode pendant que le visiteur lit l'accueil.
async function playIntro(studio) {
  const art = await prepareLogo({ kind: 'texte', text: NAME.replace(/-(?=[^-]*$)/, '-\n'), font: 'Bagel Fat One', color: '#2f57c9' });
  if (store.get().step !== 'accueil') return;
  studio.hoop.setLogo(art, 'broderie');
  if (!calm) await studio.hoop.play('broderie');
}

function createDownloader(studio, loop) {
  const film = createFilm(shell.dialog);
  return async ({ format, look = null, title = NAME }) => {
    if (loop.paused) return;
    loop.pause();
    const signal = film.open(format);
    try {
      const { name } = await makeFile({ studio, store, format, look, title, signal, recorder: (clock) => sound.record(clock), onProgress: film.progress });
      sound.play('fin'); shell.notify(`Fichier enregistré : ${name}`);
    } catch (e) {
      if (e.name !== 'AbortError') shell.notify(e.message || 'Le fichier n’a pas pu être fabriqué. Réessayez.');
    } finally { film.close(); loop.resume(); }
  };
}

// Si le bouton actif vient de disparaître, le clavier et le lecteur d'écran repartent du titre.
function keepFocus(held) {
  if (held === document.body || (held.isConnected && !held.closest('[hidden]'))) return;
  const title = document.querySelector(shell.panel.hidden ? '#accueil:not([hidden]) h1' : '#panneau h2');
  (title ?? shell.canvas).focus({ preventScroll: true });
}

function connect({ studio, loop, panels, windowMode }) {
  const syncWindow = () => { shell.update(store.get(), windowMode.camera); panels.defile?.update(store.get()); };
  shell.bind({
    onLayout: () => loop.measure(),
    onCamera: async (btn) => {
      btn.disabled = true;
      try {
        if (windowMode.camera) windowMode.stopCamera();
        else { if (!store.get().window) store.dispatch('set', { window: true }); await windowMode.startCamera(); }
      } catch (e) { shell.notify(e.message); }
      btn.disabled = false; syncWindow();
    },
  });
  const show = (state, before) => {
    const held = document.activeElement ?? document.body, moved = state.step !== before?.step;
    shell.update(state, windowMode.camera);
    if (state.window !== Boolean(before?.window)) { if (state.window) windowMode.start(); else windowMode.stop(); }
    // Sur grand écran, le bouton de la caméra n'existe que sur le défilé : elle s'éteint avec lui.
    if (moved && before?.step === 'defile' && !isMobile()) windowMode.stopCamera();
    shell.showPanel(panels[state.step], moved);
    Object.values(panels).forEach((p) => p.update(state, before));
    if (moved) { loop.measure(); if (before) keepFocus(held); }
    if (state.sound !== before?.sound) sound.setOn(state.sound);
  };
  store.subscribe(show); show(store.get());
  bindPointer({ canvas: shell.canvas, studio, store, onExample: (id) => panels.exemples.select(id), onPlace: panels.tenue.place });
  bindHistory(); bindFiles();
  if (store.get().sound && navigator.userActivation?.hasBeenActive) sound.wake();
  ['pointerdown', 'touchstart', 'click', 'keydown'].forEach((type) => addEventListener(type, () => sound.wake(), { capture: true }));
  document.addEventListener('click', (e) => { if (e.target.closest('button, label')) sound.play('clic'); });
}

async function start() {
  await Promise.all(FACES.map((f) => document.fonts.load(f, 'Prêt à vivre 0123')));
  const panels = {};
  const hooks = { progress: shell.progress, logo: (v) => panels.logo?.onLogo(v), points: () => sound.play('point'), sound: (name) => sound.play(name), error: (e) => shell.notify(e.message), dressed: () => { const { design, logoId } = store.get(); if (!logoId) store.dispatch('selectLogo', design.zones[0] ?? null); } };
  const studio = await createStudio({ canvas: shell.canvas, store, calm, emit: (name, value) => hooks[name]?.(value) });
  const syncCamera = () => { shell.update(store.get(), windowMode.camera); panels.defile?.update(store.get()); };
  const windowMode = createWindowMode({
    rig: studio.rig, canvas: shell.canvas, onChange: syncCamera,
    onLost: () => { syncCamera(); shell.notify(isMobile() ? 'La caméra s’est arrêtée. L’effet fenêtre continue avec l’inclinaison.' : 'La caméra s’est arrêtée. L’effet fenêtre continue avec la souris.'); },
  });
  const loop = createFrameLoop({ studio, insets: () => shell.insets(store.get().step), pickers: () => panels[store.get().step]?.spools ?? [], drawSpools: createSpoolRenderer(studio) });
  const context = { store, studio, go, windowMode, download: createDownloader(studio, loop), notify: shell.notify, pickFile: () => picker.click(), spoolPicker: createSpoolPicker };
  Object.assign(panels, { logo: createLogoPanel(context), tenue: createOutfitPanel(context), defile: createShowPanel(context), exemples: createExamplesPanel(context) });
  connect({ studio, loop, panels, windowMode });
  loop.measure(); loop.resume(); shell.open();
  if (mobile) windowMode.startCamera().catch(() => {});
  const asked = location.hash.slice(1);
  if (known(asked)) go(asked); else playIntro(studio).catch((e) => shell.notify(e.message));
  if (import.meta.env.DEV) Object.assign(window, { studio, store, loop, makeFile, sound, windowMode });
  document.body.dataset.ready = 'true';
}

start().catch((e) => shell.fail(/webgl/i.test(e.message)
  ? 'La 3D est désactivée sur ce navigateur. Activez l’accélération matérielle ou essayez un autre navigateur.'
  : `L’atelier n’a pas pu ouvrir. Rechargez la page. (${e.message})`));
