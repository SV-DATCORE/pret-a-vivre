// Le vestiaire comme un visiteur : chaque pièce choisie dans les menus, annulée, gardée, partagée et retrouvée après un rechargement.
// node scripts/essayage.mjs dossier [largeur hauteur] [adresse]
import { chromium } from 'playwright-core';

const [dir, width = 1440, height = 900, base = 'http://localhost:5199/'] = process.argv.slice(2);
if (!dir) throw new Error('Usage : node scripts/essayage.mjs dossier [largeur hauteur] [adresse]');
const w = Number(width), h = Number(height), mobile = w < 700, tag = mobile ? 'mobile' : 'bureau', faults = [];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const SCREEN = { viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 1 };
const check = (name, ok, detail = '') => { process.stdout.write(`${ok ? 'ok ' : 'NON'} ${name}${detail && !ok ? ` : ${detail}` : ''}\n`); if (!ok) faults.push(name); };

async function visit(context, address) {
  const page = await context.newPage();
  page.on('pageerror', (e) => check(`aucune erreur (${e.message})`, false));
  page.on('console', (m) => m.type() === 'error' && check(`aucune erreur (${m.text().slice(0, 200)})`, false));
  await page.goto(address); await page.waitForFunction(() => window.studio?.wardrobe.dressed && !document.querySelector('.voile.plein'), null, { timeout: 60000 });
  return page;
}
const designOf = (page) => page.evaluate(() => window.store.get().design);
// Une pièce tardive se charge d'abord : on attend que le choix soit bien celui de l'écran, tissu posé.
const settled = (page, wanted) => page.waitForFunction((want) => {
  const { design } = window.store.get(), { studio } = window, { garment, lower, jacket, over } = studio.wardrobe;
  // L'état ne suffit pas : la pièce demandée doit être celle que porte le mannequin.
  const shown = garment.type === design.type && (!studio.drapes.has(design.bottom) || (lower && lower === studio.drapes.get(design.bottom))) && (!design.veste || (jacket && over === design.veste));
  return shown && Object.entries(want).every(([k, v]) => (design[k] ?? null) === v) && !studio.timeline.busy && studio.wardrobe.dressed;
}, wanted, { timeout: 20000 }).then(() => true, () => false);

/** Les gestes d'un visiteur sur sa page. */
function gestures(page) {
  const pick = (group, name) => page.getByRole('group', { name: group, exact: true }).locator('label', { hasText: new RegExp(`^${name}$`) }).click({ timeout: 8000 });
  return {
    pick,
    press: (name) => page.getByRole('button', { name, exact: true }).first().click(),
    offered: (group) => page.getByRole('group', { name: group, exact: true }).locator('label:visible').allInnerTexts(),
    async choose(label, group, name, wanted) { await pick(group, name); check(label, await settled(page, wanted), JSON.stringify(await designOf(page))); },
  };
}

// Première visite : tout le vestiaire, pièce après pièce.
async function wardrobe() {
  const page = await visit(await browser.newContext(SCREEN), `${base}#tenue`), { pick, offered, choose } = gestures(page);
  for (const [name, type] of [['Chemisier', 'chemisier'], ['Blouse', 'blouse'], ['Raglan', 'raglan'], ['Bustier', 'bustier'], ['Chemise', 'chemise']]) await choose(`le haut « ${name} » s’essaie`, 'Modèle', name, { type });
  await choose('la chemise se rentre', 'Porté', 'Rentré', { port: 'rentre' });
  await pick('Réglages de la tenue', 'Style');
  for (const [name, bottom] of [['Crayon', 'crayon'], ['Plissée', 'plissee'], ['À godets', 'godets'], ['À étages', 'etages'], ['Sirène', 'sirene'], ['Asymétrique', 'asymetrique'], ['À traîne', 'traine']]) await choose(`la jupe « ${name} » s’essaie`, 'Jupe', name, { bottom });
  check('aucun manteau sur une jupe ample', !(await offered('Par-dessus')).includes('Manteau'));
  for (const [name, bottom] of [['Large', 'large'], ['Combinaison', 'combinaison'], ['Cigarette', 'cigarette']]) await choose(`le pantalon « ${name} » s’essaie`, 'Pantalon', name, { bottom });
  // Une quinzaine de pièces sont passées sur le mannequin : seules celles qu'il porte gardent leur feuille peinte.
  const painted = await page.evaluate(() => [...Object.values(window.studio.garments), ...window.studio.drapes.all(), ...window.studio.vestes.all()].filter((g) => g.material.map.image.width).length);
  check('les pièces rangées rendent leur mémoire', painted <= 3, `${painted} feuilles peintes`);
  await page.close();
}

// Seconde visite : une veste, un pas en arrière, puis la tenue gardée, rechargée et envoyée à quelqu'un.
async function keeping() {
  const context = await browser.newContext(SCREEN), page = await visit(context, `${base}#tenue`), { pick, press, choose } = gestures(page);
  await choose('la chemise se choisit', 'Modèle', 'Chemise', { type: 'chemise' });
  await choose('elle se rentre', 'Porté', 'Rentré', { port: 'rentre' });
  await pick('Réglages de la tenue', 'Style');
  await choose('le pantalon cigarette aussi', 'Pantalon', 'Cigarette', { bottom: 'cigarette' });
  await choose('le blazer se porte par-dessus', 'Par-dessus', 'Blazer', { veste: 'blazer' });
  await page.waitForTimeout(600);
  await choose('le manteau le remplace', 'Par-dessus', 'Manteau', { veste: 'manteau' }); await page.screenshot({ path: `${dir}/essayage-${tag}-manteau.png` });
  await press('Annuler'); check('Annuler rend le blazer', await settled(page, { veste: 'blazer' }));
  await press('Rétablir'); check('Rétablir remet le manteau', await settled(page, { veste: 'manteau' }));
  check('rien ne déborde en largeur', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));

  const made = await designOf(page), same = (a) => Object.keys(made).every((k) => JSON.stringify(a[k]) === JSON.stringify(made[k])), wanted = { veste: 'manteau', bottom: 'cigarette' };
  const alike = async (label, view) => check(label, await settled(view, wanted) && same(await designOf(view)), JSON.stringify(await designOf(view)));
  await press('Défilé'); await press('Garder'); await press('Partager un lien');
  const field = page.getByLabel('Lien de la création').first(); await field.waitFor({ timeout: 10000 });
  const link = await field.inputValue();
  check('le lien tient dans un message', link.length > 40 && link.length < 4000, `${link.length} caractères`);
  await page.waitForTimeout(1200); await page.reload(); await page.waitForFunction(() => window.studio?.wardrobe.dressed, null, { timeout: 60000 });
  await alike('la création en cours revient après un rechargement', page);
  await context.close();

  const friend = await visit(await browser.newContext(SCREEN), link);
  await alike('le lien rouvre la même tenue, sur un autre appareil', friend);
  await friend.screenshot({ path: `${dir}/essayage-${tag}-lien.png` }); await friend.close();
}

await Promise.all([wardrobe(), keeping()]);
await browser.close();
process.stdout.write(faults.length ? `${faults.length} défaut(s)\n` : 'essayage : tout va bien\n'); process.exitCode = faults.length ? 1 : 0;
