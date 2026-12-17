// Fabrique et enregistre les quatre fichiers, pour la création et pour deux exemples : node scripts/telecharge.mjs dossier [adresse]
import { statSync } from 'node:fs';
import { chromium } from 'playwright-core';

const [dir, base = 'http://localhost:5199/'] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const faults = [], files = [];
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && faults.push(`${m.type()} ${m.text().slice(0, 300)}`));
page.on('pageerror', (e) => faults.push(`ERREUR ${e.message}`));
const press = (name) => page.getByRole('button', { name, exact: true }).click();

async function fetchAll(tag) {
  for (const label of ['Image', 'Vidéo', 'Modèle 3D', 'Logo']) {
    const started = Date.now(), wait = page.waitForEvent('download', { timeout: 240000 }).catch((e) => e);
    await page.locator('.fichier', { hasText: label }).first().click();
    const got = await Promise.race([wait, page.waitForFunction(() => { const a = document.getElementById('avis'); return !a.hidden && !a.textContent.startsWith('Fichier') && a.textContent; }, null, { timeout: 240000 }).then((h) => h.jsonValue())]);
    if (typeof got === 'string' || got instanceof Error) { faults.push(`${tag} ${label} : ${got}`); continue; }
    const path = `${dir}/${tag}-${got.suggestedFilename()}`;
    await got.saveAs(path);
    files.push(`${tag} ${label} ${got.suggestedFilename()} ${(statSync(path).size / 1e6).toFixed(2)} Mo en ${((Date.now() - started) / 1000).toFixed(1)} s`);
    await page.waitForFunction(() => !document.getElementById('tournage').open);
    await page.waitForTimeout(600);
  }
}

await page.goto(`${base}#defile`);
await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 90000 });
await page.waitForTimeout(3000);
await fetchAll('creation');
await page.screenshot({ path: `${dir}/apres.png` });
await press('Exemples'); await page.waitForTimeout(1500);
for (const [i, title] of ['Les Comètes FC', 'Hôtel Mirabelle'].entries()) {
  await page.locator('.liste .choix', { hasText: title }).click();
  await page.waitForTimeout(800);
  await fetchAll(`exemple${i + 1}`);
}
await page.waitForTimeout(1200);
await page.screenshot({ path: `${dir}/apres2.png` });
console.log(JSON.stringify({ files, faults }, null, 1));
await browser.close();
