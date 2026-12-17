// Captures de contrôle dans Chrome : node scripts/shot.mjs sortie.png url [largeur hauteur]
import { chromium } from 'playwright-core';
const [out, url, w = 900, h = 1100] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(m.type(), m.text().slice(0, 600)));
page.on('pageerror', (e) => console.log('ERREUR', e.message));
for (const [i, u] of url.split(';').entries()) {
  await page.goto(u.startsWith('http') ? u : `http://localhost:5199/${u}`);
  await page.waitForFunction('window.ready', null, { timeout: 60000 }).catch(() => console.log('délai dépassé'));
  await page.screenshot({ path: out.replace('.png', `${i || ''}.png`) });
  console.log(await page.title());
}
await browser.close();
