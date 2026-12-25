// Vérifie le rendu réaliste comme un visiteur : départ, réglages, caméra, changement de tenue, photo, abandon, sortie sans fuite.
// node scripts/rendu.mjs [adresse] — GPU : ANGLE_API=d3d11 (par défaut, comme Chrome sous Windows) ou vulkan.
import { chromium } from 'playwright-core';

const base = process.argv[2] ?? 'http://localhost:5199/', checks = [];
let step = 'départ';
const check = (name, ok, detail = '') => { step = name; checks.push(Boolean(ok)); console.log(`${ok ? 'ok ' : 'NON'} ${name}${detail === '' ? '' : ` (${detail})`}`); };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [`--use-angle=${process.env.ANGLE_API ?? 'd3d11'}`, '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1240, height: 700 }, acceptDownloads: true }), errors = [];
const note = (text) => { errors.push(text); console.log(`    erreur après « ${step} » : ${text.replace(/\s+/g, ' ').slice(0, 200)}`); };
page.on('pageerror', (e) => note(e.message)); page.on('console', (m) => m.type() === 'error' && note(m.text()));
const until = (fn, arg, timeout = 30000) => page.waitForFunction(fn, arg, { timeout });
const samples = () => page.evaluate(() => rendu.tracer?.samples ?? 0), phase = () => page.evaluate(() => rendu.phase);
const passes = (n) => until((k) => rendu.phase === 'calcul' && rendu.tracer.samples >= k, n);
const set = (patch) => page.evaluate((p) => store.dispatch('set', p), patch);
const memory = () => page.evaluate(() => ({ ...studio.renderer.info.memory }));

try {
  await page.goto(`${base.replace(/\/$/, '')}/#tenue`);
  await until(() => window.studio?.wardrobe.dressed && !studio.timeline.busy, null, 40000);
  await page.waitForTimeout(600);
  let t = Date.now();
  await page.getByRole('radio', { name: 'Rendu réaliste' }).check({ force: true });
  check('la bande de réglages s’ouvre', await page.locator('.rendu').isVisible());
  await passes(12); check('les rayons arrivent', true, `${((Date.now() - t) / 1000).toFixed(1)} s`);
  const drawn = () => page.evaluate(() => { rendu.render(); const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.drawImage(studio.renderer.domElement, 0, 0, 64, 64); const d = x.getImageData(0, 0, 64, 64).data; let sum = 0; const seen = new Set(); for (let i = 0; i < d.length; i += 4) { sum += d[i] + d[i + 1] + d[i + 2]; seen.add(`${d[i] >> 3},${d[i + 1] >> 3},${d[i + 2] >> 3}`); } return { mean: Math.round(sum / 3 / 4096), tones: seen.size }; });
  await page.waitForTimeout(700); const first = await drawn(); check('l’image n’est ni noire, ni brûlée, ni unie', first.mean > 12 && first.mean < 215 && first.tones > 60, `moyenne ${first.mean}, ${first.tones} tons`);

  // Réglages : chacun repart de zéro, sans tout remonter.
  for (const [label, value] of [['Lumière', '90'], ['Flou', '80']]) {
    await passes(8); const before = await samples(), at = Date.now();
    const after = await page.getByLabel(label, { exact: true }).evaluate(async (input, v) => { input.value = v; input.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); }); return rendu.tracer.samples; }, value);
    check(`${label} : le calcul reprend`, after < before && (await phase()) === 'calcul', `${before} → ${after}`);
    await passes(8); check(`${label} : sans remontage`, Date.now() - at < 5000, `${Date.now() - at} ms`);
  }
  const zoom = () => page.evaluate(() => studio.rig.camera.projectionMatrix.elements[5]), wide = await zoom(); await page.getByRole('radio', { name: '70' }).check({ force: true }); await page.waitForTimeout(900);
  check('focale : le cadre change', (await zoom()) > wide * 1.2, `${wide.toFixed(2)} → ${(await zoom()).toFixed(2)}`); await passes(4);

  // Caméra : l'image ordinaire répond pendant le geste, les rayons reprennent ensuite.
  const from = await page.evaluate(() => studio.rig.angles.az); await page.mouse.move(300, 330); await page.mouse.down(); await page.mouse.move(380, 330, { steps: 8 });
  check('la caméra tourne', Math.abs((await page.evaluate(() => studio.rig.angles.az)) - from) > 0.1, `${await samples()} passe`); await page.mouse.up();
  await passes(8); check('le calcul repart après le geste', true);

  // Changements rapprochés : seul le dernier compte.
  const held = await memory();
  for (const mannequin of ['laque', 'chrome', 'craie', 'laque']) { await set({ mannequin }); await page.waitForTimeout(1150); }
  await passes(8); check('quatre changements d’affilée', (await phase()) === 'calcul');
  await set({ set: 'nuit' }); await passes(8); check('nouveau décor', (await phase()) === 'calcul');
  await page.waitForTimeout(300); const later = await memory();
  check('la mémoire ne grossit pas', later.geometries <= held.geometries + 6 && later.textures <= held.textures + 6, `géométries ${held.geometries} → ${later.geometries}, textures ${held.textures} → ${later.textures}`);

  // Photo : abandonnée, puis menée au bout.
  await page.getByRole('button', { name: 'Photo réaliste' }).first().click(); await page.waitForTimeout(2500);
  await page.locator('dialog[open] button', { hasText: 'Annuler' }).click(); await until(() => !document.querySelector('dialog[open]')); check('la photo s’abandonne', true);
  await passes(4); check('le rendu à l’écran reprend', true);
  t = Date.now(); const wait = page.waitForEvent('download', { timeout: 90000 });
  await page.getByRole('button', { name: 'Photo réaliste' }).first().click(); const file = await wait;
  check('la photo est enregistrée', file.suggestedFilename().endsWith('photo-realiste.png'), `${((Date.now() - t) / 1000).toFixed(1)} s`);

  // Sorties.
  await set({ step: 'logo' }); await page.waitForTimeout(500); check('tambour de la griffe : retour à la matière', (await page.evaluate(() => document.body.dataset.vue)) !== 'rendu' && !(await page.locator('.rendu').isVisible()));
  check('tambour de la griffe : le mode est grisé', await page.getByRole('radio', { name: 'Rendu réaliste' }).isDisabled());
  check('aucune erreur dans la console', errors.length === 0, errors[0]?.slice(0, 300) ?? '');
} catch (e) { check('parcours complet', false, `${e.message.split('\n')[0]} — phase ${await phase().catch(() => '?')} ${errors[0] ?? ''}`); } finally { await browser.close(); }
console.log(`${checks.filter(Boolean).length}/${checks.length}`);
process.exit(checks.every(Boolean) ? 0 : 1);
