// Vérifie les commandes de la vue comme un visiteur : repère, modes d'affichage, griffe au clavier, annuler et rétablir.
// node scripts/commandes.mjs [adresse]
import { chromium } from 'playwright-core';

const base = process.argv[2] ?? 'http://localhost:5199/', checks = [];
const check = (name, ok, detail = '') => { checks.push(ok); console.log(`${ok ? 'ok ' : 'NON'} ${name}${detail ? ` (${detail})` : ''}`); };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } }), errors = [];
page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const near = (a, b, d) => Math.abs(a - b) < d;

try {
  await page.goto(`${base}#tenue`);
  await page.waitForFunction(() => window.studio?.wardrobe.dressed && !studio.timeline.busy, null, { timeout: 40000 });
  await page.evaluate(() => store.dispatch('set', { tab: 'logo', logoId: store.get().design.zones[0] }));
  await page.waitForTimeout(1200);
  const spot = () => page.evaluate(() => { const s = store.get(); return { ...s.placements[s.design.type]?.[s.logoId] ?? s.placements[s.logoId], all: JSON.stringify(s.placements) }; });
  const centre = () => page.evaluate(() => studio.pick.centre(store.get().logoId));
  const angles = () => page.evaluate(() => studio.rig.angles);

  // Vues franches.
  await page.keyboard.press('Digit1'); await page.waitForTimeout(1300);
  let a = await angles(); check('touche 1 : de face', near(a.az % (2 * Math.PI), 0, 0.02) && near(a.el, 0, 0.02), `${a.az.toFixed(2)} ${a.el.toFixed(2)}`);
  await page.getByRole('button', { name: 'Vue : profil droit' }).click(); await page.waitForTimeout(1300);
  a = await angles(); check('repère : de profil', near(a.az, Math.PI / 2, 0.03), a.az.toFixed(2));
  await page.keyboard.press('Digit1'); await page.waitForTimeout(1300);

  // Griffe : déplacer, tourner, agrandir.
  const before = await spot(), [x, y] = await centre();
  await page.mouse.move(x, y); await page.keyboard.press('g'); await page.mouse.move(x - 40, y + 30, { steps: 6 }); await page.waitForTimeout(80);
  const moved = await centre(); check('G : la griffe suit la souris', near(moved[0], x - 40, 8) && near(moved[1], y + 30, 8), moved.map(Math.round).join(' '));
  check('G : l’état est annoncé', await page.locator('.vue-etat').isVisible());
  await page.keyboard.press('Escape'); await page.waitForTimeout(80);
  check('Échap : elle revient', (await spot()).all === before.all && !(await page.locator('.vue-etat').isVisible()));
  check('Échap : rien à annuler', await page.getByRole('button', { name: 'Annuler', exact: true }).isDisabled());
  await page.keyboard.press('g'); await page.mouse.move(x - 25, y + 25, { steps: 4 }); await page.getByRole('button', { name: 'Renoncer' }).focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(80);
  check('Renoncer au clavier : elle revient', (await spot()).all === before.all); await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('g'); await page.mouse.move(x - 30, y + 20, { steps: 5 }); await page.mouse.click(x - 30, y + 20);
  const placed = await spot(); check('clic : elle reste', placed.all !== before.all);
  await page.keyboard.press('r'); await page.keyboard.type('45'); await page.waitForTimeout(60); await page.keyboard.press('Enter');
  const turned = await spot(); check('R 45 Entrée : elle tourne de 45°', near(Math.abs((turned.angle ?? 0) - (placed.angle ?? 0)), 45, 0.5), `${turned.angle}`);
  await page.keyboard.press('s'); await page.keyboard.type('1,5'); await page.waitForTimeout(60); await page.keyboard.press('Enter');
  const grown = await spot(); check('S 1,5 Entrée : elle grandit', grown.width > (turned.width ?? 0), `${grown.width?.toFixed(3)}`);

  // Annuler, rétablir.
  await page.keyboard.press('Control+z'); check('Ctrl Z : la taille revient', (await spot()).all === turned.all);
  await page.keyboard.press('Control+z'); await page.keyboard.press('Control+z'); check('Ctrl Z deux fois : départ retrouvé', (await spot()).all === before.all);
  await page.keyboard.press('Control+Shift+z'); check('Ctrl Maj Z : la griffe repart', (await spot()).all === placed.all);

  // Modes d'affichage.
  const mode = () => page.evaluate(() => document.body.dataset.vue);
  for (const [label, id] of [['Fil de fer', 'fil'], ['Argile', 'argile'], ['Matière', 'matiere']]) {
    await page.getByRole('radio', { name: label }).check({ force: true }); await page.waitForTimeout(500);
    check(`mode ${label}`, (await mode()) === id);
  }
  const clean = await page.evaluate(() => { let bad = 0; studio.scene.traverse((o) => [o.material].flat().forEach((m) => { if (m?.wireframe) bad += 1; })); return bad === 0 && studio.scene.background !== null; });
  check('retour en Matière : rien ne reste en fil de fer', clean);
  await page.keyboard.press('Escape');
  await page.evaluate(() => store.dispatch('set', { step: 'logo' })); await page.waitForTimeout(300);
  check('tambour de la griffe : pas d’outils de placement', !(await page.locator('.vue-griffe').isVisible()));
  check('aucune erreur dans la console', errors.length === 0, errors[0]?.slice(0, 200));

  // Au doigt : la griffe ne saute pas quand le doigt se pose, et suit ensuite.
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await phone.goto(`${base}#tenue`); await phone.waitForFunction(() => window.studio?.wardrobe.dressed && !studio.timeline.busy, null, { timeout: 40000 });
  await phone.evaluate(() => store.dispatch('set', { tab: 'logo', logoId: store.get().design.zones[0] })); await phone.waitForTimeout(1800);
  const cdp = await phone.context().newCDPSession(phone), touch = (type, ...p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p.length ? [{ x: p[0], y: p[1] }] : [] });
  const heart = () => phone.evaluate(() => studio.pick.centre(store.get().logoId)), [hx, hy] = await heart();
  await phone.getByRole('button', { name: 'Déplacer' }).tap(); await touch('touchStart', hx - 30, hy + 40); await phone.waitForTimeout(80);
  const still = await heart(); check('doigt posé : la griffe ne saute pas', near(still[0], hx, 3) && near(still[1], hy, 3), `${Math.round(hx)} ${Math.round(hy)} → ${still.map(Math.round).join(' ')}`);
  for (let i = 1; i <= 6; i++) await touch('touchMove', hx - 30 - 3 * i, hy + 40 + 3 * i);
  await phone.waitForTimeout(80); const slid = await heart(); check('doigt glissé : elle suit', near(slid[0], hx - 18, 8) && near(slid[1], hy + 18, 8), `→ ${slid.map(Math.round).join(' ')}`);
  await touch('touchEnd'); await phone.getByRole('button', { name: 'Valider' }).tap(); check('Valider : le geste est fini', !(await phone.locator('.vue-etat').isVisible()));
} catch (e) { check('parcours complet', false, e.message.split('\n')[0]); } finally { await browser.close(); }
console.log(`${checks.filter(Boolean).length}/${checks.length}`);
process.exit(checks.every(Boolean) ? 0 : 1);
