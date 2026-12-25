// Contrôle de l'accueil : le croquis qui prend vie, ce que proposent le seuil et la dernière halte, et la griffe rangée dans les finitions.
// node scripts/accueil.mjs <dossier des captures> <adresse> [ordinateur|telephone|calme]
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const [dir = 'captures', base = 'http://localhost:5199/', only] = process.argv.slice(2), faults = [];
await mkdir(dir, { recursive: true });
const check = (what, ok, more = '') => { if (!ok) faults.push(`${what} ${more}`.trim()); process.stdout.write(`${ok ? 'ok ' : 'NON'} ${what} ${ok ? '' : more}\n`); };
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const SCREENS = {
  ordinateur: { viewport: { width: 1440, height: 900 } },
  telephone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
  calme: { viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' },
};
const tone = (page) => page.evaluate(() => document.body.dataset.ton), step = (page) => page.evaluate(() => window.store.get().step);
const visible = (page, name) => page.getByRole('button', { name, exact: true }).filter({ visible: true }).first();
const call = (page, name) => page.locator('.halte.la').getByRole('button', { name, exact: true }); // la légende d'avant s'efface encore un instant
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('.halte.la :is(h2:not(.invisible), p, button)')].every((n) => { const b = n.getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight; }));

async function visit(kind) {
  const page = await (await browser.newContext({ locale: 'fr-FR', ...SCREENS[kind] })).newPage(), shot = (name) => page.screenshot({ path: `${dir}/accueil-${kind}-${name}.png` });
  page.on('console', (m) => { if (m.type() === 'error') faults.push(`${kind} : ${m.text().slice(0, 160)}`); }); page.on('pageerror', (e) => faults.push(`${kind} : ${e.message}`));
  await page.addInitScript(() => { window.tones = []; new MutationObserver(() => { const t = document.body?.dataset.ton; if (t && window.tones.at(-1) !== t) window.tones.push(t); }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-ton'] }); });
  await page.goto(base); await page.waitForFunction(() => document.getElementById('rideau').classList.contains('leve'), null, { timeout: 60000 });
  const calm = kind === 'calme', first = await tone(page);
  check(`${kind} : ${calm ? 'sans animation, la robe est déjà en soie' : 'la robe paraît d’abord en croquis'}`, first === (calm ? 'garance' : 'papier'), first);
  if (!calm) { await page.waitForTimeout(900); await shot('croquis'); await page.waitForFunction(() => document.body.dataset.ton === 'garance', null, { timeout: 15000 }); await page.waitForTimeout(1500); check(`${kind} : puis elle prend vie, une seule fois`, (await page.evaluate(() => window.tones.join())) === 'garance,papier,garance', await page.evaluate(() => window.tones.join())); }
  await shot('seuil'); check(`${kind} : le seuil dit sa promesse`, (await page.locator('.halte.la h2').textContent()) === 'Votre création prend vie.'); check(`${kind} : rien ne déborde au seuil`, await fits(page));
  check(`${kind} : l’atelier reste à un geste`, await visible(page, 'Aller à l’atelier').isVisible());
  await call(page, 'Visiter la maison').click(); await page.waitForFunction(() => document.body.dataset.halte === 'aiguille'); await page.waitForTimeout(calm ? 300 : 3200); check(`${kind} : rien ne déborde à l’aiguille`, await fits(page));
  await page.evaluate(() => [...document.querySelectorAll('.noeud')].at(-1).click()); await page.waitForFunction(() => document.querySelector('.halte.la')?.dataset.halte === 'atelier', null, { timeout: 15000 }); await page.waitForTimeout(calm ? 300 : 1600); await shot('la-votre'); check(`${kind} : rien ne déborde à la dernière halte`, await fits(page));
  // Le même geste qu'au seuil : la table de coupe s'ouvre dans l'atelier.
  await call(page, 'Revoir la visite').click(); await page.waitForFunction(() => document.querySelector('.halte.la')?.dataset.halte === 'seuil', null, { timeout: 15000 });
  await call(page, 'Coudre mon dessin').click(); await page.waitForSelector('.table-coupe[open]', { timeout: 60000 }); check(`${kind} : « Coudre mon dessin » ouvre la table de coupe`, (await step(page)) === 'tenue'); await shot('table'); await page.keyboard.press('Escape'); await page.waitForSelector('.table-coupe[open]', { state: 'detached', timeout: 5000 }).catch(() => {});
  return { page, shot };
}

async function finishings({ page, shot }, kind) {
  const labels = (selector) => page.locator(selector).filter({ visible: true }).allTextContents(), pick = async (name) => { await page.getByRole('radio', { name, exact: true }).filter({ visible: true }).first().check({ force: true }); await page.waitForTimeout(500); };
  check(`${kind} : trois étapes, sans la griffe`, (await labels('.etape')).join() === 'Tenue,Défilé,Collection', (await labels('.etape')).join());
  await page.waitForFunction(() => window.studio?.wardrobe.dressed && !window.studio.timeline.busy, null, { timeout: 45000 });
  await pick('Finitions'); check(`${kind} : l’onglet s’ouvre sur les garnitures`, (await page.evaluate(() => window.store.get().tab)) === 'garnitures'); await shot('finitions');
  await pick('Griffe'); check(`${kind} : la griffe y est, à côté`, await page.getByText('Où poser la griffe ?').isVisible());
  await visible(page, 'Écrire un nom').click(); await page.waitForFunction(() => window.store.get().step === 'logo'); check(`${kind} : au tambour, on reste à l’étape Tenue`, (await page.locator('.etape[aria-current]').textContent()) === 'Tenue'); await page.waitForTimeout(1500); await shot('tambour');
  await visible(page, 'Poser sur la tenue').click(); await page.waitForFunction(() => window.store.get().step === 'tenue' && window.store.get().tab === 'logo'); await page.waitForTimeout(600);
  await pick('Couleurs'); await pick('Finitions'); check(`${kind} : l’onglet revient à la dernière finition regardée`, (await page.evaluate(() => window.store.get().tab)) === 'logo');
  await page.locator('#enseigne').click(); await page.waitForFunction(() => window.store.get().step === 'accueil'); await page.waitForTimeout(900); check(`${kind} : de retour au seuil, la robe est restée en soie`, (await tone(page)) === 'garance');
}

try { for (const kind of Object.keys(SCREENS).filter((k) => !only || k === only)) { const here = await visit(kind); await finishings(here, kind); await here.page.close(); } } catch (e) { faults.push(e.message.replace(/\x1b\[\d+m/g, "").slice(0, 900)); }
await browser.close();
process.stdout.write(faults.length ? `\n${faults.length} défaut(s) :\n${faults.join('\n')}\n` : '\nTout est bon.\n'); process.exitCode = faults.length ? 1 : 0;
