// Construit src/assets/accessoires.glb à partir de tools/accessoires.sculta (moteur sculta-3d, WASM).
import { readFileSync, writeFileSync } from 'node:fs';
import { loadSculta } from 'sculta-3d';

const session = (await loadSculta()).createSession();
const report = session.eval(readFileSync('tools/accessoires.sculta', 'utf8'), { strict: true });
for (const [name, p] of Object.entries(report.parts)) console.log(name.padEnd(16), p.tris, 'triangles', p.watertight ? 'étanche' : 'OUVERT');
if (report.warnings?.length) console.log(report.warnings.join('\n'));
const glb = session.exportSceneBytes('glb');
writeFileSync('src/assets/accessoires.glb', glb);
console.log(`${(glb.length / 1e6).toFixed(2)} Mo en ${Math.round(report.elapsed_ms)} ms`);
if (process.argv[2]) for (const part of process.argv.slice(3)) writeFileSync(`${process.argv[2]}/${part}.png`, session.exportViewPngBytes({ part, size: 360, view: 'iso', labels: false }));
