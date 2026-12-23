// Génère src/assets/geometrie.bin : mannequin et vêtements, avec poids d'animation et patrons.
// Une pièce par fil d'exécution : elles ne dépendent pas les unes des autres.
// Et src/assets/toiles.bin : les robes de base où l'on coupe une tenue dessinée. L'application ne les charge qu'au premier import.
// Et src/assets/vestiaire/<pièce>.bin : les jupes, chacune dans son fichier, chargées quand on les choisit.
// Et la tissuthèque : src/assets/tissus/<étoffe>.bin, leurs échantillons (compte-fils.bin), et src/assets/tombes/<pièce>.bin, son tombé dans une main fluide ou raide.
// node scripts/bake.mjs [sortie] [pièces à refaire, séparées par des virgules ; les autres sont reprises du fichier]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { buffersOf, parseGeometry, writeGeometry } from '../src/core/geometry.js';
import { arrange, PIECES, VESTIAIRE } from '../src/forge/index.js';
import { reduced } from '../src/ui/loupe.js';

const read = (file) => { const b = readFileSync(file); return parseGeometry(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };

// Le corps et les vêtements sortent de Blender : voir scripts/mannequin.mjs et scripts/couture.mjs.
const FILE = 'src/assets/geometrie.bin', TOILES = 'src/assets/toiles.bin', DRESSING = 'src/assets/vestiaire', FABRICS = 'src/assets/tissus', DROPS = 'src/assets/tombes', SCULPTED = 'tools/mannequin/mannequin.bin', SEWN = 'tools/couture/couture.bin';
function serve() {
  parentPort.on('message', (address) => {
    const started = Date.now(), piece = PIECES[address](address === 'body' ? { body: read(SCULPTED) } : { sewn: read(SEWN) });
    parentPort.postMessage({ address, piece, ms: Date.now() - started }, [...new Set(buffersOf(piece))]);
  });
}

function known(skip) {
  const tree = read(FILE);
  return Object.fromEntries(Object.keys(PIECES).filter((address) => !skip.includes(address)).map((address) => [address, address.split('/').reduce((node, key) => node[key], tree)]));
}

async function bake(out, only) {
  const unknown = only?.filter((address) => !PIECES[address]) ?? [];
  if (unknown.length) throw new Error(`Pièce inconnue : ${unknown.join(', ')}. Choix : ${Object.keys(PIECES).join(', ')}`);
  const started = Date.now(), todo = [...(only ?? Object.keys(PIECES))], done = only ? known(only) : {};
  const crew = Array.from({ length: Math.min(todo.length, Math.max(1, availableParallelism() >> 1)) }, () => new Worker(new URL(import.meta.url)));
  await Promise.all(crew.map((worker) => new Promise((resolve, reject) => {
    const next = () => { const address = todo.shift(); if (address) worker.postMessage(address); else resolve(worker.terminate()); };
    worker.on('error', reject);
    worker.on('message', ({ address, piece, ms }) => { done[address] = piece; console.log(address, `${(ms / 1000).toFixed(1)} s`); next(); });
    next();
  })));
  const bytes = writeGeometry(arrange(Object.fromEntries(Object.keys(PIECES).map((address) => [address, done[address]]))));
  writeFileSync(out, bytes);
  console.log(`${(bytes.length / 1e6).toFixed(2)} Mo en ${((Date.now() - started) / 1000).toFixed(1)} s`);
}

// Une pièce chargée à la demande a moins de 65 536 points : ses numéros tiennent sur deux octets.
const short = (list) => { if (list.some((v) => v > 65535)) throw new Error('Une pièce a trop de points pour ce format.'); return Uint16Array.from(list); };
function lay(out) {
  const bytes = writeGeometry(Object.fromEntries(Object.entries(read(SEWN).toiles).map(([name, t]) => [name, { ...t, simTris: short(t.simTris), index: short(t.index), simIndex: short(t.simIndex) }])));
  writeFileSync(out, bytes);
  console.log(`${out} : ${(bytes.length / 1e6).toFixed(2)} Mo`);
}

/** Les pièces du vestiaire demandées, une par fichier. Les normales d'un tissu simulé se calculent à l'écran. */
function hang(names) {
  mkdirSync(DRESSING, { recursive: true });
  const sewn = read(SEWN);
  for (const name of names) {
    const { normal, ...part } = VESTIAIRE[name](sewn), bytes = writeGeometry({ ...part, simTris: short(part.simTris), index: short(part.index), simIndex: short(part.simIndex) });
    const out = `${DRESSING}/${name.split('/')[1]}.bin`;
    writeFileSync(out, bytes);
    console.log(`${out} : ${(bytes.length / 1e6).toFixed(2)} Mo`);
  }
}

const SAMPLE = 96; // côté d'un échantillon, en pixels
const put = (out, tree) => { const bytes = writeGeometry(tree); writeFileSync(out, bytes); console.log(`${out} : ${(bytes.length / 1e3).toFixed(0)} Ko`); };
/** La tissuthèque : une tuile par étoffe, tous les échantillons ensemble, et les tombés de chaque pièce resimulée. */
function roll() {
  const { etoffes, mains } = read(SEWN);
  [FABRICS, DROPS].forEach((folder) => mkdirSync(folder, { recursive: true }));
  for (const [name, { image, side }] of Object.entries(etoffes)) put(`${FABRICS}/${name}.bin`, { image, side });
  put(`${FABRICS}/compte-fils.bin`, Object.fromEntries(Object.entries(etoffes).map(([name, { image, side }]) => [name, reduced(image, side, SAMPLE)])));
  const pieces = Object.groupBy(Object.keys(mains), (name) => name.split('-')[0]);
  for (const [piece, names] of Object.entries(pieces)) put(`${DROPS}/${piece}.bin`, Object.fromEntries(names.map((name) => [name.split('-')[1], mains[name]])));
}

if (isMainThread) {
  mkdirSync('src/assets', { recursive: true });
  const [out = FILE, only] = process.argv.slice(2), asked = only?.split(','), hung = asked ? asked.filter((name) => VESTIAIRE[name]) : Object.keys(VESTIAIRE), baked = asked?.filter((name) => !['toiles', 'tissus'].includes(name) && !VESTIAIRE[name]);
  if (!asked || baked.length) await bake(out, baked);
  if (out === FILE && (!asked || asked.includes('toiles'))) lay(TOILES);
  if (out === FILE && hung.length) hang(hung);
  if (out === FILE && (!asked || asked.includes('tissus'))) roll();
} else serve();
