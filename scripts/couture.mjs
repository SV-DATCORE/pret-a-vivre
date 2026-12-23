// Coud les vêtements dans Blender (tools/couture) et les range dans tools/couture/couture.bin.
// node scripts/couture.mjs [pièces séparées par des virgules ; les autres sont reprises du fichier] [dossier de vues de contrôle]
// Enchaîner avec `node scripts/bake.mjs` pour livrer les pièces à l'application.
import { closeSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { BONES, restPos } from '../src/body/skeleton.js';
import { parseGeometry, writeGeometry } from '../src/core/geometry.js';
import { blender } from './blender.mjs';

const OUT = 'tools/couture/couture.bin', BODY = 'tools/mannequin/mannequin.bin';
// Chaque étape s'appuie sur la précédente : l'ourlet se pose sur la chaussure, la ceinture et le haut sur le bas.
const WEAVES = ['popeline', 'lin', 'satin', 'serge', 'jersey', 'pique', 'mesh'].map((name) => `tissus/${name}`);
const SKIRTS = ['crayon', 'sirene', 'godets', 'asymetrique', 'traine', 'etages', 'plissee'].map((name) => `jupes/${name}`);
const TROUSERS = ['cigarette', 'large'].map((name) => `pantalons/${name}`);
const TOPS = ['chemisier', 'blouse', 'raglan', 'bustier'].map((name) => `hauts/${name}`);
const JACKETS = ['blazer', 'manteau'].map((name) => `vestes/${name}`);
const FABRICS = ['soie', 'crepe', 'velours', 'tulle', 'dentelle', 'denim', 'tweed', 'cuir', 'paillettes'].map((name) => `etoffes/${name}`);
const TRIMMINGS = ['volant', 'noeud', 'noeud-long', 'perle', 'sequin', 'dent', 'perle-simple', 'sequin-simple', 'dent-simple', 'curseur', ...['nacre', 'dore', 'corne', 'strass', 'perle', 'tissu'].map((name) => `bouton-${name}`)].map((name) => `passementerie/${name}`);
// Le tombé de chaque pièce qui pend, dans les deux autres mains de la tissuthèque.
const HANDED = ['crayon-fluide', 'asymetrique-raide', 'large-fluide', ...['sirene', 'godets', 'traine', 'etages', 'plissee', 'robe'].flatMap((name) => [`${name}-fluide`, `${name}-raide`])].map((name) => `mains/${name}`);
const STAGES = [['souliers/derby', 'souliers/tennis', 'souliers/escarpin', ...WEAVES, ...FABRICS, ...TRIMMINGS], ['bas/trousers', 'bas/shorts'], ['ceinture/ville', 'hauts/chemise', 'hauts/tunique', 'hauts/polo', 'hauts/tee', 'hauts/maillot', 'hauts/robe', ...TOPS, ...SKIRTS, ...TROUSERS, 'toiles/droite', 'toiles/evasee'], [...JACKETS, ...HANDED]];
const ALL = STAGES.flat();
const HANDS = 2; // deux Blender à la fois : chacun prend près de 500 Mo

const read = (file) => { const b = readFileSync(file); return parseGeometry(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const merged = (a, b) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [k, { ...a[k], ...b[k] }]));

const [only, sheet] = process.argv.slice(2);
const wanted = only && only !== 'tout' ? only.split(',') : ALL;
const unknown = wanted.filter((p) => !ALL.includes(p));
if (unknown.length) throw new Error(`Pièce inconnue : ${unknown.join(', ')}. Choix : ${ALL.join(', ')}`);
if (sheet) mkdirSync(sheet, { recursive: true });

const work = mkdtempSync(join(tmpdir(), 'couture-')), known = join(work, 'connu.bin');
const joints = Object.fromEntries(BONES.map(({ name }) => [name, restPos(name)]));
const sewn = () => (existsSync(OUT) ? read(OUT) : {});
// Chaque pièce finie est rangée aussitôt, dans le fichier du moment : un arrêt en route, ou une autre couture lancée à côté, n'en perd aucune.
const LOCK = `${OUT}.verrou`, STALE = 15000; // un verrou plus vieux vient d'une couture interrompue
async function alone(work) {
  for (;;) {
    try { closeSync(openSync(LOCK, 'wx')); break; } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      if (Date.now() - (statSync(LOCK, { throwIfNoEntry: false })?.mtimeMs ?? Date.now()) > STALE) rmSync(LOCK, { force: true });
      await pause(100);
    }
  }
  try { return await work(); } finally { rmSync(LOCK, { force: true }); }
}
const store = (piece) => alone(async () => {
  const fresh = `${OUT}.${process.pid}`;
  writeFileSync(fresh, writeGeometry(merged(sewn(), piece)));
  // Sous Windows, un antivirus ou un autre programme peut tenir le fichier un instant.
  for (let left = 20; ; left--) try { renameSync(fresh, OUT); return; } catch (error) { if (!left || !['EPERM', 'EBUSY', 'EACCES'].includes(error.code)) throw error; await pause(250); }
});
const sew = async (pieces) => {
  const todo = [...pieces];
  if (existsSync(OUT)) copyFileSync(OUT, known);
  const hand = async (rank) => {
    for (let piece = todo.shift(); piece; piece = todo.shift()) {
      const order = join(work, `commande-${rank}.json`), made = join(work, `cousu-${rank}.bin`);
      writeFileSync(order, JSON.stringify({ corps: resolve(BODY), os: joints, connu: existsSync(known) ? known : null, sortie: made, piece, vues: sheet ? resolve(sheet) : null }));
      const said = await blender('tools/couture/fabrique.py', [order]);
      console.log(said.split('\n').filter((line) => /^cousu|^photos|calme|bouge/.test(line)).join('\n'));
      await store(read(made));
    }
  };
  // Une main qui échoue laisse l'autre finir et ranger sa pièce.
  const failed = (await Promise.allSettled(Array.from({ length: HANDS }, (_, i) => hand(i)))).find((r) => r.status === 'rejected');
  if (failed) throw failed.reason;
};
try {
  for (const stage of STAGES) await sew(wanted.filter((p) => stage.includes(p)));
  console.log(`${OUT} : ${(statSync(OUT).size / 1e6).toFixed(2)} Mo`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
