// Entrée et navigation : retours arrière pressés, clavier, mouvement réduit, panne de l'atelier. node scripts/entree.mjs [adresse]
import { chromium } from 'playwright-core';

const base = process.argv[2] ?? 'http://localhost:5199/', faults = [];
const check = (name, ok, more = '') => { process.stdout.write(`${ok ? 'ok   ' : 'ÉCHEC'} ${name} ${ok ? '' : more}\n`); if (!ok) faults.push(name); };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ready = (page) => page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 60000 });
const focus = (page) => page.evaluate(() => { const e = document.activeElement; return e === document.body ? 'body' : `${e.tagName}.${e.className}#${e.dataset.vers ?? e.textContent.trim().slice(0, 24)}`; });
const step = (page) => page.evaluate(() => window.store.get().step);
async function open(hash = '', options = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, ...options });
  page.on('pageerror', (e) => check('aucune erreur', false, e.message));
  if (options.before) await options.before(page);
  await page.goto(`${base}${hash}`); await ready(page); return page;
}

const cases = {
  async 'retour arrière pressé'() {
    const page = await open('#tenue');
    await page.evaluate(() => { document.getElementById('enseigne').click(); window.dispatchEvent(new PopStateEvent('popstate')); });
    await page.waitForTimeout(6000);
    check('rester dans l’atelier annule le départ vers la visite', (await step(page)) === 'tenue', await step(page));
    check('le rideau est levé', await page.evaluate(() => { const r = document.getElementById('rideau'); return r.hidden || r.classList.contains('leve'); }));
    await page.close();
  },
  async clavier() {
    const page = await open();
    await page.locator('.halte button, .halte a').first().focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(3500);
    check('le clavier suit la halte', (await focus(page)) !== 'body', await focus(page));
    await page.evaluate(() => { location.hash = '#tenue'; }); await page.waitForFunction(() => window.store.get().step === 'tenue', null, { timeout: 40000 }); await page.waitForTimeout(1500);
    await page.locator('.etape', { hasText: 'Tenue' }).focus();
    await page.goBack(); await page.waitForTimeout(3000);
    check('de retour dans la visite, le clavier n’est pas perdu', (await step(page)) === 'accueil' && (await focus(page)) !== 'body', `${await step(page)} ${await focus(page)}`);
    await page.close();
  },
  async 'mouvement réduit'() {
    const page = await open('', { reducedMotion: 'reduce' });
    await page.locator('.noeud').nth(4).click(); await page.waitForTimeout(1500);
    check('la halte demandée s’affiche sans voyage', (await page.evaluate(() => document.body.dataset.halte)) === 'defile', await page.evaluate(() => document.body.dataset.halte));
    await page.close();
  },
  async 'atelier en panne'() {
    let broken = true;
    const page = await open('', { before: (p) => p.route((u) => /geometrie[^/]*\.bin$/.test(u.pathname) && !u.searchParams.has('url') && !u.searchParams.has('import'), (r) => (broken ? r.abort() : r.continue())) });
    await page.waitForTimeout(8000);
    check('la visite continue si l’atelier ne se charge pas', (await step(page)) === 'accueil' && await page.evaluate(() => { const r = document.getElementById('rideau'); return r.hidden || r.classList.contains('leve'); }));
    broken = false;
    await page.locator('.noeud').nth(5).click(); await page.waitForTimeout(3500);
    await page.getByRole('button', { name: /Ouvrir l.atelier/ }).first().click();
    await page.waitForFunction(() => window.store.get().step !== 'accueil', null, { timeout: 40000 }).catch(() => {});
    check('un second essai ouvre l’atelier', (await step(page)) !== 'accueil', await step(page));
    check('le message de panne est retiré', await page.evaluate(() => !document.querySelector('.panne')));
    await page.close();
  },
};
await Promise.all(Object.entries(cases).map(([name, run]) => run().catch((e) => check(name, false, e.message.split('\n')[0]))));
await browser.close();
process.stdout.write(faults.length ? `${faults.length} défaut(s)\n` : 'Tout est bon.\n');
process.exitCode = faults.length ? 1 : 0;
