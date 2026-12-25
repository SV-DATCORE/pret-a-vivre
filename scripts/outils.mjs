// Façonne dans Blender les outils de couture, la table lumineuse, la lumière de l'atelier et le carnet de créations : src/assets/accessoires.glb, table.glb, atelier.exr et carnet/.
// node scripts/outils.mjs [outils|table|lumiere|carnet] [dossier de vues de contrôle]      (BLENDER=chemin si Blender n'est pas à sa place habituelle)
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const HOME = 'C:/Program Files/Blender Foundation', MAC = '/Applications/Blender.app/Contents/MacOS/Blender';
const FONT = resolve('src/assets/polices/playwrite-fr-trad-200.woff2');
const JOBS = { outils: { script: 'fabrique', out: 'src/assets/accessoires.glb' }, table: { script: 'table', out: 'src/assets/table.glb' }, lumiere: { script: 'lumiere', out: 'src/assets/atelier.exr' }, carnet: { script: 'carnet', out: 'src/assets/carnet', files: ['carnet.webp', 'feuille.webp', 'tourne.json'] } };

const installed = () => {
  const versions = existsSync(HOME) ? readdirSync(HOME).sort((a, b) => b.localeCompare(a, 'en', { numeric: true })).map((v) => `${HOME}/${v}/blender.exe`) : [];
  return [...versions, MAC].find((path) => existsSync(path)) ?? 'blender';
};

function forge(name, sheet, work) {
  const { script, out, files } = JOBS[name], made = join(work, out.split('/').at(-1)), ready = files ? files.map((f) => join(made, f)) : [made], to = files ? files.map((f) => join(out, f)) : [out];
  if (files) mkdirSync(made, { recursive: true });
  const extra = name !== 'lumiere' ? [work, FONT, ...(sheet ? [sheet] : [])] : sheet ? [join(sheet, 'lumiere.png')] : [];
  const run = spawnSync(process.env.BLENDER ?? installed(), ['--background', '--factory-startup', '-noaudio', '--python-exit-code', '1', '--python', `tools/outils/${script}.py`, '--', made, ...extra], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (run.error) throw new Error(`Blender n’a pas démarré (${run.error.message}). Indiquer son chemin dans la variable BLENDER.`);
  if (run.status !== 0 || !ready.every((path) => existsSync(path))) throw new Error(`Blender a échoué :\n${run.stdout}\n${run.stderr}`);
  if (files) mkdirSync(out, { recursive: true });
  ready.forEach((path, i) => copyFileSync(path, to[i])); // les fichiers livrés ne sont remplacés qu'une fois les nouveaux complets
  console.log(run.stdout.split('\n').filter((line) => /^(outils|lumière) :/.test(line)).join('\n'));
  to.forEach((path) => console.log(`${path} : ${(statSync(path).size / 1e6).toFixed(2)} Mo`));
}

const args = process.argv.slice(2), asked = args.filter((a) => JOBS[a]), [folder] = args.filter((a) => !JOBS[a]);
const sheet = folder && resolve(folder), work = mkdtempSync(join(tmpdir(), 'outils-'));
if (sheet) mkdirSync(sheet, { recursive: true });
try { for (const name of asked.length ? asked : Object.keys(JOBS)) forge(name, sheet, work); } finally { rmSync(work, { recursive: true, force: true }); }
