// Cas difficiles, rejoués dans Chrome : caméra annulée, encodeur absent, texte vide, dépôt pendant un tournage, clavier.
// Usage : node scripts/robustesse.mjs [http://localhost:5199/]
import { chromium } from 'playwright-core';

const base = process.argv[2] ?? 'http://localhost:5199/', faults = [];
const check = (name, ok) => { process.stdout.write(`${ok ? 'ok   ' : 'ÉCHEC'} ${name}\n`); if (!ok) faults.push(name); };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
page.on('pageerror', (e) => check(`aucune erreur (${e.message})`, false));
// La caméra simulée de Chrome s'arrête seule : on fournit un flux stable, accordé avec retard comme une vraie demande.
await page.addInitScript(() => {
  window.streams = [];
  navigator.mediaDevices.getUserMedia = async () => {
    await new Promise((r) => setTimeout(r, 1200));
    const c = Object.assign(document.createElement('canvas'), { width: 640, height: 480 }), ctx = c.getContext('2d'), s = c.captureStream(15);
    setInterval(() => { ctx.fillStyle = `hsl(${performance.now() / 20} 50% 50%)`; ctx.fillRect(0, 0, 640, 480); }, 66);
    window.streams.push(s); return s;
  };
});
await page.goto(`${base}#tenue`);
await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 90000 });
const tab = (name) => page.getByRole('button', { name, exact: true }).first().click();
const notice = () => page.locator('#avis').textContent();
const live = () => page.evaluate(() => window.streams.filter((s) => s.getTracks().some((t) => t.readyState === 'live')).length);

// Le tambour n'est plus une étape du ruban : on y va par son adresse, comme avec « Écrire un nom ».
const hoop = async () => { await page.evaluate(() => { location.hash = '#logo'; }); await page.waitForFunction(() => window.store.get().step === 'logo'); };
await tab('Défilé'); await page.waitForTimeout(5000);
const effect = page.locator('label[for="effet-fenetre"]');
const follow = page.getByRole('button', { name: 'Suivre ma tête avec la caméra' });
await effect.click(); await follow.click();
await page.getByRole('button', { name: 'Arrêter la caméra' }).waitFor({ timeout: 20000 }); await page.waitForTimeout(2000);
check('caméra allumée à la demande, et elle le reste', (await live()) === 1);
await hoop(); await page.waitForTimeout(500);
check('caméra éteinte en quittant le défilé', (await live()) === 0);
await tab('Défilé'); await page.waitForTimeout(1500);
await follow.click(); await page.waitForTimeout(300); await effect.click(); await page.waitForTimeout(2500);
check('caméra éteinte si l’effet est coupé pendant la demande', (await live()) === 0);
await effect.click(); await follow.click(); await page.waitForTimeout(4000);
await page.evaluate(() => { const [t] = window.streams.at(-1).getTracks(); t.stop(); t.dispatchEvent(new Event('ended')); });
check('caméra débranchée : message et bouton à jour', (await notice()).includes('s’est arrêtée') && await follow.isVisible());
await hoop(); await page.waitForTimeout(500);

await page.locator('#nom-logo').fill(String.fromCharCode(0x200b)); await page.waitForTimeout(1500);
check('texte vide refusé avec un message', (await notice()).includes('vide'));
check('le logo précédent est gardé', await page.evaluate(() => window.store.get().logo.kind !== 'texte'));
await page.locator('#nom-logo').fill('Atelier'); await page.waitForTimeout(2500);
check('texte normal brodé', await page.evaluate(() => window.store.get().logo.text === 'Atelier'));

await page.getByRole('button', { name: 'Poser sur la tenue' }).focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(6000);
check('le clavier repart du titre', await page.evaluate(() => document.activeElement.tagName === 'H2' && document.activeElement.textContent === 'La tenue'));
await page.evaluate(() => { const { store } = window; store.dispatch('setDesign', { type: 'maillot' }); store.dispatch('set', { tab: 'flocage' }); });
const name = page.locator('#flocage-nom');
await name.fill('MARTIN'); await name.evaluate((n) => n.setSelectionRange(2, 2)); await page.keyboard.type('xy');
check('le curseur reste au milieu du nom', (await name.inputValue()) === 'MAXYRTIN' && (await name.evaluate((n) => n.selectionStart)) === 4);
await name.evaluate((n) => { n.dispatchEvent(new CompositionEvent('compositionstart')); n.value = 'MAXYRTINé'; });
await page.evaluate(() => window.store.dispatch('set', { part: 'second' }));
check('une saisie composée n’est pas effacée', (await name.inputValue()) === 'MAXYRTINé');
await name.evaluate((n) => n.dispatchEvent(new CompositionEvent('compositionend')));
check('elle est gardée à la fin de la composition', await page.evaluate(() => window.store.get().design.nom === 'MAXYRTINÉ'));

