// Vérifie le placement du logo à la souris : sélection, glisser, épingles, pose libre, dos. node scripts/placement.mjs dossier [l h] [adresse]
import { chromium } from 'playwright-core';

const [dir, w = 1440, h = 900, base = 'http://localhost:5199/'] = process.argv.slice(2);
const mobile = Number(w) < 700;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: mobile ? 2 : 1 });
const faults = [], log = [];
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && faults.push(`${m.type()} ${m.text().slice(0, 300)}`));
page.on('pageerror', (e) => faults.push(`ERREUR ${e.message}`));
const press = (name) => page.getByRole('button', { name, exact: true }).click();
const chip = (name) => page.locator('.puces .choix', { hasText: name }).first().click();
const state = () => page.evaluate(() => { const s = window.store.get(); return { zones: s.design.zones, id: s.logoId, spot: s.placements[s.logoId] }; });
// Position à l'écran du centre et des épingles du logo choisi.
const marks = () => page.evaluate(() => {
  const { studio } = window, { w, h } = studio.size(), on = (v) => { const p = v.project(studio.rig.camera); return [((p.x + 1) / 2) * w, ((1 - p.y) / 2) * h]; };
  const heads = studio.pins.heads().filter(Boolean).map(on);
  return { heads, center: heads.reduce((s, p) => [s[0] + p[0] / heads.length, s[1] + p[1] / heads.length], [0, 0]) };
});
const pull = async (from, to) => { await page.mouse.move(...from); await page.mouse.down(); for (let i = 1; i <= 12; i++) { await page.mouse.move(from[0] + ((to[0] - from[0]) * i) / 12, from[1] + ((to[1] - from[1]) * i) / 12); await page.waitForTimeout(16); } await page.mouse.up(); await page.waitForTimeout(250); };

await page.goto(`${base}#tenue`);
await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 90000 });
// La chemise offre tous les emplacements : dos, manches et pointes du col.
await page.evaluate(() => window.store.dispatch('setDesign', { type: 'chemise', zones: ['coeur'] })); await page.waitForTimeout(2500);
await page.waitForFunction(() => window.store.get().logoId, null, { timeout: 20000 });
log.push(['habillé', await state()]);
await page.locator('.onglets .choix', { hasText: 'Finitions' }).click(); await page.locator('.bascule .choix', { hasText: 'Griffe' }).click();
await chip('Cœur'); await page.waitForTimeout(300); await chip('Cœur'); await page.waitForTimeout(2600);
await page.screenshot({ path: `${dir}/l1.png` });
let m = await marks();
await pull(m.center, [m.center[0] - 60, m.center[1] + 50]); log.push(['glissé', await state()]);
m = await marks();
await pull(m.heads[0], [m.heads[0][0] + 45, m.heads[0][1] + 10]); log.push(['épingle', await state()]);
await page.screenshot({ path: `${dir}/l2.png` });
await chip('Torse'); await page.waitForTimeout(400); await chip('Torse');
await press('Poser ailleurs'); await page.waitForTimeout(2400);
m = await page.evaluate(() => { const { studio } = window; const { w, h } = studio.size(); for (let y = h * 0.56; y > 60; y -= 12) for (let x = w * 0.2; x < w * 0.7; x += 12) if (studio.pick.fabric(x, y) && studio.pick.fabric(x + 30, y - 20)) return [x + 30, y - 20]; return null; });
await page.mouse.click(...m); await page.waitForTimeout(500); log.push(['posé librement', m, await state()]);
await page.screenshot({ path: `${dir}/l3.png` });
await chip('Dos'); await page.waitForTimeout(2600);
await page.locator('#angle-logo').fill('-20'); await page.locator('#taille-logo').fill('30'); await page.waitForTimeout(400);
log.push(['dos réglé', await state()]);
await page.screenshot({ path: `${dir}/l4.png` });
await chip('Manche droite'); await page.waitForTimeout(2600); await page.screenshot({ path: `${dir}/l5.png` });
await press('Retirer'); log.push(['retiré', await state()]);
await page.locator('.onglets .choix', { hasText: 'Couleurs' }).click(); await page.waitForTimeout(2400); await page.screenshot({ path: `${dir}/l6.png` });
// Col de la chemise : pointe gauche, pointe droite, puis glissé du cœur vers le col.
await page.locator('.onglets .choix', { hasText: 'Finitions' }).click(); await page.locator('.bascule .choix', { hasText: 'Griffe' }).click();
await chip('Col gauche'); await page.waitForTimeout(2800); await page.screenshot({ path: `${dir}/l7.png` }); log.push(['col gauche', await state()]);
await chip('Col droit'); await page.waitForTimeout(2600); await page.locator('#taille-logo').fill('4.5'); await page.locator('#angle-logo').fill('12'); await page.waitForTimeout(400);
await page.screenshot({ path: `${dir}/l8.png` }); log.push(['col droit', await state()]);
await page.locator('.bascule .choix', { hasText: 'Maillot' }).click(); await page.waitForTimeout(3600);
log.push(['maillot : choix du col visibles', await page.locator('.puces .choix:visible', { hasText: 'Col ' }).count()]);
await page.screenshot({ path: `${dir}/l9.png` });
console.log(JSON.stringify({ log, faults }, null, 1));
await browser.close();
