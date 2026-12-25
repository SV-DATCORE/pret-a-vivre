// Le carnet de créations, rempli, feuilleté puis dérangé : node scripts/carnet.mjs dossier [adresse] [cas : ordinateur, telephone, dessin, calme]
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const CASES = ['ordinateur', 'telephone', 'dessin', 'calme'];
const [dir, base = 'http://localhost:5199/', ...asked] = process.argv.slice(2), only = asked.length ? asked : CASES, faults = [], unknown = only.filter((name) => !CASES.includes(name));
if (!dir || unknown.length) throw new Error(`Usage : node scripts/carnet.mjs dossier [adresse] [${CASES.join(' ')}]`);
mkdirSync(dir, { recursive: true });
const drawing = (name) => new URL(`../tests/dessins/${name}`, import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
const check = (name, ok, more = '') => { process.stdout.write(`${ok ? 'ok   ' : 'ÉCHEC'} ${name} ${ok ? '' : more}\n`); if (!ok) faults.push(name); };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });

const ready = (page) => page.waitForFunction(() => window.studio?.wardrobe.dressed && !window.studio.fetching && !window.studio.timeline.busy, null, { timeout: 60000 });
async function atelier(tag, options = {}) {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options })).newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', (e) => check(`${tag} : aucune erreur`, false, e.message));
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) check(`${tag} : console muette`, false, m.text().slice(0, 300)); });
  await page.goto(`${base}#tenue`); await ready(page);
  const book = page.locator('dialog.carnet');
  return {
    page, book, shot: (name) => page.screenshot({ path: `${dir}/carnet-${tag}-${name}.jpg`, type: 'jpeg', quality: 88 }),
    button: (name, exact = false) => book.getByRole('button', { name, exact }).filter({ visible: true }).first(),
    where: () => page.locator('.cn-ou').textContent(),
    still: async () => { await page.waitForTimeout(30); await page.waitForFunction(() => !document.querySelector('dialog.carnet').hasAttribute('aria-busy')); await page.waitForTimeout(120); },
    items: () => page.evaluate(() => window.vestiaire.items.map((p) => ({ id: p.id, name: p.name, note: p.note, n: p.versions.map((v) => v.n).join() }))),
    worn: () => page.evaluate(() => { const { page: p, version } = window.vestiaire.current; return version ? `${p.name} ${version.n}` : null; }),
    /** Garde plusieurs tenues à la suite. `suite` : une version de plus sur la même page. */
    fill: (looks) => page.evaluate(async (list) => {
      const { studio, store, vestiaire } = window, wait = () => new Promise((r) => { const go = () => (studio.fetching ? setTimeout(go, 60) : setTimeout(r, 300)); go(); });
      for (const { suite, ...design } of list) { store.dispatch('setDesign', design); await wait(); await vestiaire.keep({ apart: !suite }); }
    }, looks),
    async open() { await page.locator('nav').getByText('Collection', { exact: true }).click(); await page.waitForFunction(() => window.store.get().step === 'exemples'); await page.waitForTimeout(400); await page.getByRole('radio', { name: 'Votre carnet' }).check({ force: true }); await page.getByRole('button', { name: 'Ouvrir le carnet' }).filter({ visible: true }).first().click(); await book.waitFor(); await page.waitForTimeout(500); },
  };
}
const LOOKS = [{ type: 'chemise', corps: 'ivoire' }, { type: 'polo', corps: 'ciel' }, { type: 'robe', corps: 'garance' }, { type: 'robe', corps: 'encre', suite: true }, { type: 'robe', corps: 'malabar', suite: true }];

