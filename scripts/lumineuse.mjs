// La table lumineuse, jouée puis dérangée : node scripts/lumineuse.mjs dossier [adresse] [cas…]
import { chromium } from 'playwright-core';

const [dir, base = 'http://localhost:5199/', ...only] = process.argv.slice(2), faults = [];
const drawing = (name) => new URL(`../tests/dessins/${name}`, import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
const check = (name, ok, more = '') => { process.stdout.write(`${ok ? 'ok   ' : 'ÉCHEC'} ${name} ${ok ? '' : more}\n`); if (!ok) faults.push(name); };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });

async function atelier(tag, options = {}) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 }, ...options });
  page.setDefaultTimeout(30000);
  page.on('pageerror', (e) => check(`${tag} : aucune erreur`, false, e.message));
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) check(`${tag} : console muette`, false, m.text().slice(0, 300)); });
  await page.goto(`${base}#tenue`); await page.waitForFunction(() => window.studio?.wardrobe.dressed && !window.studio.timeline.busy, null, { timeout: 60000 });
  return page;
}
const button = (page, name) => page.getByRole('button', { name }).filter({ visible: true }).first();
const read = async (page) => { await page.waitForSelector('.tc-travail:not([hidden])'); await page.waitForFunction(() => document.querySelector('.tc-attente').hidden && document.querySelector('.tc-dessin').getAttribute('aria-busy') !== 'true'); };
const give = async (page, name) => { if (!(await page.locator('.table-coupe[open]').count())) { await button(page, /^(Coudre d’après mon dessin|Retoucher la coupe)$/).click(); await page.waitForSelector('.table-coupe[open]'); } await page.locator('.table-coupe input[type=file]').setInputFiles(drawing(name)); await page.waitForTimeout(600); await read(page); };
const sew = async (page) => { await button(page, 'Coudre la tenue').click(); await page.waitForFunction(() => !document.querySelector('.table-coupe').open); };
const playing = (page) => page.waitForFunction(() => window.studio.lumineuse?.playing, null, { timeout: 15000 });
const over = async (page) => { await page.waitForFunction(() => !window.studio.lumineuse?.playing && !window.studio.timeline.busy, null, { timeout: 40000 }); await page.waitForTimeout(400); };
/** Une fois la scène finie ou coupée, il n'en reste rien et le clavier a où aller. */
async function clean(page, tag) {
  const left = await page.evaluate(() => {
    const { wardrobe, lumineuse, scene } = window.studio, table = []; scene.traverse((o) => { if (o.name === 'table_pieds') { let seen = true; for (let p = o; p; p = p.parent) seen &&= p.visible; table.push(seen); } });
    return Object.entries({ 'la scène joue encore': lumineuse?.playing, 'cadrage gardé': lumineuse?.shot, 'lumière gardée': lumineuse?.focus, 'panneau caché': document.body.dataset.coupe, 'phrase restée': document.querySelector('.legende')?.hidden === false, 'tenue invisible': !wardrobe.garment.mesh.visible, 'table visible': table.some(Boolean), 'clavier perdu': [null, document.body].includes(document.activeElement) }).filter(([, v]) => v).map(([k]) => k);
  });
  check(`${tag} : il ne reste rien de la scène`, !left.length, left.join(', ')); await page.screenshot({ path: `${dir}/lumineuse-${tag}.png` });
}

