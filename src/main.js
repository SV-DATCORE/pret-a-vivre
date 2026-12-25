// Point d'entrée : la visite de la maison d'abord, puis l'atelier, monté pendant que le visiteur regarde.
import '@fontsource-variable/archivo';
import '@fontsource/bagel-fat-one/latin-400.css';
import '@fontsource/bagel-fat-one/latin-ext-400.css';
import '@fontsource/graduate/latin-400.css';
import '@fontsource/yellowtail/latin-400.css';
import '@fontsource/yellowtail/latin-ext-400.css';
import './assets/polices/polices.css';
import './style.css';
import './monde/monde.css';
import { LENGTH } from './monde/reveil.js';
import { PARADE } from './collection.js';
import { NAME } from './config.js';
import { once } from './core/once.js';
import { createRenderer } from './core/renderer.js';
import { line } from './core/reprise.js';
import { download as makeFile } from './export/index.js';
import { createRender } from './rendu/index.js';
import { checkFile, prepareLogo } from './logo/pipeline.js';
import { createStore, INITIAL } from './state.js';
import { createStudio } from './studio.js';
import { DELIVERED } from './studio/montage.js';
import { createStock } from './studio/stock.js';
import { createFilm } from './ui/film.js';
import { createFrameLoop } from './ui/frame-loop.js';
import { createHold } from './ui/tenir.js';
import { createExamplesPanel } from './ui/panels/examples.js';
import { createLogoPanel } from './ui/panels/logo.js';
import { createOutfitPanel } from './ui/panels/outfit.js';
import { createShowPanel } from './ui/panels/show.js';
import { bindPointer } from './ui/pointer.js';
import { createProgramme } from './ui/programme.js';
import { createShell, HOOP, isMobile, STEPS } from './ui/shell.js';
import { createSound } from './ui/sound.js';
import { createSpoolPicker, createSpoolRenderer } from './ui/spools.js';
import { createTheatre } from './ui/theatre.js';
import { createWindowMode } from './ui/window-mode.js';
import { wordsFor } from './ui/panels/garder.js';
import { sendLink } from './vestiaire/envoi.js';
import { files } from './vestiaire/fichiers.js';
import { codec } from './vestiaire/coupe-fichiers.js';
import { createCuts } from './vestiaire/coupes.js';
import { createVestiaire } from './vestiaire/index.js';
import { addressFor, codeIn } from './vestiaire/lien.js';
import { createMemory } from './vestiaire/memoire.js';
import { takePortrait } from './vestiaire/portrait.js';
import { createView } from './vue/index.js';

const HOUSE = ['100 80px "Big Shoulders Display Variable"', '200 30px "Playwrite FR Trad"', '500 16px "Archivo Variable"'];
const FACES = ['400 40px "Bagel Fat One"', '400 40px Graduate', '400 40px Yellowtail', '800 40px "Archivo Variable"'];
const ACCEPT = '.png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml';
const HOUSE_PARTS = { code: 0.6, lettres: 0.75, visite: 0.85 }; // part de la maison déjà là quand ce fichier s'exécute, quand ses caractères sont arrivés, puis quand la visite l'est
const HOME = 'accueil', OVERTURE = LENGTH * 1000, PATIENCE = 1500, SETTLED = 2500; // SETTLED : l'atelier est à l'écran, le reste de ses fichiers peut venir
const CODE_TRIES = 4; // certains navigateurs gardent l'échec d'un fichier de code : insister ne servirait qu'à faire attendre
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, mobile = isMobile();
const store = createStore({ ...INITIAL, window: mobile, sound: true }), sound = createSound(), known = (step) => step === PARADE || step === HOOP || STEPS.some((s) => s.id === step);
const memory = createMemory(), cuts = createCuts({ memory: memory.cuts, codec });
const vestiaire = createVestiaire({ store, memory, cuts, prepare: prepareLogo, files, photo: () => takePortrait(house.studio), warn: (message) => shell.notify(message), report: (e) => console.warn('Carnet :', e) });
const share = { address: async (id, version) => addressFor(await vestiaire.link(id, version), location), send: (url) => sendLink(url, { phone: isMobile() }) };
const picker = Object.assign(document.createElement('input'), { type: 'file', accept: ACCEPT });
const shell = createShell({ store, go: (step) => go(step) });
// D'où l'on est entré au grand défilé : on y revient en le quittant. De la visite, on arrive devant le portant.
let foyer = 'exemples';
const programme = createProgramme({
  root: document.getElementById('atelier'), onJump: (index) => house.studio?.goToPassage(index), onQuit: () => go(foyer),
  onTry: (id) => { store.dispatch('applyExample', id); go('tenue'); },
});
const atHome = () => store.get().step === HOME;
// Une police perdue en route se remplace : elle ne ferme pas la maison.
const loadFaces = (faces) => Promise.all(faces.map((f) => document.fonts.load(f, 'Prêt à vivre 0123').catch((e) => console.error(e))));
// Pendant la fabrication d'un fichier, la scène est prêtée : rien ne doit changer l'état.
const filming = () => shell.dialog.open;
// La table lumineuse taille une tenue : on regarde.
const cutting = () => Boolean(house.studio?.lumineuse?.playing);
// Pendant qu'on taille un dessin, la scène attend derrière la table.
const busy = () => filming() || Boolean(house.table?.opened) || Boolean(house.cloth?.opened) || Boolean(house.carnet?.opened) || Boolean(house.patron?.opened) || house.held || cutting();
const addressOf = (step) => (step === HOME ? location.pathname + location.search : `#${step}`);

