// Parcours complet dans un vrai Chrome, avec une image par étape : node scripts/parcours.mjs dossier [largeur hauteur] [adresse]
import { chromium } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import { MANNEQUINS, SETS } from '../src/config.js';

const [dir, width = 1440, height = 900, base = 'http://localhost:5199/'] = process.argv.slice(2);
const w = Number(width), h = Number(height), mobile = w < 700;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const faults = [];

// Une page neuve et ses gestes. Les trois parties du parcours se jouent en même temps, chacune dans la sienne.
async function visit(hash = '') {
  const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: mobile ? 2 : 1 });
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && faults.push(`${m.type()} ${m.text().slice(0, 300)}`));
  page.on('pageerror', (e) => faults.push(`ERREUR ${e.message}`));
  await page.goto(`${base}${hash}`);
  await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 90000 });
  return {
    page,
    shot: (name) => page.screenshot({ path: `${dir}/p${name}.png` }),
    overflow: () => page.evaluate(() => [...document.querySelectorAll('.entete *, .etiquette *, .accueil *, .pied *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 1 || r.left < -1); }).map((e) => `${e.tagName}.${e.className}`).slice(0, 5)),
    press: (name) => page.getByRole('button', { name, exact: true }).click(),
    select: (name) => page.getByRole('radio', { name, exact: true }).check(),
  };
}

// La visite : molette ou doigt, clavier, nœuds du fil, robe touchée, puis passage à l'atelier et retour.
async function tour() {
  const { page, shot, overflow, press } = await visit();
  const at = (stop) => page.waitForFunction((n) => { const { stop, moving, t } = window.house.entrance.voyage; return !moving && stop === n && t === n; }, stop, { timeout: 15000 }).catch(() => faults.push(`halte ${stop} jamais atteinte`));
  const check = async (stop) => {
    await at(stop); await page.waitForTimeout(1300); await shot(`0-${stop}`);
    faults.push(...(await overflow()).map((x) => `déborde (halte ${stop}) ${x}`));
    const live = await page.evaluate(() => [...document.querySelectorAll('.halte')].filter((n) => !n.inert).map((n) => n.dataset.halte));
    if (live.length !== 1) faults.push(`halte ${stop} : ${live.length} légendes actives`);
  };
  await page.waitForTimeout(3200); await check(0);
  if (mobile) {
    const finger = await page.context().newCDPSession(page), touch = (type, y) => finger.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: w / 2, y }] });
    await touch('touchStart', h * 0.6); for (let i = 1; i <= 8; i++) await touch('touchMove', h * (0.6 - i * 0.03)); await touch('touchEnd');
  } else { await page.mouse.move(w / 2, h / 2); await page.mouse.wheel(0, 120); }
  await check(1);
  await page.keyboard.press('ArrowDown'); await check(2);
  await page.keyboard.press('PageDown'); await check(3);
  const [x, y] = await page.evaluate(() => { const { salon, camera } = window.house.entrance.world, p = salon.figures[3].root.position.clone(); p.y = 0.7; p.project(camera); return [(p.x + 1) * innerWidth / 2, (1 - p.y) * innerHeight / 2]; });
  if (mobile) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
  await page.waitForTimeout(500);
  if (!await page.locator('.bain.la').textContent().catch(() => '')) faults.push('La robe touchée ne change pas de teinture');
  await press('Le défilé'); await check(4);
  await press('L’atelier'); await check(5);
  await press('Ouvrir l’atelier');
  await page.waitForFunction(() => window.store.get().step === 'tenue' && document.querySelector('#rideau').hidden && !document.querySelector('.voile.plein'));
  await page.goBack(); await page.waitForFunction(() => window.store.get().step === 'accueil'); await check(0);
  await page.close();
}

