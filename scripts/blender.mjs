// Lance un script Python dans Blender, sans fenêtre. BLENDER=chemin si Blender n'est pas à sa place habituelle.
import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';

const installed = () => {
  const home = 'C:/Program Files/Blender Foundation';
  const versions = existsSync(home) ? readdirSync(home).sort((a, b) => b.localeCompare(a, 'en', { numeric: true })).map((v) => `${home}/${v}/blender.exe`) : [];
  return [...versions, '/Applications/Blender.app/Contents/MacOS/Blender'].find((path) => existsSync(path)) ?? 'blender';
};

/** @param {string} script fichier Python @param {string[]} args @returns {Promise<string>} ce que le script a écrit */
export const blender = (script, args) => new Promise((resolve, reject) => {
  const run = spawn(process.env.BLENDER ?? installed(), ['--background', '--factory-startup', '-noaudio', '--python-exit-code', '1', '--python', script, '--', ...args]);
  let said = '';
  for (const stream of [run.stdout, run.stderr]) stream.setEncoding('utf8').on('data', (text) => { said += text; });
  run.on('error', (e) => reject(new Error(`Blender n’a pas démarré (${e.message}). Indiquer son chemin dans la variable BLENDER.`)));
  run.on('close', (code) => (code === 0 ? resolve(said) : reject(new Error(`Blender a échoué :\n${said}`))));
});