const panels = {}, house = { entrance: null, studio: null, table: null, carnet: null, patron: null, legende: null, building: false, urgent: false, held: false };
// Les fichiers de l'atelier : le rideau suit ce qui est vraiment arrivé. Une fois l'atelier monté, ce qui arrive encore ne regarde plus le rideau.
const stock = createStock({ onProgress: (share) => { if (!house.studio) shell.progress(share * DELIVERED); } });
line.listen((cut) => shell.cut(cut, !atHome()));
const renderer = openRenderer(), theatre = renderer && createTheatre({ renderer, home: atHome });
let turns = 0, target = HOME, drawSpools = () => {};
const loop = theatre && createFrameLoop({
  studio: theatre, insets: () => (cutting() ? house.legende.insets() : shell.insets(store.get().step)), pickers: () => panels[store.get().step]?.spools ?? [], drawSpools: (p) => drawSpools(p), steady: () => !house.building && house.view?.mode !== 'rendu' && !(atHome() && house.entrance?.waking),
});

function openRenderer() { try { return createRenderer(shell.canvas); } catch (e) { console.error(e); return null; } }

// Entre deux étapes du montage, on laisse une image passer ; on attend même que la caméra soit posée, sauf si l'atelier est demandé.
const breathe = async () => { do { await new Promise((r) => setTimeout(r, house.urgent ? 0 : 34)); } while (!house.urgent && !document.hidden && atHome() && house.entrance && !house.entrance.still); };

const openEntrance = once(async () => {
  const { createEntrance } = await line.insist(() => import('./monde/entree.js'), CODE_TRIES); shell.progress(HOUSE_PARTS.visite);
  const entrance = await createEntrance({ renderer, canvas: shell.canvas, root: document.getElementById(HOME), name: NAME, small: mobile, calm, active: () => atHome() && !filming(), play: sound.play });
  theatre.setEntrance(entrance); house.entrance = entrance;
});
const openStudio = once(async () => {
  house.building = true;
  stock.order(store.get().design); // avant tout le reste : c'est lui qu'on attend le plus
  try { await loadFaces(FACES); await mountStudio(); } finally { house.building = false; }
});

/** Change d'étape. Le rideau tombe si la scène demandée n'est pas encore prête ; un éclair relie la visite et l'atelier. */
async function go(step) {
  if (step === target) { if (step === HOME && atHome()) house.entrance?.voyage.go(0); return; }
  // Revenir à l'étape affichée annule le trajet en cours, comme n'importe quelle nouvelle demande.
  target = step;
  const turn = ++turns, home = step === HOME, crossing = home !== atHome();
  try {
    if (!(home ? house.entrance : house.studio)) shell.close();
    if (!home) house.urgent = true;
    await (home ? openEntrance() : openStudio());
    if (turn !== turns) return;
    if (crossing && !calm) await shell.veil(true);
    if (turn !== turns) return;
    store.dispatch('set', { step });
    if (home) { house.entrance.voyage.go(0); house.entrance.wake(); }
    shell.open(); shell.veil(false);
    if (!home) setTimeout(() => house.studio.finish().catch((e) => console.error(e)), SETTLED);
  } catch (e) { if (turn === turns) { target = store.get().step; fail(e); } }
}

