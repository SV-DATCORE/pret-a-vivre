// Banc d'essai (développement) : joue une suite d'actions puis s'arrête pour la photo.
import '@fontsource/bagel-fat-one'; import '@fontsource/graduate'; import '@fontsource/yellowtail'; import '@fontsource-variable/archivo';
import { createStore } from './state.js';
import { createStudio } from './studio.js';
const q = new URLSearchParams(location.search), canvas = document.body.appendChild(document.createElement('canvas'));
document.body.style.cssText = 'margin:0;overflow:hidden'; canvas.style.cssText = 'display:block;width:100vw;height:100vh';
await Promise.all(['400 40px "Bagel Fat One"', '400 40px Graduate', '800 40px "Archivo Variable"'].map((f) => document.fonts.load(f, 'Prêt')));
const store = createStore(), log = [];
const studio = await createStudio({ canvas, store, emit: (n, v) => { if (n === 'error') { console.error(v.stack); } if (n !== 'points') log.push(n); } });
window.studio = studio; window.store = store;
studio.resize(innerWidth, innerHeight, 1);
const run = async (s, slow = 0) => { for (let i = 0; i < s * 60; i++) { studio.advance(1 / 60); if (i % 30 === 0) await new Promise((r) => setTimeout(r, slow)); } };
// do=ex:persienne|step:tenue|tenue:tee,rentre|wait:3|set:nuit|anim:defiler|zone:coeur
for (const part of (q.get('do') ?? 'wait:1').split('|')) {
  const [name, value] = part.split(':');
  if (name === 'ex') store.dispatch('applyExample', value);
  if (name === 'step') store.dispatch('set', { step: value });
  if (name === 'set') store.dispatch('set', { set: value });
  if (name === 'anim') store.dispatch('set', { animation: value });
  if (name === 'corps') store.dispatch('set', { mannequin: value });
  if (name === 'silhouette') { store.dispatch('set', { silhouette: value }); await studio.borrow({}, () => {}); }
  if (name === 'tenue') { const [type, port = 'libre'] = value.split(','); store.dispatch('setDesign', { type, port }); }
  if (name === 'design') store.dispatch('setDesign', Object.fromEntries(value.split(',').map((pair) => pair.split('=')))); // design:coupe=ample,motif=carreaux
  if (name === 'zone') studio.rig.to(value);
  if (name === 'nu') { studio.garment.setVisible(false); studio.mannequin.undress(); }
  if (name === 'az') studio.rig.turn(-value / 0.0062, 0);
  if (name === 'zoom') studio.rig.zoom(+value);
  if (name === 'logo') await studio.wardrobe.showLogo();
  if (name === 'play') { const [k, f] = value.split(','); if (f) store.dispatch('setDesign', { finition: f }); studio.replay(); await new Promise((r) => setTimeout(r, 900)); if (k) await run(+k); }
  if (name === 'nom') { const { prepareLogo } = await import('./logo/pipeline.js'); const r = await prepareLogo({ kind: 'texte', text: 'Prêt-à-\nVivre', font: 'Bagel Fat One', color: '#2f57c9' }); studio.hoop.setLogo(r, 'broderie'); }
  if (name === 'rack') await studio.rack.prepare();
  if (name === 'wait') await run(+value);
}
studio.render();
const t0 = performance.now(); for (let i = 0; i < 20; i++) { studio.advance(1 / 60); } const t1 = performance.now(); for (let i = 0; i < 10; i++) studio.render(); studio.renderer.getContext().finish();
document.title = `avance ${((t1 - t0) / 20).toFixed(1)} ms, rendu ${((performance.now() - t1) / 10).toFixed(1)} ms, points ${studio.hoop.stitched}, tri ${studio.renderer.info.render.triangles}, ${log.slice(-6)}`;
window.ready = true;
