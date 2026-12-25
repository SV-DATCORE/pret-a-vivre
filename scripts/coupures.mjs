// Réseau faible : le site construit, derrière un serveur qui coupe, se tait ou disparaît. Rien ne doit se perdre. npm run build, puis node scripts/coupures.mjs [dossier] [captures]
// Le serveur se comporte comme celui du site en ligne : un fichier entier voyage compressé, sa suite ne l'est pas.
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { brotliCompressSync, constants } from 'node:zlib';
import { chromium } from 'playwright-core';

const dir = process.argv[2] ?? 'dist', shots = process.argv[3], faults = [], packed = new Map(), LANES = 3, SLICE = 65536, SLOW = 20000; // SLOW : octets par vingtième de seconde
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.wasm': 'application/wasm' }, HEAVY = /\.(bin|glb|exr)$/;
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const check = (name, ok, more = '') => { process.stdout.write(`${ok ? 'ok   ' : 'ÉCHEC'} ${name}${more && ` : ${more}`}\n`); if (!ok) faults.push(name); };
const pack = (path, raw) => { if (!packed.has(path)) packed.set(path, brotliCompressSync(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } })); return packed.get(path); };

/** Un serveur à lui seul pour chaque cas. `net` se change en route : `down` réseau perdu, `slow` lent ; `cut`, `short` et `mute` : octet où la réponse casse, finit trop tôt ou se tait. */
async function serve(net) {
  net.asked = [];
  const server = createServer(async ({ url, headers, socket }, response) => {
    const name = decodeURIComponent(url.split('?')[0]), path = dir + (name === '/' ? '/index.html' : name), from = Number(/bytes=(\d+)-/.exec(headers.range ?? '')?.[1] ?? 0);
    socket.setMaxListeners(0);
    if (net.down) { socket.resetAndDestroy(); return; }
    if (name.includes('..') || !existsSync(path)) { response.writeHead(404).end(); return; }
    const raw = readFileSync(path), body = from ? raw.subarray(from) : pack(path, raw), head = { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': name.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' };
    net.asked.push({ name, from });
    response.writeHead(from ? 206 : 200, from ? { ...head, 'content-range': `bytes ${from}-${raw.length - 1}/${raw.length}`, 'content-length': body.length } : { ...head, 'content-encoding': 'br' });
    const [cut, short, mute] = ['cut', 'short', 'mute'].map((rule) => Math.ceil(net[rule]?.(name, body.length) ?? Infinity)), stop = Math.min(cut, short, mute);
    for (let at = 0; at < Math.min(body.length, stop);) {
      if (socket.destroyed) return;
      if (net.down) { socket.resetAndDestroy(); return; }
      const part = body.subarray(at, Math.min(at + (net.slow ? SLOW : SLICE), stop)); at += part.length;
      if (!response.write(part)) await new Promise((r) => { response.once('drain', r); socket.once('close', r); });
      if (net.slow) await wait(50);
    }
    if (mute < body.length) return;
    if (cut < body.length) { await wait(150); socket.resetAndDestroy(); return; } // le temps que ces octets soient livrés
    response.end();
  });
  await new Promise((r) => { server.listen(0, '127.0.0.1', r); });
  return { url: `http://127.0.0.1:${server.address().port}/`, close() { server.closeAllConnections(); server.close(); } };
}
/** Une règle qui vaut pour les premières demandes de chaque fichier. */
const first = (times, share, which = HEAVY) => { const seen = {}; return (name, size) => (which.test(name) && (seen[name] = (seen[name] ?? 0) + 1) <= times ? size * share : undefined); };

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const curtain = (page) => page.evaluate(() => document.getElementById('couture-texte').textContent), said = (page) => page.evaluate(() => window.said.filter((t) => /coupé|pas pu/.test(t)));
const lifted = (page, step, ms) => page.waitForFunction((s) => document.body.dataset.step === s && document.querySelector('#rideau').matches('.leve, [hidden]'), step, { timeout: ms }).then(() => true, () => false);
const quarter = (page) => page.waitForFunction(() => Number(document.getElementById('couture').getAttribute('aria-valuenow')) > 25, null, { timeout: 20000 });
async function visit(net, url) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), page = await context.newPage();
  await page.addInitScript(() => { window.said = []; document.addEventListener('DOMContentLoaded', () => { for (const id of ['couture-texte', 'avis']) { const node = document.getElementById(id); new MutationObserver(() => window.said.push(node.textContent)).observe(node, { childList: true }); } }); });
  net.context = context; await page.goto(url); return page;
}
const snap = (page, name) => (shots ? page.screenshot({ path: `${shots}/${name}.png` }) : null);

