// Contrôle de tombé : aucun point du corps, ni d'une pièce de dessous, ne doit percer le tissu qui le recouvre.
// Chaque pièce est peinte d'une couleur à elle ; une petite tache de dessous, entièrement cernée par une pièce de dessus, est une percée.
// node scripts/percees.mjs dossier [adresse] [tenues, séparées par des virgules] [silhouette]
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { TENUES } from './tenues.mjs';

const [dir, base = 'http://localhost:5199/', asked = '', silhouette = 'elancee'] = process.argv.slice(2);
if (!dir) throw new Error('Indiquer le dossier où ranger les vues fautives.');
const names = asked ? asked.split(',') : Object.keys(TENUES), unknown = names.filter((name) => !TENUES[name]), faults = [];
if (unknown.length) throw new Error(`Tenue inconnue : ${unknown.join(', ')}. Choix : ${Object.keys(TENUES).join(', ')}`);
mkdirSync(dir, { recursive: true });
const LEAST = 4, MOST = 900; // taches comptées, en pixels de 2,4 mm : plus petites, c'est un bord ; plus grandes, une vraie ouverture
const STILL = ['poser', 'catalogue', 'vitrine', 'croise'], STRIDES = 6;

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
page.on('pageerror', (e) => faults.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') faults.push(m.text().slice(0, 300)); });
await page.goto(`${base}#tenue`);
await page.waitForFunction(() => window.studio?.wardrobe.dressed, null, { timeout: 60000 });
if (silhouette !== 'elancee') { await page.evaluate((id) => window.store.dispatch('set', { silhouette: id }), silhouette); await page.waitForFunction(() => !window.studio.recasting); }

await page.evaluate(async ([least, most]) => {
  const { studio, store } = window, { renderer, scene, mannequin, stage } = studio, W = 460, H = 860, VIEWS = 8, NEAR = 26, INSIDE = 5, AJAR = 0.25, // NEAR : six centimètres à l’image ; INSIDE : l’envers du tissu ; AJAR : part d’envers, sur le pourtour d’une tache, à partir de laquelle on regarde sous un ourlet ou dans une ouverture
     wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const { WebGLRenderTarget } = await import('/node_modules/three/build/three.module.js'), camera = studio.rig.camera.clone(), sheet = new WebGLRenderTarget(W, H, { samples: 0 });
  // Une couleur par rang : 0 le fond, puis du dessous vers le dessus ; 7 ne compte pour rien (mains, ceinture).
  // L'envers d'une pièce ne recouvre rien : un soulier vu sous un ourlet, devant l'intérieur de la jupe, n'est pas une percée. Il a sa propre couleur, 5.
  const paint = (object, rank, undo) => object?.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [o.material].flat()) {
      if (!m.emissive || undo.has(m)) continue;
      undo.set(m, { color: m.color.clone(), emissive: m.emissive.clone(), force: m.emissiveIntensity, map: m.emissiveMap, sheen: m.sheen, env: m.envMapIntensity, side: m.side, cloth: rank > 1 && rank < 7 && rank });
      m.color.set(0); m.emissive.setRGB(rank & 1, (rank >> 1) & 1, (rank >> 2) & 1); m.emissiveIntensity = 1; m.emissiveMap = null;
    }
  });
  /** Dessine un seul côté des pièces : l'endroit (0) de leur couleur, l'envers (1) de la sienne. */
  const faces = (undo, side) => undo.forEach(({ cloth }, m) => { if (cloth) { m.side = side; m.emissive.setRGB(...[0, 1, 2].map((k) => ((side ? INSIDE : cloth) >> k) & 1)); } });
  const restore = (undo) => undo.forEach((was, m) => { m.color.copy(was.color); m.emissive.copy(was.emissive); m.emissiveIntensity = was.force; m.emissiveMap = was.map; m.side = was.side; });
  const place = (turn) => { const p = mannequin.root.position; camera.position.set(p.x + Math.sin(turn) * 5.2, 1.2, p.z + Math.cos(turn) * 5.2); camera.lookAt(p.x, p.y + 0.86, p.z); camera.updateMatrixWorld(true); };
  camera.clearViewOffset?.(); camera.aspect = W / H; camera.fov = 22; camera.near = 0.1; camera.updateProjectionMatrix();

  // Taches d'un rang entièrement cernées par des rangs plus hauts. Un liseré n'en est pas une : c'est le bord d'un bras ou d'un pli, vu derrière la pièce.
  const holes = (pixels) => {
    const rank = new Uint8Array(W * H), seen = new Uint8Array(W * H), stack = new Int32Array(W * H), out = [];
    for (let i = 0; i < rank.length; i++) rank[i] = (pixels[4 * i] > 127) | ((pixels[4 * i + 1] > 127) << 1) | ((pixels[4 * i + 2] > 127) << 2);
    for (let i = 0; i < rank.length; i++) {
      const own = rank[i];
      if (seen[i] || !own || own === 7 || own === INSIDE) continue;
      let top = 0, count = 0, edge = 0, inner = 0, closed = true, thick = false, x = 0, y = 0, x0 = W, x1 = 0, y0 = H, y1 = 0;
      stack[top++] = i; seen[i] = 1;
      while (top) {
        const p = stack[--top], px = p % W, py = (p - px) / W;
        count++; x += px; y += py; x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
        thick ||= rank[p - 1] === own && rank[p + 1] === own && rank[p - W] === own && rank[p + W] === own;
        for (const [q, inside] of [[p - 1, px > 0], [p + 1, px < W - 1], [p - W, py > 0], [p + W, py < H - 1]]) {
          if (!inside) { closed = false; continue; }
          if (rank[q] === own) { if (!seen[q]) { seen[q] = 1; stack[top++] = q; } continue; }
          edge++;
          if (rank[q] === INSIDE) inner++; else if (rank[q] < own || rank[q] === 7) closed = false;
        }
      }
      if (closed && inner <= edge * AJAR && thick && count >= least && count <= most) out.push({ rank: own, count, x: x / count, y: H - y / count, slim: (y1 - y0) / (x1 - x0 + 1) });
    }
    return out;
  };

  // Une ouverture n'excuse rien quand le corps la cache : la fente du dos vue de face, le devant de la veste vu de dos.
  const spot = camera.position.clone(), front = spot.clone(), HIDDEN = -Math.cos(Math.PI / 6);
  const inView = (side) => {
    mannequin.root.getWorldPosition(spot); front.set(0, 0, side).applyQuaternion(mannequin.root.quaternion);
    return spot.subVectors(camera.position, spot).setY(0).normalize().dot(front) > HIDDEN;
  };
  const beside = (pos, p, { x, y }) => {
    spot.set(pos[p], pos[p + 1], pos[p + 2]).project(camera);
    return Math.hypot((spot.x + 1) * W / 2 - x, (1 - spot.y) * H / 2 - y) < NEAR;
  };

  // Le devant d'une veste s'ouvre sous son dernier bouton quand une jambe avance : cette fente-là, plus haute que large, le long des bords du devant et sous le bouton, n'est pas une percée.
  const parted = (jacket, hole) => {
    if (!jacket || hole.slim < 1.2 || !inView(1)) return false;
    const rest = jacket.geo.position, { pos } = jacket.cloth, button = Math.min(...Array.from(jacket.geo.buttons, (i) => rest[3 * i + 1]));
    for (let p = 0; p < rest.length; p += 3) {
      if (Math.abs(rest[p]) <= 0.04 && rest[p + 2] >= 0 && rest[p + 1] <= button && beside(pos, p, hole)) return true;
    }
    return false;
  };

  // De profil, on voit le haut entre les deux revers d'une veste, au-dessus de son premier bouton. De face ou de trois quarts, rien n'est excusé.
  const between = (jacket, hole) => {
    if (!jacket || hole.slim < 1.2 || !inView(1) || !inView(-1)) return false;
    const rest = jacket.geo.position, { pos } = jacket.cloth, button = Math.max(...Array.from(jacket.geo.buttons, (i) => rest[3 * i + 1]));
    for (let p = 0; p < rest.length; p += 3) {
      if (Math.abs(rest[p]) <= 0.12 && rest[p + 2] >= 0.03 && rest[p + 1] >= button && beside(pos, p, hole)) return true;
    }
    return false;
  };

  // Un col se porte ouvert : au-dessus du premier bouton, entre ses deux pointes, on voit le cou.
  const unbuttoned = ({ geo, cloth: { pos } }, hole) => {
    if (hole.rank !== 1 || !geo.collar || !geo.buttons?.length || hole.slim < 1.2 || !inView(1)) return false;
    const rest = geo.position, button = Math.max(...Array.from(geo.buttons, (i) => rest[3 * i + 1]));
    for (let p = 0; p < rest.length; p += 3) {
      if (Math.abs(rest[p]) <= 0.04 && rest[p + 2] >= 0 && rest[p + 1] >= button && beside(pos, p, hole)) return true;
    }
    return false;
  };

  // La jupe crayon s'ouvre au dos pour laisser marcher : la jambe se voit dans cette fente, pas à travers le tissu.
  const vented = (skirt, hole) => {
    if (hole.rank !== 1 || store.get().design.bottom !== 'crayon' || !inView(-1)) return false;
    const rest = skirt.geo.position, { pos } = skirt.cloth;
    for (let p = 0; p < rest.length; p += 3) {
      if (Math.abs(rest[p]) <= 0.015 && rest[p + 2] <= 0 && rest[p + 1] <= 0.67 && beside(pos, p, hole)) return true;
    }
    return false;
  };

  // Le poignet sort de la manchette : vu derrière la hanche, il est cerné de tissu sans rien percer.
  const wrist = ({ rank, x, y }) => rank === 1 && ['handL', 'handR'].some((name) => {
    const spot = mannequin.root.getObjectByName(`rotule-${name}`).getWorldPosition(camera.position.clone()).project(camera);
    return Math.hypot((spot.x + 1) * W / 2 - x, (1 - spot.y) * H / 2 - y) < NEAR;
  });
  window.percees = async (patch, still, strides) => {
    store.dispatch('setDesign', { port: 'libre', bottom: undefined, toile: 'uni', tissu: 'uni', drap: 'uni', veste: undefined, coupe: 'droite', retouches: undefined, garnitures: undefined, ...patch });
    await Promise.all([studio.tops.open(patch.type), studio.drapes.open(patch.bottom), studio.vestes.open(patch.veste)]); for (let k = 0; k < 200 && studio.fetching; k++) await wait(40);
    await wait(60);
    const { wardrobe } = studio, found = [];
    wardrobe.settle();
    const pixels = new Uint8Array(4 * W * H), tucked = store.get().design.port === 'rentre';
    const look = (pose) => {
      const undo = new Map(), worn = [mannequin.root, studio.garment.group, wardrobe.lower?.group, wardrobe.jacket?.group], away = scene.children.filter((o) => o.visible && !worn.includes(o));
      const { background, environment } = scene, m = mannequin.meshes;
      paint(m.figure, 1, undo); Object.keys(m).filter((name) => /-(upper|trim|sole)$/.test(name)).forEach((name) => paint(m[name], 1, undo));
      paint(wardrobe.lower?.group, tucked ? 3 : 2, undo); paint(m.trousers, tucked ? 3 : 2, undo);
      paint(studio.garment.group, tucked ? 2 : 3, undo); paint(wardrobe.jacket?.group, 4, undo);
      paint(studio.garment.collar, tucked ? 2 : 3, undo); paint(wardrobe.jacket?.collar, 4, undo); // un col est accroché au mannequin, pas à sa pièce
      paint(mannequin.root, 7, undo);
      away.forEach((o) => { o.visible = false; }); scene.background = null; scene.environment = null;
      renderer.setRenderTarget(sheet);
      const before = renderer.getClearColor(new m.figure.material.color.constructor()).clone(), alpha = renderer.getClearAlpha(), { autoClear } = renderer;
      renderer.setClearColor(0, 1); renderer.autoClear = false;
      for (let k = 0; k < VIEWS; k++) {
        place((2 * Math.PI * k) / VIEWS); renderer.clear();
        for (const side of [1, 0]) { faces(undo, side); renderer.render(scene, camera); }
        renderer.readRenderTargetPixels(sheet, 0, 0, W, H, pixels);
        for (const hole of holes(pixels).filter((h) => !parted(wardrobe.jacket, h) && !between(wardrobe.jacket, h) && !vented(wardrobe.lower, h) && !unbuttoned(studio.garment, h) && !wrist(h))) found.push({ ...hole, pose, view: k });
      }
      renderer.setRenderTarget(null); renderer.setClearColor(before, alpha); renderer.autoClear = autoClear;
      scene.background = background; scene.environment = environment; away.forEach((o) => { o.visible = true; }); restore(undo);
    };
    const run = (frames) => { for (let i = 0; i < frames; i++) { studio.show.update(1 / 60, false); mannequin.root.updateMatrixWorld(true); wardrobe.step(1 / 60, stage.floor); } wardrobe.update(); };
    const shoot = (view) => {
      const { w, h } = studio.size(), ratio = renderer.getPixelRatio();
      renderer.setPixelRatio(1); renderer.setSize(W, H, false); place((2 * Math.PI * view) / VIEWS); renderer.render(scene, camera);
      const url = Object.assign(document.createElement('canvas'), { width: W, height: H }), ctx = url.getContext('2d');
      ctx.drawImage(renderer.domElement, 0, 0); renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
      return { url, ctx };
    };
    let worst = null;
    const judge = (pose, before) => {
      look(pose);
      const last = found.slice(before).sort((a, b) => b.count - a.count)[0];
      if (!last || last.count <= (worst?.hole.count ?? 0)) return;
      const { url, ctx } = shoot(last.view);
      ctx.strokeStyle = '#0f0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(last.x, last.y, 24, 0, 7); ctx.stroke();
      worst = { hole: last, url: url.toDataURL('image/jpeg', 0.9) };
    };
    const install = (pose) => { studio.show.direct(pose); studio.show.update(0, false); mannequin.root.updateMatrixWorld(true); wardrobe.reset(); }; // le tissu se pose sur la nouvelle attitude, comme à l'écran
    for (const pose of still) { install(pose); run(45); judge(pose, found.length); }
    install('defiler'); run(30);
    for (let k = 0; k < strides; k++) { run(17); judge(`defiler ${k}`, found.length); }
    return { found, worst: worst?.url ?? null };
  };
}, [LEAST, MOST]);

const RANKS = { 1: 'corps', 2: 'pièce de dessous', 3: 'pièce du milieu', 4: 'veste' };
let bad = 0;
for (const name of names) {
  const { found, worst } = await page.evaluate(([patch, still, strides]) => window.percees(patch, still, strides), [TENUES[name], STILL, STRIDES]);
  const by = Object.entries(Object.groupBy(found, (h) => `${RANKS[h.rank]}, ${h.pose}`)).map(([key, list]) => { const top = list.reduce((m, h) => (h.count > m.count ? h : m)); return `${key} : ${list.length} tache(s), la plus grande de ${top.count} px, vue à ${top.view * 45}° (${Math.round(top.x)}, ${Math.round(top.y)})`; });
  process.stdout.write(`${name} : ${found.length ? `${found.length} percée(s)\n  ${by.join('\n  ')}` : 'rien ne perce'}\n`);
  if (worst) { bad += 1; writeFileSync(`${dir}/percee-${name}.jpg`, Buffer.from(worst.split(',')[1], 'base64')); }
}
await browser.close();
if (faults.length) process.stdout.write(`${faults.length} erreur(s) de page : ${[...new Set(faults)].slice(0, 5).join(' | ')}\n`);
if (bad || faults.length) process.exitCode = 1;