const tours = {
  async ordinateur(tag) {
    const { page, book, shot, button, where, still, items, worn, fill, open } = await atelier(tag);
    await open(); await shot('vide'); check(`${tag} : un carnet vide propose de garder la tenue`, await button('Garder cette tenue').isVisible());
    await button('Garder cette tenue').click(); await still(); check(`${tag} : la tenue gardée ouvre sa page`, await where() === 'Page 1 sur 1', await where());
    await button('Fermer le carnet').click(); await fill(LOOKS); await open(); await shot('sommaire');
    check(`${tag} : quatre pages au sommaire`, await page.locator('.cn-vignette').count() === 4, String(await page.locator('.cn-vignette').count()));

    await page.locator('.cn-vignette', { hasText: '3 versions' }).click(); await still(); await shot('page');
    check(`${tag} : on arrive sur la robe et ses trois versions`, await page.locator('.cn-versions button').count() === 3 && await where() === 'Page 1 sur 4', await where());
    const note = page.locator('.cn-notes textarea');
    await note.click(); await note.pressSequentially('Ourlet à reprendre', { delay: 12 }); await page.waitForTimeout(1000); check(`${tag} : une note s’enregistre sans quitter la page`, (await items())[0].note === 'Ourlet à reprendre');
    await page.locator('.cn-nom').fill('Robe du mariage'); await note.click(); await page.keyboard.press('Control+End'); await note.pressSequentially(' de deux centimètres.', { delay: 6 });
    // Un vrai clic, au doigt posé puis levé : quitter la note l'enregistre, et le bouton pressé doit rester là pour l'entendre.
    await button('Version 1').click({ delay: 120 }); await page.waitForTimeout(150); const [first] = await items(); check(`${tag} : nom et note écrits ensemble`, first.name === 'Robe du mariage' && first.note === 'Ourlet à reprendre de deux centimètres.', JSON.stringify(first));
    check(`${tag} : la version choisie est à reprendre`, await button('Reprendre la version 1').isVisible());
    // Une note quittée en tournant la page s'écrit pendant le vol : au retour, c'est elle qu'on lit.
    await note.click(); await page.keyboard.press('Control+End'); await note.pressSequentially(' Vite.', { delay: 5 }); await page.locator('.cn-tourner').nth(1).click(); await still(); await page.locator('.cn-tourner').first().click(); await still();
    const kept = await note.inputValue(); await note.click(); await button('Version 1').click(); await page.waitForTimeout(150); check(`${tag} : une note quittée en tournant la page est gardée`, kept.endsWith('Vite.') && (await items())[0].note.endsWith('Vite.'), `${kept} / ${(await items())[0].note}`);
    // Fermé en plein vol, puis rouvert aussitôt : le nouveau carnet n'a rien de l'ancien.
    await page.locator('.cn-tourner').nth(1).click(); await page.waitForTimeout(450); await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'Ouvrir le carnet' }).filter({ visible: true }).first().click(); await page.waitForTimeout(1300);
    check(`${tag} : fermé en plein vol, il se rouvre au sommaire`, await where() === 'Sommaire' && await page.locator('.cn-vignette img').count() === 4 && await page.evaluate(() => document.querySelector('.cn-vol').hidden && [...document.querySelectorAll('.cn-vignette img')].every((i) => i.naturalWidth)), await where());
    await page.locator('.cn-vignette', { hasText: 'mariage' }).click(); await still(); await button('Version 1').click();
    await button('Supprimer', true).click(); await still(); const less = (await items())[0].n; await button('Remettre').click(); await still(); const back = (await items())[0].n;
    check(`${tag} : une version supprimée se remet à sa place`, less === '2,3' && back === '1,2,3', `${less} puis ${back}`);
    await button(/^Supprimer la page/).click(); await still(); const gone = (await items()).length; await button('Remettre').click(); await still();
    check(`${tag} : une page supprimée se remet avec ses notes`, gone === 3 && (await items())[0].note.startsWith('Ourlet'), JSON.stringify(await items()));

    await page.locator('#carnet-titre').focus(); await page.keyboard.press('ArrowRight'); await still(); const second = await where(); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); await still(); await page.waitForTimeout(900); await still();
    check(`${tag} : les flèches tournent les pages, même pressées deux fois`, second === 'Page 2 sur 4' && await where() === 'Sommaire', `${second}, ${await where()}`);

    await page.locator('.cn-vignette', { hasText: 'mariage' }).click(); await still(); await button('Version 1').click(); await button('Comparer', true).click(); await page.waitForFunction(() => !document.querySelector('dialog.carnet').open);
    await page.waitForFunction(() => document.querySelector('.vs')?.hidden === false && document.querySelector('.vs-attente').hidden && document.querySelector('.vs-gardee canvas'), null, { timeout: 9000 }); await page.waitForTimeout(900); await page.waitForFunction(() => document.querySelector('.vs-attente').hidden && !document.querySelector('.vs').classList.contains('tournee')); await page.waitForTimeout(200); await shot('comparer');
    check(`${tag} : comparer mène aux versions, à l’établi`, await page.evaluate(() => { const s = window.store.get(); return s.step === 'tenue' && s.tab === 'etabli' && s.outil === 'versions'; }) && await page.getByRole('button', { name: 'Fermer la comparaison' }).isVisible());
    await page.getByRole('button', { name: 'Fermer la comparaison' }).click(); await shot('etabli');
    check(`${tag} : la tenue portée n’a pas changé`, await worn() === 'Robe du mariage 3', await worn());

    await page.locator('.versions-suite').getByRole('button', { name: 'Ouvrir le carnet' }).click(); await book.waitFor(); await still(); await button('Version 2').click(); await button('Reprendre la version 2').click(); await page.waitForFunction(() => !document.querySelector('dialog.carnet').open); await ready(page);
    check(`${tag} : reprendre une version la remet sur le mannequin`, await worn() === 'Robe du mariage 2' && await page.evaluate(() => window.store.get().design.corps === 'encre'), await worn());
    check(`${tag} : le clavier a où aller`, await page.evaluate(() => document.activeElement && document.activeElement !== document.body));

    await page.evaluate(() => window.vestiaire.flush?.()); const before = JSON.stringify(await items()); await page.reload(); await ready(page); await page.waitForFunction(() => window.vestiaire.items.length);
    check(`${tag} : tout est encore là après un rechargement`, JSON.stringify(await items()) === before, JSON.stringify(await items()));
    await open(); await page.goBack(); check(`${tag} : le bouton Retour referme le carnet`, !(await page.evaluate(() => document.querySelector('dialog.carnet').open)));
  },
  async telephone(tag) {
    const { page, shot, button, where, still, fill, open } = await atelier(tag, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    await fill(LOOKS); await open(); await shot('sommaire'); await page.locator('.cn-vignette').first().click(); await still(); await shot('page');
    const wide = await page.evaluate(() => { const s = document.querySelector('.cn-page.droite .cn-feuille'); return [s.scrollWidth - s.clientWidth, s.scrollHeight > s.clientHeight]; }); check(`${tag} : la page se déroule, sans déborder`, wide[0] <= 0 && wide[1], wide.join());
    const small = await page.evaluate(() => [...document.querySelectorAll('dialog.carnet button')].filter((b) => b.offsetParent && b.tabIndex >= 0 && !b.matches('.cn-lien, .cn-oter')).map((b) => [b.textContent || b.ariaLabel, b.getBoundingClientRect()]).filter(([, r]) => Math.min(r.width, r.height) < 40).map(([t, r]) => `${t} ${r.width.toFixed(0)}×${r.height.toFixed(0)}`)); check(`${tag} : les boutons se touchent du doigt`, !small.length, small.join(', '));
    const swipe = (from, to) => page.evaluate(([a, b]) => { const book = document.querySelector('.cn-cahier'), go = (type, x) => book.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'touch', clientX: x, clientY: 420 })); go('pointerdown', a); go('pointerup', b); }, [from, to]);
    await swipe(320, 90); await page.waitForTimeout(200); await still(); const next = await where(); await swipe(80, 330); await page.waitForTimeout(200); await still();
    check(`${tag} : le doigt tourne les pages dans les deux sens`, next === 'Page 2 sur 3' && await where() === 'Page 1 sur 3', `${next}, ${await where()}`);
    await page.evaluate(() => { document.querySelector('.cn-page.droite .cn-feuille').scrollTop = 9999; }); await shot('bas'); await button('Fermer le carnet').click();
  },
  async dessin(tag) {
    const { page, shot, button, still, worn, open, fill } = await atelier(tag);
    await page.getByRole('button', { name: 'Coudre mon dessin' }).filter({ visible: true }).first().click(); await page.locator('dialog.table-coupe input[type=file]').first().setInputFiles(drawing('trait.svg'));
    await page.waitForFunction(() => document.querySelector('.tc-attente')?.hidden && !document.querySelector('.tc-travail').hidden); await page.waitForTimeout(500); await page.getByRole('button', { name: 'Coudre la tenue' }).click(); await page.waitForFunction(() => !document.querySelector('dialog.table-coupe').open);
    await page.waitForFunction(() => window.studio.lumineuse?.playing); await page.waitForTimeout(600); await page.evaluate(() => window.studio.lumineuse.stop()); await page.waitForFunction(() => !window.studio.lumineuse?.playing && !window.studio.timeline.busy, null, { timeout: 40000 }); await page.waitForTimeout(700);
    const seams = () => page.evaluate(() => [window.store.get().design.type, window.studio.garment.cloth.count]), sewn = await seams();
    await page.evaluate(() => window.vestiaire.keep().then(() => window.vestiaire.flush?.())); const name = await worn();
    await fill([{ type: 'chemise', corps: 'ivoire' }]); await page.reload(); await ready(page); await open(); await page.locator('.cn-vignette').nth(1).click(); await still(); await page.waitForTimeout(500); await shot('page');
    check(`${tag} : le dessin est collé dans sa page`, await page.locator('.cn-dessin img').first().isVisible()); check(`${tag} : aucun lien promis pour une tenue dessinée`, !(await page.locator('dialog.carnet').getByRole('button', { name: 'Partager un lien' }).filter({ visible: true }).count()));
    await button('Reprendre cette tenue').click(); await page.waitForFunction(() => !document.querySelector('dialog.carnet').open); await ready(page); await page.waitForTimeout(600); const again = await seams(); await shot('reprise');
    check(`${tag} : la tenue dessinée revient entière après un rechargement`, again[0] === sewn[0] && again[1] === sewn[1] && await worn() === name, `${sewn} puis ${again}, ${name} puis ${await worn()}`);
  },
  async calme(tag) {
    const { page, where, still, fill, open } = await atelier(tag, { reducedMotion: 'reduce', viewport: { width: 1100, height: 700 } });
    await fill(LOOKS.slice(0, 2)); await open(); const seen = await page.evaluate(() => new Promise((r) => { let flown = false; const eye = new MutationObserver(() => { flown ||= !document.querySelector('.cn-vol').hidden; }); eye.observe(document.querySelector('.cn-vol'), { attributes: true }); document.querySelectorAll('.cn-tourner')[1].click(); setTimeout(() => { eye.disconnect(); r(flown); }, 500); }));
    await still(); check(`${tag} : la page change sans tourner`, !seen && await where() === 'Page 1 sur 2', `${seen}, ${await where()}`);
  },
};
await Promise.all(only.map((name) => tours[name](name).catch((e) => check(`${name} : mené au bout`, false, e.message.split('\n').slice(0, 3).join(' ')))));
await browser.close();
if (faults.length) { process.stdout.write(`${faults.length} défaut(s)\n`); process.exitCode = 1; }
