// Parcours complet dans un vrai Chrome, avec une image par étape : node scripts/parcours.mjs dossier [largeur hauteur] [adresse]
import { chromium } from 'playwright-core';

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
await press('Lancer le défilé'); await page.waitForTimeout(5000); await shot(5);
faults.push(...(await overflow()).map((x) => `déborde (défilé) ${x}`));
await press('Exemples'); await page.waitForTimeout(5000); await shot(6);
faults.push(...(await overflow()).map((x) => `déborde (exemples) ${x}`));
const stats = await page.evaluate(() => window.loop && { finesse: window.loop.ratio, triangles: window.studio.renderer.info.render.triangles });
console.log(JSON.stringify({ stats, faults }, null, 1));
await browser.close();
