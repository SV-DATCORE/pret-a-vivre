// Façonne le mannequin dans Blender à partir du corps humain de tools/mannequin, puis l'écrit dans tools/mannequin/mannequin.bin.
// node scripts/mannequin.mjs [dossier de vues de contrôle]      (BLENDER=chemin si Blender n'est pas à sa place habituelle)
// Enchaîner avec `node scripts/bake.mjs` pour livrer le corps à l'application.
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { BONES, restPos } from '../src/body/skeleton.js';
import { blender } from './blender.mjs';

const OUT = 'tools/mannequin/mannequin.bin';

const [sheet] = process.argv.slice(2), work = mkdtempSync(join(tmpdir(), 'mannequin-')), rest = join(work, 'os.json'), made = join(work, 'mannequin.bin');
if (sheet) mkdirSync(sheet, { recursive: true });
try {
  writeFileSync(rest, JSON.stringify(Object.fromEntries(BONES.map(({ name }) => [name, restPos(name)]))));
  const said = await blender('tools/mannequin/fabrique.py', [rest, made, ...(sheet ? [resolve(sheet)] : [])]);
  if (!existsSync(made)) throw new Error(`Blender n’a rien écrit :\n${said}`);
  copyFileSync(made, OUT); // l'ancien corps n'est remplacé qu'une fois le nouveau complet
  console.log(said.split('\n').filter((line) => line.startsWith('peau')).join('\n'));
  console.log(`${OUT} : ${(statSync(OUT).size / 1e6).toFixed(2)} Mo`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
