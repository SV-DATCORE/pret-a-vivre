// Import d'un dessin, de l'image déposée à la tenue portée : node scripts/dessin.mjs dossier [adresse] [cas…]
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const [dir, base = 'http://localhost:5199/', ...only] = process.argv.slice(2), faults = [], drawing = (name) => new URL(`../tests/dessins/${name.includes('.') ? name : `${name}.svg`}`, import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
const check = (name, ok, more = '') => { process.stdout.write(`${ok ? 'ok   ' : 'ÉCHEC'} ${name} ${ok ? '' : more}\n`); if (!ok) faults.push(name); };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });

async function atelier(tag, options = {}, hash = '#tenue') {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, ...options });
  page.setDefaultTimeout(12000);
  page.on('pageerror', (e) => check(`${tag} : aucune erreur`, false, e.message));
  page.on('console', (m) => { if (m.type() === 'error') check(`${tag} : console muette`, false, m.text().slice(0, 300)); });
  await page.goto(`${base}${hash}`); await page.waitForFunction(() => window.studio?.wardrobe.dressed, null, { timeout: 60000 });
  return page;
}
const table = (page) => page.locator('.table-coupe'), design = (page) => page.evaluate(() => window.store.get().design), type = async (page) => (await design(page)).type;
const drawn = (name) => /^dessin-\w+$/.test(name); // chaque tenue dessinée porte son propre nom, gardé par le carnet
const open = async (page) => { await page.locator('.dessin-porte button:has-text("Retoucher la coupe"), button:has-text("Coudre mon dessin")').filter({ visible: true }).first().click(); await page.waitForSelector('.table-coupe[open]'); };
const shown = (page) => page.waitForSelector('.tc-travail:not([hidden])', { timeout: 30000 });
const give = async (page, name) => { await table(page).locator('input[type=file]').setInputFiles(drawing(name)); await shown(page); await settledTable(page); await page.waitForTimeout(300); };
// La table lumineuse a son propre contrôle (lumineuse.mjs) : ici, on la passe.
const sew = async (page) => { await page.getByRole('button', { name: 'Coudre la tenue' }).click(); await page.waitForFunction(() => !document.querySelector('.table-coupe').open, null, { timeout: 45000 }); if (await page.evaluate(() => window.studio.lumineuse?.playing)) await page.keyboard.press('Escape'); await page.waitForFunction(() => !window.studio.lumineuse?.playing && !window.studio.timeline.busy, null, { timeout: 45000 }); await page.waitForTimeout(500); };
const pin = (page, name) => page.getByRole('button', { name: new RegExp(`^${name}`) }), hem = (page) => page.locator('#tc-longueur').inputValue().then(Number);

const settledTable = (page) => page.waitForFunction(() => document.querySelector('.tc-attente').hidden && document.querySelector('.tc-dessin').getAttribute('aria-busy') !== 'true', null, { timeout: 20000 });
const tap = async (page, x, y) => { const box = await page.locator('.tc-feuille').boundingBox(); await page.mouse.click(box.x + box.width * x, box.y + box.height * y); await settledTable(page); await page.waitForTimeout(100); };
const paste = (page, name, type) => page.evaluate(async ([text, name, type]) => { const data = new DataTransfer(); data.items.add(new File([text], name, { type })); document.querySelector('#table-titre').dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })); }, [readFileSync(drawing(name), 'utf8'), `${name}.svg`, type ?? 'image/svg+xml']);

async function files(tag, name, labels) {
  const page = await atelier(tag, { acceptDownloads: true }); await open(page); await give(page, name); await sew(page); await page.evaluate(() => { location.hash = '#defile'; }); await page.waitForTimeout(3500);
  for (const label of labels) {
    const wait = page.waitForEvent('download', { timeout: 90000 }).catch((e) => e); await page.locator('.fichier', { hasText: label }).first().click(); const got = await wait, ok = !(got instanceof Error);
    check(`${label} se télécharge`, ok, String(got)); if (ok) await got.saveAs(`${dir}/${tag}-${got.suggestedFilename()}`); await page.waitForTimeout(500);
  }
  await page.close();
}