// Logo importé : vérifié et préparé d'abord, montré ensuite.
// Leur adresse vit autant que la page : « Annuler » peut ramener un logo d'il y a dix essais.
let imports = 0;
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
  go(HOOP);
}

// La table lumineuse se charge pendant que le visiteur choisit son dessin. Sans elle, la tenue se tisse comme les autres.
const openLight = once(async () => {
  const [{ createLumineuse }, { createLegende }] = await Promise.all([import('./lumineuse/scene.js'), import('./lumineuse/legende.js')]);
  house.legende ??= createLegende({ root: document.getElementById('atelier'), onSkip: () => house.studio.lumineuse?.stop() });
  await house.studio.light(createLumineuse);
});
/** Une phrase de la scène, ou `null` quand elle est finie. */
function narrate(mot) {
  const held = document.activeElement ?? document.body;
  if (mot) house.view.setMode('matiere');
  house.legende.say(mot); loop.measure();
  if (!mot) keepFocus(held);
}
// Table de coupe : chargée à la première demande, comme les toiles qu'elle retaille.
const openTable = once(async () => {
  const { createTable } = await import('./dessin/table.js');
  house.table = createTable({
    host: document.body, studio: house.studio, small: mobile, onOpen: () => loop.pause(), onClose: () => loop.resume(),
    onWorn: async (done) => { store.dispatch('set', { tab: 'couleurs' }); house.studio.rig.to('tenue'); if ([null, document.body].includes(document.activeElement)) focusTitle(); else keepFocus(document.activeElement); await done; if (store.get().step === 'tenue') shell.notify('Votre dessin est sur le mannequin. Changez ses couleurs, sa matière et sa griffe.'); },
  });
});
/** Ouvre la table de coupe dans l'atelier, avec le dessin s'il est déjà choisi, ou celui d'une tenue à retoucher. @param {File|null} [file] @param {string|null} [type] */
async function draw(file = null, type = null) {
  if (busy()) return;
  try {
    await go('tenue');
    if (!house.studio || store.get().step !== 'tenue') return;
    if (!calm) openLight().catch((e) => console.error(e)); // une lumière qui n'a pas pu venir se retente à chaque dessin
    await openTable();
    const kept = type && house.studio.imported.kept(type);
    house.table.open(file, kept && { type, recette: kept.recette });
  } catch (e) { console.error(e); shell.notify('La table de coupe n’a pas pu s’ouvrir. Vérifiez votre connexion, puis réessayez.'); }
}
// Le carnet de créations : son cahier et ses pages se chargent quand on l'ouvre.
const openBook = once(async () => {
  const { createCarnet } = await import('./carnet/index.js');
  house.carnet = createCarnet({
    host: document.body, vestiaire, share, calm, play: sound.play, notify: shell.notify, onOpen: () => loop.pause(), onClose: () => loop.resume(),
    onWorn: (words) => go('tenue').then(() => { if (words) shell.notify(words); }),
    onCompare: async (id, version) => { await go('tenue'); store.dispatch('set', { tab: 'etabli', outil: 'versions' }); await panels.tenue.compare(id, version).catch((e) => { console.error(e); shell.notify(e.message); }); },
  });
});
const carnet = {
  /** Ouvre le carnet, à la page d'une création si on la nomme. @param {string} [id] @param {string} [version] */
  async open(id, version) {
    if (busy()) return;
    try { await openBook(); if (!busy()) house.carnet.open(id, version); } catch (e) { console.error(e); shell.notify('Le carnet n’a pas pu s’ouvrir. Vérifiez votre connexion, puis réessayez.'); }
  },
};
// La planche à tissus : chargée au premier coupon. `piece` : ce qu'on y coupe (haut, bas ou veste).
const openPlank = once(async () => {
  const { createPlank } = await import('./coupon/planche.js');
  house.cloth = createPlank({
    host: document.body, onOpen: () => loop.pause(), onClose: () => loop.resume(),
    onCut: (cloth, piece) => {
      const { sur = [] } = store.get().design.coupon ?? {};
      store.dispatch('setCoupon', { ...cloth, sur: piece ? [...sur, piece] : sur }); store.dispatch('set', { tab: 'tissus' });
      house.studio.rig.to('tenue'); shell.notify('Votre tissu est coupé. Réglez la taille de son motif, ou coupez-y d’autres pièces.');
    },
  });
});
const cloth = {
  /** Ouvre la planche, avec la photo si elle est déjà choisie. @param {'haut'|'bas'|'veste'} piece @param {File|null} [file] @param {boolean} [fresh] une autre photo que celle qui y est encore */
  async open(piece, file = null, fresh = false) {
    if (busy()) return;
    try {
      await go('tenue');
      if (!house.studio || store.get().step !== 'tenue') return;
      await openPlank(); house.cloth.open(piece, file, fresh);
    } catch (e) { console.error(e); shell.notify('La planche à tissus n’a pas pu s’ouvrir. Vérifiez votre connexion, puis réessayez.'); }
  },
  /** La photo du tissu porté est-elle encore là, pour la recadrer ? @param {string} id */
  holds: (id) => Boolean(id) && house.cloth?.cut === id,
};
// Devant le tambour, une image déposée est une griffe. Ailleurs, on demande.
const askUse = once(async () => (await import('./dessin/choix.js')).createChoice(document.body));
async function drop(file) {
  if (!file || filming() || house.patron?.opened) return;
  if (house.table?.opened) { house.table.open(file); return; }
  if (house.cloth?.opened) { house.cloth.open(null, file); return; }
  house.carnet?.close();
  if (store.get().step === HOOP) { useFile(file); return; }
  const use = await askUse().then((ask) => ask(file)).catch((e) => { console.error(e); return null; });
  if (use === 'tenue') draw(file); else if (use === 'tissu') cloth.open('haut', file); else if (use === 'griffe') useFile(file);
}

