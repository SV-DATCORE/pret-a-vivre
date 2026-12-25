// Le patron à coudre, ouvert, réglé, téléchargé puis dérangé : node scripts/patron.mjs dossier [adresse] [cas : ordinateur, telephone, collection, dessin]
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const CASES = ['ordinateur', 'telephone', 'collection', 'dessin'];
const [dir, base = 'http://localhost:5199/', ...asked] = process.argv.slice(2), only = asked.length ? asked : CASES, faults = [], unknown = only.filter((name) => !CASES.includes(name));
if (!dir || unknown.length) throw new Error(`Usage : node scripts/patron.mjs dossier [adresse] [${CASES.join(' ')}]`);
mkdirSync(dir, { recursive: true });
const drawing = (name) => new URL(`../tests/dessins/${name}`, import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
const check = (name, ok, more = '') => { process.stdout.write(`${ok ? 'ok   ' : 'ÉCHEC'} ${name} ${ok ? '' : more}\n`); if (!ok) faults.push(name); };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });

async function atelier(tag, step, options = {}) {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR', acceptDownloads: true, ...options })).newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', (e) => check(`${tag} : aucune erreur`, false, e.message));
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) check(`${tag} : console muette`, false, m.text().slice(0, 300)); });
  await page.goto(`${base}#tenue`); await page.waitForFunction(() => window.studio?.wardrobe.dressed && !window.studio.fetching && !window.studio.timeline.busy, null, { timeout: 45000 });
  if (step) { await page.locator('nav').getByText(step, { exact: true }).click(); await page.waitForTimeout(900); }
  const fiche = page.locator('dialog.patron-coudre'), said = () => page.locator('.pc-dit').textContent(), take = fiche.getByRole('button', { name: 'Télécharger le PDF' });
  return {
    page, fiche, said, take, shot: (name) => page.screenshot({ path: `${dir}/patron-${tag}-${name}.jpg`, type: 'jpeg', quality: 88 }),
    async open(name = 'Patron à coudre') { await page.evaluate(() => window.store.dispatch('set', { tab: 'style' })); const t = Date.now(); await page.getByRole('button', { name }).filter({ visible: true }).first().click(); await page.waitForFunction(() => document.querySelector('.patron-coudre')?.open && !document.querySelector('.pc-gestes .principal').disabled); return Date.now() - t; },
    pick: (label) => fiche.locator('label.choix', { hasText: label }).locator('input').click(),
    async download(name) { const [file] = await Promise.all([page.waitForEvent('download'), take.click()]); const path = `${dir}/${name}.pdf`; await file.saveAs(path); const text = readFileSync(path).toString('latin1'); return { name: file.suggestedFilename(), pages: (text.match(/\/Type \/Page /g) ?? []).length, photo: text.includes('/DCTDecode'), whole: text.startsWith('%PDF-1.7') && text.endsWith('%%EOF\n') }; },
  };
}
const count = (words) => Number(/^(\d+) pages/.exec(words)?.[1]);