// Sans encodeur vidéo : message clair, et le son n'est plus retenu.
await tab('Défilé'); await page.waitForTimeout(1500);
await page.evaluate(() => { VideoEncoder.isConfigSupported = async (config) => ({ supported: false, config }); });
await page.getByRole('button', { name: /^Vidéo/ }).click();
await page.waitForFunction(() => document.querySelector('#avis').textContent.includes('encoder'), null, { timeout: 60000 });
check('sans encodeur, l’atelier reprend', await page.evaluate(() => !window.loop.paused && !document.querySelector('#tournage').open));
await page.reload(); await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 90000 }); await page.waitForTimeout(5000);

// Dépôt et retour arrière pendant un tournage, puis annulation.
await page.getByRole('button', { name: /^Vidéo/ }).click();
await page.waitForFunction(() => document.querySelector('#tournage')?.open && document.querySelector('#tournage progress')?.value > 0, null, { timeout: 60000 });
const before = await page.evaluate(() => ({ logo: window.store.get().logo, step: window.store.get().step }));
await page.evaluate(() => { const data = new DataTransfer(); data.items.add(new File(['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><rect width="9" height="9" fill="red"/></svg>'], 'x.svg', { type: 'image/svg+xml' })); window.dispatchEvent(new DragEvent('drop', { dataTransfer: data, cancelable: true })); history.back(); });
await page.waitForTimeout(1500);
check('rien ne change pendant un tournage', await page.evaluate((b) => document.querySelector('#tournage').open && JSON.stringify(b.logo) === JSON.stringify(window.store.get().logo) && b.step === window.store.get().step, before));
await page.locator('#tournage').getByRole('button', { name: 'Annuler' }).click();
await page.waitForFunction(() => !document.querySelector('#tournage').open, null, { timeout: 60000 });
check('annulation propre', await page.evaluate(() => !window.loop.paused));

// SVG sans type déclaré, et image démesurée.
const drop = (type) => page.evaluate((kind) => { const data = new DataTransfer(); data.items.add(new File(['<svg xmlns="http://www.w3.org/2000/svg" width="90" height="90" viewBox="0 0 9 9"><circle cx="4.5" cy="4.5" r="3" fill="red"/></svg>'], 'rond.svg', { type: kind })); window.dispatchEvent(new DragEvent('drop', { dataTransfer: data, cancelable: true })); }, type);
// Hors du tambour, l'atelier demande d'abord ce qu'on fait de l'image.
const asGriffe = () => page.getByRole('button', { name: /^Une griffe/ }).click({ timeout: 8000 });
await drop(''); if (await page.evaluate(() => window.store.get().step !== 'logo')) await asGriffe(); await page.waitForTimeout(2500);
check('SVG sans type accepté', await page.evaluate(() => window.store.get().logo.kind === 'fichier' && window.store.get().step === 'logo'));
await page.evaluate(() => { const data = new DataTransfer(); data.items.add(new File(['<svg xmlns="http://www.w3.org/2000/svg" width="20000" height="20000" viewBox="0 0 9 9"><rect x="2" y="2" width="5" height="5" fill="navy"/></svg>'], 'grand.svg', { type: 'image/svg+xml' })); window.dispatchEvent(new DragEvent('drop', { dataTransfer: data, cancelable: true })); });
await page.waitForTimeout(3000);
check('SVG très grand accepté', await page.evaluate(() => window.store.get().logo.vector === true && !document.querySelector('#avis').textContent.includes('trop grande')));
await browser.close();
process.stdout.write(faults.length ? `${faults.length} défaut(s)\n` : 'Tout est bon.\n');
process.exitCode = faults.length ? 1 : 0;