// Une création reçue par un lien se porte aussitôt, et s'avance sur la piste.
async function receive(code) {
  history.replaceState(null, '', addressOf(store.get().step));
  try {
    const undoable = Boolean(house.studio), fate = await vestiaire.receive(code);
    store.dispatch('set', { animation: calm ? 'poser' : 'defiler' });
    await go('defile');
    shell.notify(`Voici la création qu’on vous envoie. Elle est à vous : changez ce que vous voulez. ${wordsFor(fate, undoable)}`.trim());
    return true;
  } catch (e) { shell.notify(e.message); return false; }
}
// La création de la dernière visite est déjà sur le mannequin : on le dit une fois, en entrant dans l'atelier.
function welcome() {
  const leave = store.subscribe((s) => { if (s.step === HOME) return; leave(); if (s.step !== PARADE) shell.notify('Votre création est restée comme vous l’aviez laissée.'); });
}

function bindFiles() {
  picker.addEventListener('change', () => { const [file] = picker.files; useFile(file).finally(() => { picker.value = ''; }); });
  addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('depot'); });
  addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('depot'); });
  addEventListener('drop', (e) => { e.preventDefault(); document.body.classList.remove('depot'); drop(e.dataTransfer.files[0]); });
  document.querySelectorAll('[data-dessin]').forEach((b) => b.addEventListener('click', () => draw()));
}

// Chaque étape a son adresse : les boutons Précédent et Suivant du navigateur fonctionnent.
function bindHistory() {
  store.subscribe((s, b) => {
    if (s.step !== b.step && (location.hash.slice(1) || HOME) !== s.step) history.pushState(null, '', addressOf(s.step));
  });
  addEventListener('popstate', () => { house.table?.close(); house.cloth?.close(); house.carnet?.close(); house.patron?.close(); if (filming()) { history.pushState(null, '', addressOf(store.get().step)); return; } const step = location.hash.slice(1), code = codeIn(location.hash); if (code !== null) { receive(code); return; } go(known(step) ? step : HOME); });
}