const cases = {
  // Du premier geste au dernier, sans y toucher.
  async entiere() {
    const page = await atelier('entière'); await give(page, 'ensemble.svg'); await sew(page); await playing(page); check('le clavier est sur « Passer »', await page.evaluate(() => document.activeElement?.textContent === 'Passer'));
    for (const n of [1, 2, 3, 4]) { await page.waitForTimeout(2700); await page.screenshot({ path: `${dir}/lumineuse-entiere-${n}.png` }); } await over(page); await clean(page, 'entiere'); await page.close();
  },
  async passer() {
    const page = await atelier('passer'); await give(page, 'plat.svg'); await sew(page); await playing(page); await page.waitForTimeout(3500); await button(page, 'Passer').click(); await page.waitForTimeout(500); await clean(page, 'passer');
    await button(page, 'Retoucher la coupe').click(); await read(page); await sew(page); await page.waitForTimeout(300); check('une retouche se tisse sans repasser sur la table', !(await page.evaluate(() => window.studio.lumineuse.playing))); await over(page);
    // Annuler puis rétablir ne rejoue pas la scène ; la revoir remet la vue de face.
    for (const key of ['Control+z', 'Control+Shift+z']) { await page.keyboard.press(key); await page.waitForTimeout(700); check(`${key} : la scène ne repart pas`, !(await page.evaluate(() => window.studio.lumineuse.playing))); await over(page); }
    await page.evaluate(() => { window.studio.rig.turn(400, 60); window.studio.rig.zoom(1.8); }); await button(page, 'Revoir la coupe').click(); await playing(page); check('la revoir remet la vue de face', await page.evaluate(() => { const { az, zoom } = window.studio.rig.orbit; return Math.abs(az) < 1e-6 && zoom === 1; })); await page.waitForTimeout(6000); await page.keyboard.press('Escape'); await page.waitForTimeout(400); await clean(page, 'revoir');
    await give(page, 'technique.svg'); await sew(page); await playing(page); check('un autre dessin rejoue la scène', true); await page.close();
  },
  async photo() {
    const page = await atelier('photo'); await give(page, 'decor.jpg'); const box = await page.locator('.tc-feuille').boundingBox(); await page.mouse.click(box.x + box.width * 0.28, box.y + box.height * 0.55); await page.waitForTimeout(600); await read(page);
    await sew(page); await playing(page); await page.waitForTimeout(7000); await page.screenshot({ path: `${dir}/lumineuse-photo-1.png` }); await over(page); await clean(page, 'photo'); await page.close();
  },
  async telephone() {
    const page = await atelier('téléphone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }); await give(page, 'technique.svg'); await sew(page); await playing(page); await page.waitForTimeout(5000); await page.screenshot({ path: `${dir}/lumineuse-telephone-1.png` });
    const skip = await button(page, 'Passer').boundingBox(); check('« Passer » se touche du pouce', skip.height >= 44 && skip.x + skip.width <= 390, JSON.stringify(skip)); await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(1500); await page.screenshot({ path: `${dir}/lumineuse-telephone-2.png` });
    await button(page, 'Passer').tap(); await page.waitForTimeout(400); await clean(page, 'telephone'); await page.close();
  },
  // Tout ce qui change la tenue ou la scène pendant qu'elle joue.
  async deranger() {
    const page = await atelier('déranger'); await give(page, 'plat.svg'); await sew(page); await playing(page); await page.waitForTimeout(5000);
    const name = await page.evaluate(async () => (await window.makeFile({ studio: window.studio, store: window.store, format: 'image', title: 'essai', onProgress: () => {} })).name); await page.waitForTimeout(400); check('une image exportée en pleine scène', /\.png$/.test(name), name); await clean(page, 'exporter');
    await button(page, 'Revoir la coupe').click(); await playing(page); await page.waitForTimeout(2500); await page.evaluate(() => window.store.dispatch('setDesign', { ...window.store.get().design, corps: 'outremer' })); await page.waitForTimeout(400); await clean(page, 'recolorer');
    await button(page, 'Revoir la coupe').click(); await playing(page); await page.waitForTimeout(8800); await page.evaluate(() => { location.hash = '#logo'; }); await page.waitForFunction(() => window.store.get().step === 'logo'); await page.waitForTimeout(700); await clean(page, 'etape'); await page.close();
  },
  async calme() {
    const page = await atelier('calme', { reducedMotion: 'reduce' }); await give(page, 'plat.svg'); await sew(page); await page.waitForTimeout(400); check('moins d’animations : la table ne se charge pas', !(await page.evaluate(() => window.studio.lumineuse))); await over(page); await clean(page, 'calme');
    check('ni bouton pour la revoir', !(await button(page, 'Revoir la coupe').count())); await page.close();
  },
};
// Deux pages à la fois : chacune fait tourner la carte graphique.
const queue = Object.entries(cases).filter(([name]) => !only.length || only.includes(name)), next = async () => { for (let job = queue.shift(); job; job = queue.shift()) await job[1]().catch((e) => check(job[0], false, e.message.split('\n').slice(0, 2).join(' '))); };
await Promise.all([next(), next()]);
await browser.close();
process.stdout.write(faults.length ? `${faults.length} défaut(s)\n` : 'Tout est bon.\n');
process.exitCode = faults.length ? 1 : 0;