const cases = {
  async 'coupé une fois près de la fin'(name, net, url) {
    net.cut = first(1, 0.9); const page = await visit(net, `${url}#tenue`);
    check(name, await lifted(page, 'tenue', 25000)); check(`${name} : repris au milieu, sans un mot`, net.asked.some(({ from }) => from) && !(await said(page)).length);
  },
  async 'chaque fichier coupé cinq fois'(name, net, url) { net.cut = first(5, 0.3); check(name, await lifted(await visit(net, `${url}#tenue`), 'tenue', 40000)); },
  async 'fichiers incomplets, sans erreur'(name, net, url) { net.short = first(1, 0.7); check(name, await lifted(await visit(net, `${url}#tenue`), 'tenue', 25000)); },
  async 'code et mise en page de la maison coupés'(name, net, url) { net.cut = first(2, 0.5, /(index|entree)-[^/]*\.(js|css)$/); check(name, await lifted(await visit(net, url), 'accueil', 25000)); },
  async 'réseau perdu pendant l’ouverture'(name, net, url) {
    net.slow = true; const page = await visit(net, `${url}#tenue`); await quarter(page); net.down = true; await wait(5000);
    const words = await curtain(page); await snap(page, 'rideau'); check(`${name} : c’est dit`, /coupé/.test(words), words);
    Object.assign(net, { down: false, slow: false }); check(`${name} : l’atelier ouvre au retour`, await lifted(page, 'tenue', 25000));
  },
  async 'appareil hors ligne'(name, net, url) {
    net.slow = true; const page = await visit(net, `${url}#tenue`); await quarter(page); net.down = true; await page.context().setOffline(true); await wait(4000);
    check(`${name} : c’est dit`, /coupé/.test(await curtain(page)));
    Object.assign(net, { down: false, slow: false }); await page.context().setOffline(false); check(`${name} : l’atelier ouvre aussitôt après`, await lifted(page, 'tenue', 8000));
  },
  async 'pièce choisie sans réseau'(name, net, url) {
    const page = await visit(net, `${url}#tenue`); await lifted(page, 'tenue', 20000); await wait(4000);
    net.down = true; await page.locator('input[type=radio][value="maillot"]').first().check({ force: true }); await wait(3500); await snap(page, 'piece');
    check(`${name} : c’est dit`, /coupé/.test((await said(page)).at(-1) ?? '')); net.down = false; await wait(8000); await snap(page, 'piece-apres');
    check(`${name} : elle arrive seule`, net.asked.some((a) => /garments-maillot/.test(a.name)) && await page.locator('input[value="maillot"]').first().isChecked() && !(await said(page)).some((t) => /pas pu/.test(t)));
  },
  async 'connexion muette'(name, net, url) { net.mute = first(1, 0.5, /geometrie-body/); check(name, await lifted(await visit(net, `${url}#tenue`), 'tenue', 40000)); },
  async 'réseau perdu pour de bon'(name, net, url) {
    net.slow = true; const page = await visit(net, `${url}#tenue`); await quarter(page); net.down = true;
    check(`${name} : la page finit par le dire`, await page.waitForSelector('#rideau.panne', { timeout: 45000 }).then(() => true, () => false)); check(`${name} : le bouton est là`, await page.getByRole('button', { name: 'Recharger la page' }).isVisible());
  },
};
const left = Object.entries(cases);
async function lane() {
  for (let next = left.shift(); next; next = left.shift()) {
    const [name, run] = next, net = {}, { url, close } = await serve(net);
    await run(name, net, url).catch((e) => check(name, false, e.message.split('\n')[0])); await net.context?.close(); close(); // une page laissée ouverte continue de dessiner
  }
}
await Promise.all(Array.from({ length: LANES }, lane));
await browser.close();
process.stdout.write(faults.length ? `${faults.length} défaut(s)\n` : 'aucun défaut\n'); process.exit(faults.length ? 1 : 0);