const tours = {
  async ordinateur(tag) {
    const { page, fiche, said, take, shot, open, pick, download } = await atelier(tag);
    await page.locator('nav').getByText('Défilé', { exact: true }).click(); await page.waitForTimeout(500); await page.locator('nav').getByText('Tenue', { exact: true }).click();
    await page.evaluate(() => window.store.dispatch('setDesign', { type: 'chemise', bottom: 'crayon' })); await page.waitForTimeout(300); await page.waitForFunction(() => !window.studio.fetching && !window.studio.timeline.busy);
    check(`${tag} : la fenêtre ne se charge pas d’avance`, await page.evaluate(() => !performance.getEntriesByType('resource').some((r) => r.name.includes('patron/atelier'))));
    const wait = await open(); await shot('ouvert'); process.stdout.write(`     mesures prises en ${wait} ms, première fois\n`);
    const all = count(await said()); check(`${tag} : l’aperçu montre une case par page`, await page.locator('.pc-vue rect.page').count() === all, await said());
    await pick('Grand format'); await shot('grand'); check(`${tag} : une feuille de traceur`, /de 90 cm de large/.test(await said()), await said()); await pick('A4');
    const names = await fiche.locator('.puces .choix').allTextContents(); check(`${tag} : un haut et un bas à choisir`, names.length === 2, names.join());
    await pick(names[1]); check(`${tag} : moins de pages pour un seul vêtement`, count(await said()) < all, await said()); await pick(names[0]); check(`${tag} : rien de coché, rien à télécharger`, await take.isDisabled() && (await said()).startsWith('Choisissez'));
    await pick(names[0]); await pick(names[1]); await page.locator('#patron-nom').fill('Tenue d’été n° 2');
    const file = await download(tag); check(`${tag} : un PDF entier, avec sa photo`, file.whole && file.photo && file.pages > all, JSON.stringify(file)); check(`${tag} : il porte le nom donné`, file.name === 'tenue-d-ete-n-2-patron.pdf', file.name); await shot('enregistre');
    await page.keyboard.press('Escape'); const frame = () => page.evaluate(() => window.studio.renderer.info.render.frame), before = await frame(); await page.waitForTimeout(500); check(`${tag} : fermée, l’atelier repart`, (await frame()) > before);
    // Fermée pendant la prise des mesures, elle ne revient pas toute seule.
    await page.getByRole('button', { name: 'Patron à coudre' }).filter({ visible: true }).first().click(); await page.keyboard.press('Escape'); await page.waitForTimeout(2500); const again = await frame(); await page.waitForTimeout(400); check(`${tag} : fermée trop tôt, tout reprend`, !(await fiche.isVisible()) && (await frame()) > again);
    await open(); await page.evaluate(() => history.back()); await page.waitForTimeout(600); check(`${tag} : la touche Précédent la referme`, !(await fiche.isVisible()));
  },
  async telephone(tag) {
    const { page, fiche, shot, open, download } = await atelier(tag, 'Défilé', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-HT' });
    await open(); await shot('ouvert'); check(`${tag} : en Haïti, le papier Lettre est proposé`, await fiche.getByRole('radio', { name: 'Lettre' }).isChecked());
    const wide = await page.evaluate(() => { const box = document.querySelector('.patron-coudre').getBoundingClientRect(), small = [...document.querySelectorAll('.patron-coudre :is(button, label.choix)')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 38).map((b) => b.textContent); return { over: box.right > innerWidth || box.bottom > innerHeight || document.querySelector('.pc-fiche').scrollWidth > document.querySelector('.pc-fiche').clientWidth, small }; });
    check(`${tag} : rien ne déborde, tout se touche du doigt`, !wide.over && !wide.small.length, JSON.stringify(wide));
    await page.locator('.pc-gestes').scrollIntoViewIfNeeded(); await shot('bas'); const file = await download(tag); check(`${tag} : le PDF se télécharge`, file.whole, JSON.stringify(file));
    // Un téléphone modeste : le processeur ralenti quatre fois.
    await fiche.getByRole('button', { name: 'Fermer' }).click(); await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 4 }); const slow = await open(), t = Date.now(); await download(`${tag}-lent`);
    process.stdout.write(`     processeur ralenti quatre fois : mesures en ${slow} ms, PDF en ${Date.now() - t} ms\n`); check(`${tag} : supportable sur un appareil lent`, slow < 8000);
  },
  async collection(tag) {
    const { page, fiche, said, shot, open, download } = await atelier(tag, 'Collection');
    for (const [i, row] of (await page.locator('.liste .choix').all()).entries()) {
      await row.click(); await page.waitForTimeout(300); const title = await row.locator('b').textContent(), ms = await open(); await shot(String(i + 1));
      const file = await download(`${tag}-${i + 1}`), text = await fiche.locator('p').first().textContent(); check(`${tag} : ${title}, ${file.pages} pages, ${ms} ms`, file.whole && file.photo && !/Pas de patron/.test(text), `${text} ${await said()}`);
      await fiche.getByRole('button', { name: 'Fermer' }).click(); await page.waitForTimeout(500);
    }
  },
  async dessin(tag) {
    const { page, shot, open, download } = await atelier(tag, null, { reducedMotion: 'reduce' });
    await page.getByRole('button', { name: 'Coudre mon dessin' }).filter({ visible: true }).first().click(); await page.locator('.table-coupe input[type=file]').setInputFiles(drawing('ensemble.svg')); await page.waitForSelector('.tc-travail:not([hidden])'); await page.waitForTimeout(1500);
    await page.getByRole('button', { name: 'Coudre la tenue' }).click(); await page.waitForFunction(() => !document.querySelector('dialog.table-coupe').open && /^dessin/.test(window.store.get().design.type) && !window.studio.fetching, null, { timeout: 60000 });
    await page.waitForTimeout(1500); await open(); await shot('ouvert'); const file = await download(tag); check(`${tag} : la tenue dessinée a son patron`, file.whole && file.pages > 4, JSON.stringify(file));
  },
};
try { for (const name of only) await tours[name](name).catch((e) => check(`${name} : jusqu’au bout`, false, e.message)); } finally { await browser.close(); }
process.stdout.write(faults.length ? `\n${faults.length} échec(s)\n` : '\nTout est bon.\n');
process.exitCode = faults.length ? 1 : 0;