// Le patron à coudre : ses calculs et sa fenêtre se chargent quand on le demande.
const openPattern = once(async () => {
  const { createPatron } = await import('./patron/atelier.js');
  house.patron = createPatron({ host: document.body, studio: house.studio, store, play: sound.play, onOpen: () => loop.pause(), onClose: () => loop.resume() });
});
async function pattern(look, title = vestiaire.current.page?.name) {
  if (busy()) return;
  try { await openPattern(); if (!busy()) await house.patron.open({ look, title }); } catch (e) { console.error(e); shell.notify('Le patron n’a pas pu s’ouvrir. Vérifiez votre connexion, puis réessayez.'); }
}

function createDownloader(studio, onStart) {
  const film = createFilm(shell.dialog);
  return async ({ format, look = null, title, options }) => {
    if (house.patron?.opened) { shell.notify('Un instant : la tenue se remet en place. Rouvrez le patron ensuite.'); return; }
    if (loop.paused) return;
    if (format === 'patron') { onStart(); await pattern(look, title); return; }
    loop.pause(); onStart();
    const signal = film.open(format);
    try {
      const { name } = await makeFile({ studio, store, format, look, title: title ?? NAME, options, signal, recorder: (clock) => sound.record(clock), onProgress: film.progress });
      sound.play('fin'); shell.notify(`Fichier enregistré : ${name}`);
    } catch (e) {
      if (e.name !== 'AbortError') shell.notify(e.message || 'Le fichier n’a pas pu être fabriqué. Réessayez.');
    } finally { film.close(); loop.resume(); }
  };
}

// Si le bouton actif vient de disparaître, le clavier et le lecteur d'écran repartent du titre.
function keepFocus(held) {
  if (held === document.body || (held.isConnected && !held.closest('[inert]') && held.checkVisibility({ visibilityProperty: true }))) return;
  focusTitle();
}
function focusTitle() {
  const title = document.querySelector(shell.panel.hidden ? ':is(#accueil, #programme):not([hidden]) :is(h1, .affiche h2)' : '#panneau h2');
  (title ?? shell.canvas).focus({ preventScroll: true });
}

// L'atelier : scène, panneaux et réglages, reliés à l'état une fois montés.
async function mountStudio() {
  const hooks = { table: narrate, arrived: () => panels.tenue?.update(store.get(), store.get()), progress: shell.progress, logo: (v) => panels.logo?.onLogo(v), points: () => sound.play('point'), sound: (name) => sound.play(name), error: (e) => shell.notify(e.message), passage: (p) => { programme.update(p); shell.update(shown(store.get()), windowMode.camera); }, dressed: () => { const { design, logoId } = store.get(); if (!logoId) store.dispatch('selectLogo', design.zones[0] ?? null); } };
  const studio = await createStudio({ canvas: shell.canvas, renderer, stock, store, calm, cuts, pause: breathe, emit: (name, value) => hooks[name]?.(value) });
  const windowMode = createWindowMode({
    rig: studio.rig, canvas: shell.canvas, onChange: () => syncWindow(),
    onLost: () => { syncWindow(); shell.notify(isMobile() ? 'La caméra s’est arrêtée. L’effet fenêtre continue avec l’inclinaison.' : 'La caméra s’est arrêtée. L’effet fenêtre continue avec la souris.'); },
  });
  // Pendant le grand défilé, la couleur de l'interface suit la salle du passage.
  const shown = (state) => ({ ...state, set: studio.decor });
  const syncWindow = () => { shell.update(shown(store.get()), windowMode.camera); panels.defile?.update(store.get()); };
  const context = { store, studio, go, vestiaire, share, carnet, windowMode, download: createDownloader(studio, () => render.pause()), notify: shell.notify, pickFile: () => picker.click(), draw, cloth, spoolPicker: createSpoolPicker, view: () => house.view, hold: createHold({ loop, house }), idle: () => loop.paused, photo: () => takePortrait(studio) };
  await breathe();
  Object.assign(panels, { logo: createLogoPanel(context), tenue: createOutfitPanel(context), defile: createShowPanel(context), exemples: createExamplesPanel(context) });
  drawSpools = createSpoolRenderer(studio);
  const render = createRender({ studio, store, host: document.body, notify: shell.notify, onSave: (options) => context.download({ format: 'rendu', options }) });
  const view = createView({ studio, store, canvas: shell.canvas, host: document.body, busy, render });
  connect({ studio, windowMode, syncWindow, view, shown });
  theatre.setStudio({ rig: studio.rig, resize: studio.resize, advance: view.advance, render: view.render });
  Object.assign(house, { studio, windowMode, view });
  if (import.meta.env.DEV) Object.assign(window, { studio, windowMode, view, rendu: render });
}

