// Fabrique et enregistre les quatre fichiers, pour la création, un maillot et deux passages de la collection : node scripts/telecharge.mjs dossier [adresse]
// Ou, pour des tenues de référence, l'image, le modèle 3D et la fiche designer : node scripts/telecharge.mjs dossier adresse tailleur,plissee…
import { statSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { TENUES } from './tenues.mjs';

const [dir, base = 'http://localhost:5199/', asked = ''] = process.argv.slice(2), names = asked ? asked.split(',') : [], unknown = names.filter((name) => !TENUES[name]);
if (unknown.length) throw new Error(`Tenue inconnue : ${unknown.join(', ')}. Choix : ${Object.keys(TENUES).join(', ')}`);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const faults = [], files = [];

// Chaque tenue a sa page : toutes se fabriquent en même temps.
async function produce(tag, { title, type, tenue, labels = ['Image', 'Vidéo', 'Modèle 3D', 'Griffe'] } = {}) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && faults.push(`${tag} ${m.type()} ${m.text().slice(0, 300)}`));
  page.on('pageerror', (e) => faults.push(`${tag} ERREUR ${e.message}`));
  await page.goto(`${base}#defile`);
  await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 90000 });
  await page.waitForTimeout(3000);
  if (type) { await page.evaluate((model) => window.store.dispatch('setDesign', { type: model }), type); await page.waitForTimeout(3000); }
  if (tenue) {
    await page.evaluate(async (design) => { const { studio, store } = window; await Promise.all([studio.tops.open(design.type), studio.drapes.open(design.bottom), studio.vestes.open(design.veste)]); store.dispatch('setDesign', { port: 'libre', ...design }); for (let k = 0; k < 200 && studio.fetching; k++) await new Promise((r) => setTimeout(r, 50)); }, tenue);
    await page.waitForTimeout(2500);
  }
  if (title) {
    await page.getByRole('button', { name: 'Collection', exact: true }).click(); await page.waitForTimeout(1500);
    await page.locator('.liste .choix', { hasText: title }).click(); await page.waitForTimeout(800);
  }
  for (const label of labels) {
    const started = Date.now(), wait = page.waitForEvent('download', { timeout: 240000 }).catch((e) => e);
    if (label === 'Fiche') { await page.getByRole('button', { name: 'Tenue', exact: true }).click(); await page.locator('label', { hasText: /^Style$/ }).click(); await page.getByRole('button', { name: 'Télécharger la fiche designer' }).click(); } else await page.locator('.fichier', { hasText: label }).first().click();
    const got = await Promise.race([wait, page.waitForFunction(() => { const a = document.getElementById('avis'); return !a.hidden && !a.textContent.startsWith('Fichier') && a.textContent; }, null, { timeout: 240000 }).then((h) => h.jsonValue())]);
    if (typeof got === 'string' || got instanceof Error) { faults.push(`${tag} ${label} : ${got}`); continue; }
    const path = `${dir}/${tag}-${got.suggestedFilename()}`;
    await got.saveAs(path);
    files.push(`${tag} ${label} ${got.suggestedFilename()} ${(statSync(path).size / 1e6).toFixed(2)} Mo en ${((Date.now() - started) / 1000).toFixed(1)} s`);
    await page.waitForFunction(() => !document.getElementById('tournage').open);
    await page.waitForTimeout(600);
  }
  await page.screenshot({ path: `${dir}/${tag}-apres.png` });
  await page.close();
}

const VESTIAIRE = ['Image', 'Modèle 3D', 'Fiche'];
if (names.length) await Promise.all(names.map((name) => produce(name, { tenue: TENUES[name], labels: VESTIAIRE })));
else await Promise.all([produce('creation'), produce('maillot', { type: 'maillot' }), produce('passage2', { title: 'Minuit' }), produce('passage4', { title: 'L’Aube' })]);
console.log(JSON.stringify({ files, faults }, null, 1));
await browser.close();
if (faults.length) process.exitCode = 1;
