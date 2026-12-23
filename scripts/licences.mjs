// Mentions des éléments de tiers livrés avec le site : leurs licences demandent de les joindre. Écrit `licences.txt` à la construction.
import { readFile } from 'node:fs/promises';

const APACHE = 'node_modules/@fontsource/yellowtail/LICENSE', MIT = 'node_modules/three/LICENSE';
const EXR = 'node_modules/three/examples/jsm/loaders/EXRLoader.js';
/** @type {{ name: string, about: string, file?: string, pick?: (text: string) => string }[]} */
export const NOTICES = [
  { name: 'three.js', about: 'https://threejs.org', file: MIT },
  { name: 'fflate', about: 'Copyright (c) Arjun Barrett, https://github.com/101arrowz/fflate. Licence MIT, même texte que three.js ci-dessus.' },
  { name: 'meshoptimizer', about: 'Copyright (C) 2016-2026, by Arseny Kapoulkine, https://github.com/zeux/meshoptimizer. Licence MIT, même texte que three.js ci-dessus.' },
  { name: 'TinyEXR et OpenEXR, repris par three.js', about: 'Lecture du panorama de lumière', file: EXR, pick: (text) => text.slice(text.indexOf('// Copyright (c) 2014'), text.indexOf('// // End of OpenEXR license')).replace(/^\/\/ ?(\/\/ ?)?/gm, '') },
  { name: 'three-mesh-bvh', about: 'https://github.com/gkjohnson/three-mesh-bvh', file: 'node_modules/three-mesh-bvh/LICENSE' },
  { name: 'Mediabunny', about: 'Copyright (c) Vanilagy et contributeurs. Code source, non modifié : https://github.com/Vanilagy/mediabunny', file: 'node_modules/mediabunny/LICENSE' },
  { name: 'MediaPipe Face Detection', about: 'Copyright The MediaPipe Authors, https://github.com/google-ai-edge/mediapipe. Licence Apache 2.0, même texte que Yellowtail ci-dessous.' },
  { name: 'Police Yellowtail', about: 'Via Fontsource', file: APACHE },
  { name: 'Police Archivo', about: 'Via Fontsource', file: 'node_modules/@fontsource-variable/archivo/LICENSE' },
  { name: 'Police Bagel Fat One', about: 'Via Fontsource', file: 'node_modules/@fontsource/bagel-fat-one/LICENSE' },
  { name: 'Police Graduate', about: 'Via Fontsource', file: 'node_modules/@fontsource/graduate/LICENSE' },
  { name: 'Police Big Shoulders', about: 'https://github.com/xotypeco/big_shoulders', file: 'src/assets/polices/LICENCE-big-shoulders.txt' },
  { name: 'Police Playwrite France Traditionnelle', about: 'https://github.com/TypeTogether/Playwrite', file: 'src/assets/polices/LICENCE-playwrite.txt' },
  { name: 'MakeHuman', about: 'Corps de base du mannequin, http://www.makehumancommunity.org. CC0 1.0, domaine public.' },
  { name: 'CMU Graphics Lab Motion Capture Database', about: 'The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.' },
];
const HEAD = `Prêt-à-Vivre
Copyright © 2026 SV DATCORE. Tous droits réservés. https://svdatcore.com
Toute réutilisation demande l'autorisation écrite de SV DATCORE ou une licence payante : contact@svdatcore.com

Les éléments ci-dessous appartiennent à leurs auteurs et restent sous leur propre licence.`;

export async function writeNotices(read = (file) => readFile(file, 'utf8')) {
  const parts = await Promise.all(NOTICES.map(async ({ name, about, file, pick = (text) => text }) => {
    const text = file ? pick(await read(file)).trim() : '';
    if (file && text.length < 200) throw new Error(`Licence introuvable ou vide : ${name} (${file}).`);
    return [`${'='.repeat(79)}\n${name}\n${about}`, text].filter(Boolean).join('\n\n');
  }));
  return `${[HEAD, ...parts].join('\n\n')}\n`;
}

/** Module de Vite : ajoute `licences.txt` au site construit. */
export const notices = () => ({ name: 'licences', apply: 'build', async generateBundle() { this.emitFile({ type: 'asset', fileName: 'licences.txt', source: await writeNotices() }); } });
