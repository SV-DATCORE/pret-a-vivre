// Livre la passementerie à l'application : les motifs cousus dans Blender (scripts/couture.mjs) et leurs vignettes, photographiées par Cycles dans la lumière de l'atelier.
// node scripts/passementerie.mjs [--pieces | --vignettes]
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseGeometry, writeGeometry } from '../src/core/geometry.js';
import { blender } from './blender.mjs';

const SEWN = 'tools/couture/couture.bin', OUT = 'src/assets/passementerie', SIDE = 144; // côté d'une vignette, en pixels
// Ordre des cases : celui de VIGNETTES dans src/ui/panels/finitions.js, vérifié par les tests.
export const ORDER = ['volant', 'perles', 'paillettes', 'zip', 'noeud', 'noeud-long', 'bouton-dore', 'bouton-nacre', 'bouton-corne', 'bouton-strass', 'bouton-perle', 'bouton-tissu'];

async function main(only) {
  mkdirSync(OUT, { recursive: true });
  if (only !== '--vignettes') {
    const b = readFileSync(SEWN), { passementerie } = parseGeometry(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
    if (!passementerie) throw new Error('Aucune garniture cousue : lancer d’abord node scripts/couture.mjs passementerie/volant,…');
    writeFileSync(`${OUT}/pieces.bin`, writeGeometry(passementerie));
    console.log(`${OUT}/pieces.bin : ${(statSync(`${OUT}/pieces.bin`).size / 1e3).toFixed(0)} Ko`);
  }
  if (only !== '--pieces') {
    await blender('tools/couture/vitrine.py', [resolve(SEWN), resolve(OUT, 'vignettes.webp'), resolve('src/assets/atelier.exr'), String(SIDE), ...ORDER]);
    console.log(`${OUT}/vignettes.webp : ${(statSync(`${OUT}/vignettes.webp`).size / 1e3).toFixed(0)} Ko`);
  }
}
if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) await main(process.argv[2]);