async function fitting() {
  const { page, shot, overflow, press, select } = await visit();
  await press('Aller à l’atelier');
  await page.waitForFunction(() => window.store.get().step === 'tenue', null, { timeout: 60000 });
  await select('Finitions'); await select('Griffe'); await press('Écrire un nom'); await page.waitForTimeout(5000); await shot(2);
  await press('Poser sur la tenue'); await page.waitForTimeout(1600); await shot(3); await page.waitForTimeout(3800); await shot(4);
  faults.push(...(await overflow()).map((x) => `déborde (tenue) ${x}`));
  // L'atelier s'ouvre sur une robe : la suite se joue sur la chemise.
  await select('Chemise'); await page.waitForFunction(() => !window.studio.timeline.busy);
  await select('Style');
  await select('Ample');
  await select('Tissus'); await select('Lin');
  await select('Finitions'); await select('Garnitures'); await select('Passepoil'); await page.waitForTimeout(1900); await shot('4-finitions');
  faults.push(...(await overflow()).map((x) => `déborde (finitions) ${x}`));
  await select('Style'); await page.waitForTimeout(600); await shot('4-style');
  faults.push(...(await overflow()).map((x) => `déborde (style) ${x}`));
  const download = page.waitForEvent('download');
  await press('Télécharger la fiche designer');
  const board = await download;
  const bytes = await readFile(await board.path());
  if (bytes.toString('ascii',1,4) !== 'PNG' || bytes.readUInt32BE(16) !== 2000 || bytes.readUInt32BE(20) !== 2500) faults.push('Fiche designer invalide');
  await page.waitForFunction(() => !document.querySelector('dialog[open]'));
  if (!await page.evaluate(() => {
    const { coupe, tissu, galon } = window.store.get().design;
    return coupe === 'ample' && tissu === 'mat' && galon === 'filet' && window.studio.garment.group.parent === window.studio.scene;
  })) faults.push('Tenue perdue après la fiche');
  await select('Sorti');
  await select('Short');
  for (const model of ['T-shirt', 'Polo', 'Tunique']) {
    await select(model);
    await page.waitForFunction(() => !window.studio.timeline.busy);
    faults.push(...(await overflow()).map((x) => `déborde (${model}) ${x}`));
  }
  await select('Maillot'); await select('Tissus'); await select('Mesh'); await select('Style'); await select('Rentré');
  if (!await page.evaluate(() => window.studio.mannequin.meshes.trousers.visible && Object.entries(window.studio.mannequin.meshes).some(([name, mesh]) => /^(belt|ceinture)/i.test(name) && mesh.visible))) faults.push('Maillot rentré sans pantalon ou ceinture');
  await page.waitForTimeout(2500); await shot('4-maillot');
  faults.push(...(await overflow()).map((x) => `déborde (maillot) ${x}`));
  // La robe se porte seule : ni bas, ni ceinture, ni choix de port. Le haut suivant retrouve les siens.
  await select('Robe'); await page.waitForFunction(() => !window.studio.timeline.busy); await page.waitForTimeout(2500); await shot('4-robe');
  if (!await page.evaluate(() => {
    const { meshes } = window.studio.mannequin, { design } = window.store.get();
    return design.port === 'libre' && window.studio.garment.type === 'robe' && !Object.entries(meshes).some(([name, mesh]) => /^(trousers|shorts|ceinture|derby)/.test(name) && mesh.visible);
  })) faults.push('Robe mal habillée');
  if (await page.getByRole('radio', { name: 'Rentré', exact: true }).isVisible()) faults.push('La robe propose encore de se rentrer');
  faults.push(...(await overflow()).map((x) => `déborde (robe) ${x}`));
  await select('Chemise'); await select('Cintrée'); await select('Tissus'); await select('Popeline'); await select('Finitions'); await select('Contraste');
  await page.waitForTimeout(2100);
  await press('Lancer le défilé');
  await page.waitForFunction(() => window.store.get().step === 'defile' && window.studio.runway.open === 1);
  await page.close();
}

async function show() {
  const { page, shot, overflow, press, select } = await visit('#defile');
  await page.waitForTimeout(5000); await shot(5);
  faults.push(...(await overflow()).map((x) => `déborde (défilé) ${x}`));
  await select('Catalogue');
  await page.waitForTimeout(2000); await shot('5-catalogue');
  faults.push(...(await overflow()).map((x) => `déborde (catalogue) ${x}`));
  // Chaque pose se tient sur le socle, chaque finition s'applique.
  const standing = () => page.evaluate(() => window.studio.mannequin.stand.root.visible);
  for (const pose of ['Vitrine', 'Pas croisé']) {
    await select(pose); await page.waitForTimeout(1300); await shot(`5-${pose === 'Vitrine' ? 'vitrine' : 'croise'}`);
    if (!await standing()) faults.push(`Socle absent : ${pose}`);
  }
  for (const { id, label } of MANNEQUINS) {
    await select(label); await page.waitForTimeout(250);
    if (await page.evaluate(() => window.store.get().mannequin) !== id) faults.push(`Finition non appliquée : ${label}`);
  }
  await shot('5-chrome'); await select('Blanc mat');
  // Activer les trois décors depuis l'interface et attendre la fin réelle des fondus.
  await page.getByRole('radio', { name: 'Poser', exact: true }).check();
  for (const [id, { label }] of Object.entries(SETS)) {
    await page.getByRole('radio', { name: label, exact: true }).check();
    await page.waitForFunction((id) => window.store.get().set === id && !window.studio.timeline.busy, id);
    if (await page.evaluate(() => window.studio.renderer.getContext().getError()) !== 0) faults.push(`WebGL : ${id}`);
    await shot(`5-${id}`);
  }
  await page.getByRole('radio', { name: 'Défiler', exact: true }).check();
  await page.waitForFunction(() => window.studio.runway.open === 1);
  if (await standing()) faults.push('Le socle reste sur la piste');
  await shot('5-piste');
  await press('Collection'); await page.waitForTimeout(5000); await shot(6);
  faults.push(...(await overflow()).map((x) => `déborde (collection) ${x}`));
  const stats = await page.evaluate(() => window.loop && { finesse: window.loop.ratio, triangles: window.studio.renderer.info.render.triangles });
  await page.close();
  return stats;
}

// Une seule partie à la demande : PARTIE=visite, essayage ou defile.
const parts = { defile: show, essayage: fitting, visite: tour }, only = process.env.PARTIE;
const [stats] = await Promise.all((only ? [parts[only]] : Object.values(parts)).map((part) => part()));
console.log(JSON.stringify({ stats, faults }, null, 1));
await browser.close();
if (faults.length) process.exitCode = 1;