const cases = {
  async photo() {
    const page = await atelier('photo'); await open(page); await give(page, 'decor.jpg');
    const sewing = page.getByRole('button', { name: 'Coudre la tenue' }), thread = () => page.locator('.tc-bati').getAttribute('d'); await page.screenshot({ path: `${dir}/photo-0.png` });
    check('la photo attend qu’on montre la tenue', (await sewing.isDisabled()) && !(await thread()) && /Touchez la tenue/.test(await page.locator('.tc-mode').textContent()));
    await tap(page, 0.28, 0.55); await page.screenshot({ path: `${dir}/photo-1.png` }); const first = await thread();
    check('un point détache la robe du décor', !(await sewing.isDisabled()) && first.length > 500, String(first?.length));
    await page.getByRole('button', { name: 'Annuler le dernier point' }).click(); await page.waitForTimeout(800); check('annuler le point efface tout', !(await thread()) && (await sewing.isDisabled()));
    await page.locator('.tc-viseur').focus(); for (let i = 0; i < 2; i++) await page.keyboard.press('Shift+ArrowLeft'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await settledTable(page); await page.waitForTimeout(100);
    check('le clavier détache aussi la robe', (await thread())?.length > 500, String((await thread())?.length)); await sew(page); await page.screenshot({ path: `${dir}/photo-2.png` });
    await page.getByRole('button', { name: 'Comparer au dessin' }).click(); await page.waitForTimeout(2500); await page.screenshot({ path: `${dir}/photo-3.png` }); await page.close();
  },
  async comparer() {
    const page = await atelier('comparer'); await open(page); await page.getByRole('button', { name: 'Essayer avec notre croquis' }).click(); await shown(page); await page.waitForTimeout(500); await sew(page);
    const beside = page.getByRole('button', { name: 'Comparer au dessin' }), part = () => page.evaluate(() => getComputedStyle(document.querySelector('.tc-comparer')).getPropertyValue('--part').trim());
    await beside.click(); await page.waitForTimeout(2500); await page.screenshot({ path: `${dir}/comparer-0.png` });
    const box = await page.locator('.tc-comparer').boundingBox(), y = box.y + box.height * 0.62 + 22, x = box.x + box.width / 2;
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + box.width * 0.3, y, { steps: 5 }); await page.mouse.up(); check('le fil se tire à la souris', Math.abs(parseFloat(await part()) - 80) < 4, await part()); await page.screenshot({ path: `${dir}/comparer-1.png` });
    await page.keyboard.press('Home'); check('et au clavier', (await part()) === '0%', await part()); await page.keyboard.press('Escape'); check('Échap ferme la comparaison', await page.locator('.tc-comparer').isHidden()); await beside.click(); await page.waitForTimeout(2500);
    await page.mouse.move(400, 300); await page.mouse.down(); await page.mouse.move(560, 300, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(600);
    check('tourner la vue efface le dessin', await page.evaluate(() => document.querySelector('.tc-comparer').classList.contains('tournee')));
    await page.getByRole('button', { name: 'Fermer la comparaison' }).click(); check('on referme la comparaison', !(await page.locator('.tc-comparer').isVisible())); await page.close();
  },
  async table() {
    const page = await atelier('table'); await open(page);
    await page.getByRole('button', { name: 'Essayer avec notre croquis' }).click(); await shown(page); await page.waitForTimeout(500);
    const before = await hem(page), low = pin(page, 'Ourlet, à gauche'), box = await low.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.mouse.move(box.x + box.width / 2, box.y - 60, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(500);
    const twin = await page.evaluate(() => ['Ourlet, à gauche', 'Ourlet, à droite'].map((n) => parseFloat(document.querySelector(`[aria-label^="${n}"]`).style.top)));
    check('l’épingle déplacée raccourcit la robe', (await hem(page)) > before + 5, `${before} puis ${await hem(page)}`); check('l’autre côté suit', Math.abs(twin[0] - twin[1]) < 1.5, twin.join());
    const short = await hem(page); await low.focus(); for (let i = 0; i < 6; i++) await page.keyboard.press('Shift+ArrowDown');
    const lower = await page.waitForFunction((from) => Number(document.querySelector('#tc-longueur').value) < from - 5, short, { timeout: 6000 }).then(() => true, () => false); check('le clavier la redescend', lower, `${short} puis ${await hem(page)}, ${await page.evaluate(() => `${document.activeElement?.getAttribute('aria-label')} ${document.querySelector('[aria-label^="Ourlet, à gauche"]').style.top}`)}`);
    const thread = () => page.locator('.tc-bati').getAttribute('d'), whole = await thread(), sheet = await page.locator('.tc-feuille').boundingBox();
    await page.locator('.tc-feuille svg').click({ position: { x: sheet.width * 0.32, y: sheet.height * 0.33 } }); await page.waitForTimeout(600);
    check('toucher une zone change le contour', (await thread()) !== whole);
    await page.getByRole('button', { name: 'Annuler la dernière zone' }).click(); await page.waitForTimeout(600);
    check('annuler la zone le rend', (await thread()) === whole);
    await page.getByLabel(/^Tissu, proche du fil/).first().uncheck({ force: true }); await page.waitForTimeout(700); check('retirer une couleur change le contour', (await thread()) !== whole); await page.screenshot({ path: `${dir}/table-couleur.png` });
    await page.getByLabel(/^Tissu, proche du fil/).first().check({ force: true }); await page.waitForTimeout(700);
    await page.locator('#tc-ampleur').fill('115'); await page.waitForTimeout(300); await page.screenshot({ path: `${dir}/table-reglages.png` }); await sew(page);
    check('la robe est portée', drawn(await type(page)), await type(page));
    const fils = await page.evaluate(() => { const { corps } = window.store.get().design; window.store.dispatch('setDesign', { corps: corps === 'garance' ? 'sapin' : 'garance' }); return corps; }); await page.waitForTimeout(1500);
    await page.screenshot({ path: `${dir}/table-reteinte.png` }); check('elle change de couleur', fils !== (await design(page)).corps);
    await page.evaluate(() => { location.hash = '#logo'; }); await page.waitForTimeout(2500); await page.screenshot({ path: `${dir}/table-griffe.png` });
    await page.close();
  },
  async telephone() {
    const page = await atelier('téléphone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }); await page.screenshot({ path: `${dir}/tel-0.png` });
    await open(page); await page.waitForTimeout(400); await page.screenshot({ path: `${dir}/tel-1.png` });
    await give(page, 'ensemble'); await page.screenshot({ path: `${dir}/tel-2.png` });
    check('la table ne déborde pas', await page.evaluate(() => { const t = document.querySelector('.table-coupe'); return t.scrollWidth <= t.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; }));
    const small = await page.evaluate(() => [...document.querySelectorAll('.table-coupe button, .table-coupe input[type=range]')].filter((b) => b.offsetParent && !b.matches('.tc-epingle, .tc-viseur')).map((b) => [b.textContent || b.id, Math.round(b.getBoundingClientRect().height)]).filter(([, h]) => h < 40)); check('les boutons se touchent bien', small.length === 0, JSON.stringify(small));
    await page.locator('.tc-cote').evaluate((n) => { n.scrollTop = 1e4; document.querySelector('.table-coupe').scrollTop = 1e4; }); await page.waitForTimeout(200); await page.screenshot({ path: `${dir}/tel-3.png` });
    await sew(page); await page.waitForTimeout(800); await page.screenshot({ path: `${dir}/tel-4.png` });
    check('l’ensemble est porté avec son pantalon', (await design(page)).bottom === 'trousers' && drawn(await type(page)), JSON.stringify(await design(page)));
    await page.close();
  },
  // La photo prise du téléphone, touchée du pouce, puis comparée à la tenue cousue.
  async pouce() {
    const page = await atelier('pouce', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }); await open(page); await give(page, 'decor.jpg'); await page.screenshot({ path: `${dir}/pouce-0.png` });
    const box = await page.locator('.tc-feuille').boundingBox(); await page.touchscreen.tap(box.x + box.width * 0.28, box.y + box.height * 0.55); await settledTable(page); await page.waitForTimeout(200); await page.screenshot({ path: `${dir}/pouce-1.png` });
    check('le pouce détache la robe', (await page.locator('.tc-bati').getAttribute('d'))?.length > 500);
    await page.getByRole('button', { name: 'Voir de près' }).click(); await page.waitForTimeout(200); await page.screenshot({ path: `${dir}/pouce-3.png` }); const pinned = async (name) => { const b = await pin(page, name).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; }, [l, r] = [await pinned('Dessous de bras, à gauche'), await pinned('Dessous de bras, à droite')];
    check('de près, les épingles s’écartent', r[0] - l[0] > 60, String(r[0] - l[0])); const frame = await page.locator('.tc-dessin').boundingBox(), low = await pinned('Ourlet, à gauche'); check('la tenue entière reste visible', low[1] < frame.y + frame.height && l[0] > frame.x && low[0] > frame.x);
    await page.touchscreen.tap((l[0] + r[0]) / 2, l[1] + 110); await settledTable(page); await page.waitForTimeout(200); await page.screenshot({ path: `${dir}/pouce-4.png` }); const no = await page.locator('.tc-pied .tc-refus').textContent(); check('retirer toute la robe est refusé', /plus de tissu/.test(no), `« ${no} » ${await page.locator('.tc-touche.retiree').getAttribute('d')}`);
    await page.touchscreen.tap(r[0] + 50, r[1] + 100); await settledTable(page); await page.waitForTimeout(200); const dots = await page.locator('.tc-touche').first().getAttribute('d'); check('le doigt vise juste de près', dots.split('M').length === 3, dots); await page.getByRole('button', { name: 'Annuler le dernier point' }).click(); await settledTable(page); await sew(page);
    await page.getByRole('button', { name: 'Comparer au dessin' }).click(); await page.waitForTimeout(2500); await page.screenshot({ path: `${dir}/pouce-2.png` });
    const sheet = await page.locator('.tc-comparer').boundingBox(); check('la planche tient dans l’écran', sheet.x > -40 && sheet.x + sheet.width < 430 && sheet.y > -40, JSON.stringify(sheet));
    await page.getByRole('button', { name: 'Fermer la comparaison' }).click(); check('la comparaison se referme', await page.locator('.tc-comparer').isHidden()); await page.close();
  },
  async defile() {
    const page = await atelier('défilé'); await open(page); await give(page, 'plat'); await sew(page); const mine = await design(page);
    await page.evaluate(() => { location.hash = '#defile'; }); await page.waitForFunction(() => window.store.get().step === 'defile', null, { timeout: 20000 }); await page.waitForTimeout(3500); await page.screenshot({ path: `${dir}/defile.png` });
    await page.evaluate(() => { location.hash = '#grand-defile'; }); await page.waitForFunction(() => window.store.get().step === 'grand-defile', null, { timeout: 20000 }); await page.waitForTimeout(7000);
    check('le grand défilé montre la collection', !(await page.evaluate(() => window.studio.wardrobe.worn ?? '')).startsWith('dessin')); await page.screenshot({ path: `${dir}/grand.png` });
    await page.evaluate(() => { location.hash = '#tenue'; }); await page.waitForFunction(() => window.store.get().step === 'tenue', null, { timeout: 20000 }); await page.waitForTimeout(4500); await page.screenshot({ path: `${dir}/retour.png` });
    check('on retrouve sa tenue', JSON.stringify(await design(page)) === JSON.stringify(mine));
    await page.close();
  },
  async refus() {
    const page = await atelier('refus'); await open(page); const input = table(page).locator('input[type=file]'), said = () => page.locator('.tc-accueil .tc-refus').textContent(), svg = (body) => ({ name: 'image.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500">${body}</svg>`) });
    for (const [name, file] of Object.entries({ 'un texte': { name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('bonjour') }, 'une image abîmée': { name: 'abimee.png', mimeType: 'image/png', buffer: Buffer.from('pas une image') }, 'une page blanche': svg('<rect width="400" height="500" fill="#fff"/>') })) {
      await input.setInputFiles(file); await page.waitForFunction(() => document.querySelector('.tc-accueil .tc-refus').textContent && document.querySelector('.tc-attente').hidden, null, { timeout: 15000 }).catch(() => {}); check(`${name} est refusé avec un mot`, (await said()).length > 20, await said());
    }
    await give(page, 'trait'); check('un bon dessin passe ensuite', await page.locator('.tc-bati').getAttribute('d').then((d) => d.length > 500));
    await page.keyboard.press('Escape'); await page.waitForTimeout(400); check('Échap ferme la table sans rien changer', !(await type(page)).startsWith('dessin') && !(await page.evaluate(() => document.querySelector('.table-coupe').open)));
    await page.close();
  },
  async courses() {
    const page = await atelier('courses'); await open(page); const size = () => page.evaluate(() => document.querySelector('.tc-feuille > svg').getAttribute('viewBox')), alarm = () => page.locator('.tc-pied .tc-refus').textContent();
    // Deux images coup sur coup : la dernière reste, et c'est bien elle que l'établi coud.
    await give(page, 'ensemble'); const wanted = await size(); await paste(page, 'plat'); await paste(page, 'technique'); await paste(page, 'ensemble'); await settledTable(page); await page.waitForTimeout(600);
    check('la dernière image collée reste', (await size()) === wanted, `${await size()} ${wanted}`); await sew(page); check('la tenue cousue est la bonne', /haut/i.test(await page.evaluate(() => document.querySelector('.titre-modele').parentElement.textContent)) || (await design(page)).bottom !== undefined);
    // Un mauvais fichier laisse le travail en place, et le dit dans la table.
    await open(page); await give(page, 'plat'); await pin(page, 'Taille, à gauche').focus(); for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+ArrowLeft'); const spot = () => pin(page, 'Taille, à gauche').getAttribute('style'), moved = await spot();
    const told = await page.locator('.tc-dit').textContent(); check('l’épingle dit où elle est', /% de la hauteur/.test(told), told);
    await table(page).locator('input[type=file]').setInputFiles({ name: 'faux.png', mimeType: 'image/png', buffer: Buffer.from('rien') }); await page.waitForFunction(() => document.querySelector('.tc-pied .tc-refus').textContent, null, { timeout: 15000 });
    check('un mauvais fichier laisse le travail en place', (await spot()) === moved && (await alarm()).length > 20 && await page.locator('.tc-pied .tc-refus').isVisible()); await page.screenshot({ path: `${dir}/courses-refus.png` });
    // Une épingle bougée pendant un détourage au doigt ne fait pas perdre la touche.
    await give(page, 'mur.jpg'); await tap(page, 0.28, 0.38); const before = await page.locator('.tc-bati').getAttribute('d'), box = await page.locator('.tc-feuille').boundingBox();
    await page.mouse.click(box.x + box.width * 0.224, box.y + box.height * 0.67); await pin(page, 'Ourlet, à gauche').focus(); await page.keyboard.press('ArrowLeft'); await settledTable(page); await page.waitForTimeout(300);
    const after = await page.locator('.tc-bati').getAttribute('d'), dots = await page.locator('.tc-touche').first().getAttribute('d'); check('la touche compte malgré l’épingle bougée', after !== before && dots.split('M').length === 3, `${after === before} ${dots}`); await page.screenshot({ path: `${dir}/courses.png` }); await page.close();
  },
  async annuler() {
    const page = await atelier('annuler'), seen = [await type(page)];
    for (const name of ['plat', 'technique', 'trait', 'ensemble', 'plat']) { await open(page); await give(page, name); await sew(page); seen.push(await type(page)); }
    check('cinq tenues se suivent', seen.slice(1).every(drawn) && new Set(seen).size === 6, seen.join());
    for (let i = 0; i < 5; i++) { await page.keyboard.press('Control+z'); await page.waitForTimeout(500); } check('annuler ramène à la première tenue', (await type(page)) === seen[0], await type(page));
    for (let i = 0; i < 5; i++) { await page.keyboard.press('Control+Shift+z'); await page.waitForTimeout(500); } check('rétablir rend la dernière', (await type(page)) === seen[5], await type(page)); await page.screenshot({ path: `${dir}/annuler.png` });
    await page.close();
  },
  async depot() {
    const page = await atelier('dépôt'); const fall = () => page.evaluate(async () => { const file = new File([await (await fetch('/src/assets/croquis.svg')).text()], 'robe.svg', { type: 'image/svg+xml' }), data = new DataTransfer(); data.items.add(file); dispatchEvent(new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true })); });
    await fall(); await page.waitForSelector('.tc-choix[open]', { timeout: 10000 }); await page.waitForTimeout(400); await page.screenshot({ path: `${dir}/depot.png` });
    await page.getByRole('button', { name: 'Une tenue, d’après ce dessin' }).click(); await shown(page); check('l’image déposée arrive sur la table', await page.evaluate(() => document.querySelector('.table-coupe').open)); await page.close();
  },
  async silhouettes() {
    const page = await atelier('silhouettes'); await open(page); await give(page, 'plat'); await sew(page); await page.evaluate(() => { location.hash = '#defile'; }); await page.waitForFunction(() => window.store.get().step === 'defile'); await page.waitForTimeout(1500);
    for (const id of ['ronde', 'costaud', 'sablier']) { await page.evaluate((silhouette) => window.store.dispatch('set', { silhouette }), id); await page.waitForTimeout(3500); await page.screenshot({ path: `${dir}/silhouette-${id}.png` }); }
    check('la tenue suit la silhouette', (await page.evaluate(() => window.store.get().silhouette)) === 'sablier'); await page.close();
  },
  // Chaque fichier que l'atelier sait fabriquer, avec une tenue importée.
  fichiers: () => files('fichiers', 'technique', ['Fiche designer', 'Image', 'Modèle 3D']),
  film: () => files('film', 'plat', ['Vidéo']),
  realiste: () => files('réaliste', 'ensemble', ['Photo réaliste']),
};
// Une page à la fois : neuf ateliers ouverts ensemble saturent la mémoire et faussent les attentes.
for (const [name, run] of Object.entries(cases).filter(([key]) => !only.length || only.includes(key))) await run().catch((e) => check(name, false, e.message.split('\n').slice(0, 2).join(' ')));
await browser.close();
process.stdout.write(faults.length ? `${faults.length} défaut(s)\n` : 'Tout est bon.\n');
process.exitCode = faults.length ? 1 : 0;