function connect({ studio, windowMode, syncWindow, view, shown }) {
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
    const held = document.activeElement ?? document.body, moved = state.step !== before?.step, away = state.step === HOME;
    if (moved) { if (state.step === PARADE) foyer = !before || before.step === HOME ? 'exemples' : before.step; programme.show(state.step === PARADE); }
    shell.update(shown(state), windowMode.camera);
    // L'effet fenêtre ne concerne que l'atelier.
    const windowed = state.window && !away, was = Boolean(before?.window) && before.step !== HOME;
    if (windowed !== was) { if (windowed) windowMode.start(); else windowMode.stop(); }
    // Sur grand écran, le bouton de la caméra n'existe que sur le défilé : elle s'éteint avec lui.
    if (moved && (away || (before?.step === 'defile' && !isMobile()))) windowMode.stopCamera();
    shell.showPanel(panels[state.step], moved);
    Object.values(panels).forEach((p) => p.update(state, before));
    if (moved) { loop.measure(); if (before) keepFocus(held); }
  };
  store.subscribe(show); show(store.get());
  bindPointer({ canvas: shell.canvas, studio, store, view, onExample: (id) => panels.exemples.select(id), onPlace: panels.tenue.place });
}

// Son, fichiers et adresses servent dès l'accueil, avant que l'atelier soit monté.
function bindHouse() {
  bindHistory(); bindFiles();
  store.subscribe((s, b) => { if (!house.studio) shell.update(s); if (s.sound !== b.sound) sound.setOn(s.sound); });
  shell.update(store.get());
  addEventListener('pagehide', vestiaire.flush);
  document.addEventListener('visibilitychange', () => { if (document.hidden) vestiaire.flush(); });
  if (navigator.userActivation?.hasBeenActive) sound.wake();
  ['pointerdown', 'touchstart', 'click', 'keydown'].forEach((type) => addEventListener(type, () => sound.wake(), { capture: true }));
  document.addEventListener('click', (e) => { if (e.target.closest('button, label')) sound.play('clic'); });
}

const fail = (e) => { console.error(e); shell.fail(/webgl/i.test(e.message)
  ? 'La 3D est désactivée sur ce navigateur. Activez l’accélération matérielle ou essayez un autre navigateur.'
  : `L’atelier n’a pas pu ouvrir. Rechargez la page. (${e.message})`); };

async function start() {
  if (!renderer) throw new Error('WebGL indisponible');
  const asked = location.hash.slice(1), code = codeIn(location.hash);
  bindHouse();
  // Une mémoire qui ne répond pas ne doit retenir personne à la porte.
  const awake = vestiaire.wake(), back = Promise.race([awake, new Promise((r) => setTimeout(r, PATIENCE, false))]);
  const direct = code !== null || known(asked), arrived = (part) => { if (!direct) shell.progress(part); }; // vers l'atelier, le fil suit ses fichiers à lui
  arrived(HOUSE_PARTS.code);
  await loadFaces(HOUSE); arrived(HOUSE_PARTS.lettres);
  const returning = await back;
  loop.resume();
  if (returning && code === null) welcome();
  if (import.meta.env.DEV) Object.assign(window, { store, loop, makeFile, sound, house, vestiaire });
  if (code !== null && await receive(code)) { /* la création reçue ouvre l'atelier */ }
  else if (known(asked)) await go(asked);
  else {
    await openEntrance();
    shell.open(); house.entrance.wake();
    // Le réveil d'abord ; les fichiers de l'atelier arrivent pendant ce temps, et l'atelier se monte ensuite, en coulisses.
    stock.order(store.get().design);
    setTimeout(() => openStudio().catch((e) => console.error(e)), calm ? 0 : OVERTURE);
  }
  document.body.dataset.ready = 'true';
}

start().catch(fail);
