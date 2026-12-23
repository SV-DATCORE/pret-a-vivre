// Façonne dans Blender les autres silhouettes du mannequin : des déplacements du corps de base, que les vêtements suivent.
// node scripts/silhouettes.mjs [image de contrôle.png]      (BLENDER=chemin si Blender n'est pas à sa place habituelle)
// node scripts/silhouettes.mjs --vignettes                  refait seulement les vignettes du choix
// À relancer après `npm run mannequin` et `npm run bake` : chaque silhouette se mesure sur le corps de base.
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { BONES, restPos } from '../src/body/skeleton.js';
import { blender } from './blender.mjs';

const BASE = 'tools/mannequin/mannequin.bin', LIVRE = 'src/assets/geometrie.bin', OUT = 'src/assets/silhouettes';
// Ordre des cases : celui de SILHOUETTES dans src/body/silhouettes.js, vérifié par les tests.
const ORDER = ['elancee', 'naturelle', 'sablier', 'ronde', 'athletique', 'elance', 'classique', 'muscle', 'costaud'];

const [option] = process.argv.slice(2), only = option === '--vignettes', sheet = only ? null : option;
const work = mkdtempSync(join(tmpdir(), 'silhouettes-')), rest = join(work, 'os.json'), made = join(work, 'faites');
const done = (name, said) => { if (!existsSync(join(made, name))) throw new Error(`Blender n’a pas écrit ${name} :\n${said}`); };
if (sheet) mkdirSync(dirname(resolve(sheet)), { recursive: true });
try {
  mkdirSync(made);
  writeFileSync(rest, JSON.stringify(Object.fromEntries(BONES.map(({ name }) => [name, restPos(name)]))));
  if (!only) {
    const said = await blender('tools/mannequin/silhouettes.py', [rest, resolve(BASE), made, ...(sheet ? [resolve(sheet)] : [])]);
    done('mesures.json', said);
    console.log(said.split('\n').filter((line) => line.startsWith('silhouette')).join('\n'));
  }
  done('vignettes.webp', await blender('tools/mannequin/vignettes.py', [rest, resolve(LIVRE), only ? resolve(OUT) : made, join(made, 'vignettes.webp'), ...ORDER]));
  // Rien n'est remplacé avant que tout soit prêt.
  mkdirSync(OUT, { recursive: true });
  readdirSync(made).forEach((name) => copyFileSync(join(made, name), join(OUT, name)));
} finally {
  rmSync(work, { recursive: true, force: true });
}
