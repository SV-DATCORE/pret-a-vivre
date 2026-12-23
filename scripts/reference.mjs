// Fige l'état des cinq hauts (tissu simulé et images) pour comparer avant et après : node scripts/reference.mjs dossier [adresse]
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const [dir, base = 'http://localhost:5199/'] = process.argv.slice(2);
const TYPES = ['chemise', 'tee', 'polo', 'maillot', 'tunique'], PORTS = ['libre', 'rentre'], COUPES = ['droite', 'cintree', 'ample'];
const VIEWS = { face: 0, profil: 90, dos: 180 };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const faults = [];

async function record(type) {
  const page = await browser.newPage({ viewport: { width: 700, height: 900 } });
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && faults.push(`${type} ${m.type()} ${m.text().slice(0, 300)}`));
  page.on('pageerror', (e) => faults.push(`${type} ERREUR ${e.message}`));
  await page.goto(`${base}banc.html?do=step:tenue|wait:3`);
  await page.waitForFunction('window.ready', null, { timeout: 120000 });
  for (const port of PORTS) for (const coupe of COUPES) {
    const pos = await page.evaluate(({ type, port, coupe }) => {
      const run = (s) => { for (let i = 0; i < s * 60; i++) window.studio.advance(1 / 60); };
      window.store.dispatch('setDesign', { type, port, coupe, bottom: 'trousers', zones: [], motif: 'uni' });
      run(1.5);
      const { pos } = window.studio.garment.cloth, bytes = new Uint8Array(pos.buffer, pos.byteOffset, pos.byteLength);
      let text = '';
      for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
      return btoa(text);
    }, { type, port, coupe });
    await writeFile(`${dir}/${type}-${port}-${coupe}.f32`, Buffer.from(pos, 'base64'));
    if (coupe !== 'droite') continue;
    for (const [view, degrees] of Object.entries(VIEWS)) {
      await page.evaluate((a) => {
        window.studio.rig.turn(-a / 0.0062 * Math.PI / 180, 0);
        for (let i = 0; i < 60; i++) window.studio.advance(1 / 60);
        window.studio.render();
      }, degrees);
      await page.screenshot({ path: `${dir}/${type}-${port}-${view}.png` });
      await page.evaluate((a) => { window.studio.rig.turn(a / 0.0062 * Math.PI / 180, 0); }, degrees);
    }
  }
  await page.close();
}

await Promise.all(TYPES.map(record));
await browser.close();
console.log(JSON.stringify({ faults }, null, 1));
if (faults.length) process.exitCode = 1;
