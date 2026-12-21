// Parcours complet dans un vrai Chrome, avec une image par étape : node scripts/parcours.mjs dossier [largeur hauteur] [adresse]
import { chromium } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import { SETS } from '../src/config.js';

const [dir, w = 1440, h = 900, base = 'http://localhost:5199/'] = process.argv.slice(2);
const mobile = Number(w) < 700;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: mobile ? 2 : 1 });
const faults = [];
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && faults.push(`${m.type()} ${m.text().slice(0, 300)}`));
page.on('pageerror', (e) => faults.push(`ERREUR ${e.message}`));
const shot = (name) => page.screenshot({ path: `${dir}/p${name}.png` });
const overflow = () => page.evaluate(() => [...document.querySelectorAll('.entete *, .etiquette *, .accueil *, .pied *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 1 || r.left < -1); }).map((e) => `${e.tagName}.${e.className}`).slice(0, 5));
const press = (name) => page.getByRole('button', { name, exact: true }).click();

await page.goto(base);
await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 90000 });
await page.waitForTimeout(7000);
await shot(1); faults.push(...(await overflow()).map((x) => `déborde (accueil) ${x}`));
await press('Essayer avec un exemple'); await page.waitForTimeout(5000); await shot(2);
await press('Habiller le mannequin'); await page.waitForTimeout(1600); await shot(3); await page.waitForTimeout(3800); await shot(4);
faults.push(...(await overflow()).map((x) => `déborde (tenue) ${x}`));
const select = (name) => page.getByRole('radio', { name, exact: true }).check();
await select('Style');
await select('Ample');
await select('Lin');
await select('Passepoil');
await page.waitForTimeout(1900);
await shot('4-style');
faults.push(...(await overflow()).map((x) => `déborde (style) ${x}`));
const download = page.waitForEvent('download');
await press('Télécharger la fiche designer');
const board = await download;
const bytes = await readFile(await board.path());
if (bytes.toString('ascii',1,4) !== 'PNG' || bytes.readUInt32BE(16) !== 2000 || bytes.readUInt32BE(20) !== 2500) faults.push('Fiche designer invalide');
await page.waitForFunction(() => !document.querySelector('dialog[open]'));
if (!await page.evaluate(() => {
  const { coupe, tissu, galon } = window.store.get().design;
  return coupe === 'ample' && tissu === 'mat' && galon === 'filet' && window.studio.garment.group.parent === window.studio.scene;
})) faults.push('Tenue perdue après la fiche');
await select('Sorti');
await select('Short');
for (const model of ['T-shirt', 'Polo', 'Tunique']) {
  await select(model);
  await page.waitForFunction(() => !window.studio.timeline.busy);
  faults.push(...(await overflow()).map((x) => `déborde (${model}) ${x}`));
}
await select('Maillot'); await select('Mesh'); await select('Rentré');
if (!await page.evaluate(() => window.studio.mannequin.meshes.trousers.visible && window.studio.mannequin.root.getObjectByName('Ceinture').visible)) faults.push('Maillot rentré sans pantalon ou ceinture');
await page.waitForTimeout(2500); await shot('4-maillot');
faults.push(...(await overflow()).map((x) => `déborde (maillot) ${x}`));
await select('Chemise'); await select('Cintrée'); await select('Popeline'); await select('Contraste');
await page.waitForTimeout(2100);
await press('Lancer le défilé'); await page.waitForTimeout(5000); await shot(5);
faults.push(...(await overflow()).map((x) => `déborde (défilé) ${x}`));
await select('Catalogue');
await page.waitForTimeout(2000); await shot('5-catalogue');
faults.push(...(await overflow()).map((x) => `déborde (catalogue) ${x}`));
// Activer les trois décors depuis l'interface et attendre la fin réelle des fondus.
await page.getByRole('radio', { name: 'Poser', exact: true }).check();
for (const [id, { label }] of Object.entries(SETS)) {
  await page.getByRole('radio', { name: label, exact: true }).check();
  await page.waitForFunction((id) => window.store.get().set === id && !window.studio.timeline.busy, id);
  if (await page.evaluate(() => window.studio.renderer.getContext().getError()) !== 0) faults.push(`WebGL : ${id}`);
  await shot(`5-${id}`);
}
await page.getByRole('radio', { name: 'Défiler', exact: true }).check();
await page.waitForFunction(() => window.studio.runway.open === 1);
await shot('5-piste');
await press('Exemples'); await page.waitForTimeout(5000); await shot(6);
faults.push(...(await overflow()).map((x) => `déborde (exemples) ${x}`));
const stats = await page.evaluate(() => window.loop && { finesse: window.loop.ratio, triangles: window.studio.renderer.info.render.triangles });
console.log(JSON.stringify({ stats, faults }, null, 1));
await browser.close();
if (faults.length) process.exitCode = 1;
