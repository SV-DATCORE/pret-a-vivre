// Planches de contrôle du vestiaire : chaque tenue de face, de trois quarts, de profil et de dos.
// node scripts/vestiaire.mjs dossier [adresse] [tenues, séparées par des virgules] [pose : poser, defiler…] [silhouette]
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { TENUES } from './tenues.mjs';

const [dir, base = 'http://localhost:5199/', asked = '', pose = 'poser', silhouette = 'elancee'] = process.argv.slice(2);
const names = asked ? asked.split(',') : Object.keys(TENUES), unknown = names.filter((name) => !TENUES[name]), faults = [];
if (unknown.length) throw new Error(`Tenue inconnue : ${unknown.join(', ')}. Choix : ${Object.keys(TENUES).join(', ')}`);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
page.on('pageerror', (e) => faults.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') faults.push(m.text().slice(0, 300)); });
await page.goto(`${base}#tenue`);
await page.waitForFunction(() => window.studio?.wardrobe.dressed, null, { timeout: 60000 });
if (silhouette !== 'elancee') { await page.evaluate((id) => window.store.dispatch('set', { silhouette: id }), silhouette); await page.waitForFunction(() => !window.studio.recasting); }
for (const name of names) {
  const said = await page.evaluate(async ([patch, pose]) => {
    const { studio, store } = window, wait = (ms) => new Promise((r) => setTimeout(r, ms));
    store.dispatch('setDesign', { port: 'libre', bottom: undefined, toile: 'uni', tissu: 'uni', drap: 'uni', veste: undefined, retouches: undefined, garnitures: undefined, ...patch });
    await Promise.all([studio.tops.open(patch.type), studio.drapes.open(patch.bottom), studio.vestes.open(patch.veste)]);
    for (let k = 0; k < 200 && studio.fetching; k++) await wait(50); // les étoffes arrivent à la demande
    await wait(50);
    studio.wardrobe.settle(); studio.show.direct(pose); studio.show.update(0, false); studio.mannequin.root.updateMatrixWorld(true); studio.wardrobe.reset();
    let cost = 0, top = 0;
    const N = pose === 'poser' ? 60 : 130;
    for (let i = 0; i < N; i++) { studio.show.update(1 / 60, false); studio.mannequin.root.updateMatrixWorld(true); const t = performance.now(); studio.wardrobe.step(1 / 60, studio.stage.floor); cost += performance.now() - t; }
    for (let i = 0; i < 20; i++) { const t = performance.now(); studio.garment.step(1 / 60); top += performance.now() - t; }
    return { cost: cost / N, top: top / 20, points: [studio.garment, studio.wardrobe.lower, studio.wardrobe.jacket].map((g) => g?.cloth.count ?? 0) };
  }, [TENUES[name], pose]);
  const shot = await page.evaluate(async () => {
    const { studio } = window, camera = studio.rig.camera.clone(), root = studio.mannequin.root.position, W = 460, H = 860, sheet = Object.assign(document.createElement('canvas'), { width: W * 4, height: H }), ctx = sheet.getContext('2d');
    const { w, h } = studio.size(), ratio = studio.renderer.getPixelRatio();
    studio.renderer.setPixelRatio(1); studio.renderer.setSize(W, H, false);
    camera.clearViewOffset?.(); camera.aspect = W / H; camera.fov = 22; camera.near = 0.1; camera.updateProjectionMatrix();
    // Le décor s'efface : seuls restent la tenue, le podium et les lumières.
    const worn = [studio.mannequin.root, studio.garment.group, studio.wardrobe.lower?.group, studio.wardrobe.jacket?.group, studio.stage.podium], away = studio.scene.children.filter((o) => o.visible && !o.isLight && !worn.includes(o));
    away.forEach((o) => { o.visible = false; });
    [0, 40, 90, 180].forEach((turn, k) => {
      const a = turn * Math.PI / 180;
      camera.position.set(root.x + Math.sin(a) * 5.2, 1.35, root.z + Math.cos(a) * 5.2); camera.lookAt(root.x, root.y + 0.88, root.z); camera.updateMatrixWorld(true);
      studio.renderer.render(studio.scene, camera); ctx.drawImage(studio.renderer.domElement, k * W, 0);
    });
    away.forEach((o) => { o.visible = true; });
    studio.renderer.setPixelRatio(ratio); studio.renderer.setSize(w, h, false);
    return sheet.toDataURL('image/jpeg', 0.9);
  });
  writeFileSync(`${dir}/${name}.jpg`, Buffer.from(shot.split(',')[1], 'base64'));
  process.stdout.write(`${name} : ${said.cost.toFixed(1)} ms par image, dont ${said.top.toFixed(1)} pour le haut ; points ${said.points.join(' + ')}\n`);
}
await browser.close();
if (faults.length) { process.stdout.write(`${faults.length} défaut(s) : ${[...new Set(faults)].slice(0, 5).join(' | ')}\n`); process.exitCode = 1; }
