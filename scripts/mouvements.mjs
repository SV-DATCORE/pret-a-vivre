// Anime le mannequin dans Blender à partir du catalogue (src/body/tendances.js, src/body/attitudes.js) et écrit src/assets/mouvements.bin.
// npm run mouvements [-- scène.blend]   garde aussi la scène Blender : une Action par mouvement, à ouvrir et à retoucher.
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ATTITUDES } from '../src/body/attitudes.js';
import { parseClips } from '../src/body/clips.js';
import { createDirector } from '../src/body/motion.js';
import { dress } from '../src/body/poses.js';
import { BONES, restPos } from '../src/body/skeleton.js';
import { MAISON, paceOf, TENDANCES } from '../src/body/tendances.js';
import { blender } from './blender.mjs';

const root = new URL('../', import.meta.url), target = new URL('src/assets/mouvements.bin', root), script = fileURLToPath(new URL('tools/mouvements/fabrique.py', root));
const OPEN = 1, FPS = 30; // bras à peine décollés du corps dans une pose tenue, en degrés ; images par seconde dans Blender (tools/mouvements/rig.py)

const brief = () => ({
  rest: Object.fromEntries(BONES.map(({ name }) => [name, restPos(name)])), parents: Object.fromEntries(BONES.map(({ name, parent }) => [name, parent])),
  poses: Object.fromEntries(Object.entries(ATTITUDES).map(([id, pose]) => { const { q, shift } = dress(pose, { open: OPEN }); return [id, { q: q.map((v) => v.toArray()), shift: shift.toArray() }]; })),
  // `beat` : durée d'un temps, en images.
  trends: Object.fromEntries(Object.entries({ Marche: MAISON, ...TENDANCES }).map(([id, trend]) => [id, { ...trend, beat: paceOf(trend).beat * FPS }])),
});

const folder = await mkdtemp(join(tmpdir(), 'mouvements-'));
try {
  const source = join(folder, 'mouvements.json'), draft = join(folder, 'mouvements.bin'), scene = process.argv[2] ? [resolve(process.argv[2])] : [];
  await writeFile(source, JSON.stringify(brief()));
  const said = await blender(script, [source, draft, ...scene]), bytes = await readFile(draft);
  const clips = parseClips(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  createDirector(clips); // s'arrête ici s'il manque un mouvement : l'atelier garde alors l'ancien fichier
  await writeFile(target, bytes);
  console.log(said.split('\n').filter((line) => line.startsWith('geste')).join('\n'));
  console.log(`${Object.keys(clips).length} mouvements, ${Math.round((await stat(target)).size / 1024)} Ko dans src/assets/mouvements.bin`);
} finally { await rm(folder, { recursive: true, force: true }); }
