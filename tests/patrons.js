// Ce que les tests du patron partagent : les pièces de l'atelier, taillées sans l'atelier.
import { createSilhouette, PLAIN, SILHOUETTES } from '../src/body/silhouettes.js';
import { drapedDesign, enrollDraped, MODELS, vesteDesign, VESTES } from '../src/garment/models.js';
import { fileOf } from '../src/garment/souples.js';
import { garments, geo, read } from './outils.js';

const bodies = new Map([['elancee', PLAIN]]), files = new Map();
/** @param {string} id */
export function corps(id) {
  if (!bodies.has(id)) bodies.set(id, createSilhouette(id, geo, read(`src/assets/silhouettes/${id}.bin`)));
  return { silhouette: bodies.get(id), homme: SILHOUETTES.find((s) => s.id === id).kind === 'homme' };
}
const file = (name) => { if (!files.has(name)) files.set(name, read(`src/assets/vestiaire/${name}.bin`)); return files.get(name); };
export const TENUE = { type: 'tee', corps: '#ffffff', manches: '#ffffff', bas: '#ffffff', surtout: '#ffffff', tissu: 'uni', toile: 'uni', drap: 'uni', motif: 'uni', galon: 'simple', coupe: 'droite', port: 'libre', zones: [], poche: true };
/** Une pièce portée, comme `vetementsDe` la rend. @param {string} name modèle, bas ou veste @param {object} [more] réglages de la création, `trims` à part */
export function porte(name, { trims = {}, ...more } = {}) {
  const design = { ...TENUE, ...more };
  if (Object.hasOwn(MODELS, name)) return { role: 'haut', garment: garments[name], design: { ...design, type: name }, kind: null, trims };
  if (Object.hasOwn(VESTES, name)) return { role: 'veste', garment: file(name), design: vesteDesign({ ...design, type: 'chemise', veste: name }), kind: name, trims };
  if (Object.hasOwn(geo.bottoms, name)) return { role: 'bas', garment: geo.bottoms[name], design, kind: name, trims };
  const garment = file(fileOf(name)); enrollDraped(name, garment);
  return { role: 'bas', garment, design: drapedDesign({ ...design, bottom: name, port: name === 'combinaison' ? 'rentre' : 'libre', type: 'chemise' }), kind: name, trims };
}
/** Longueur de tous les bords d'un rôle, en mètres. */
export const mesure = (bords, ...roles) => bords.filter((b) => roles.includes(b.role)).reduce((s, b) => s + b.points.reduce((t, p, i) => (i ? t + Math.hypot(p[0] - b.points[i - 1][0], p[1] - b.points[i - 1][1]) : 0), 0), 0);
export const boiteDe = (path) => [Math.min(...path.map((p) => p[0])), Math.min(...path.map((p) => p[1])), Math.max(...path.map((p) => p[0])), Math.max(...path.map((p) => p[1]))];
export const aireDe = (path) => path.reduce((s, [x, y], i) => { const [u, v] = path[(i + 1) % path.length]; return s + (x * v - u * y) / 2; }, 0);
/** Un tour se recoupe-t-il ? */
export function croise(path) {
  const side = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])), n = path.length;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (!i && j === n - 1) continue; const [a, b, c, d] = [path[i], path[(i + 1) % n], path[j], path[(j + 1) % n]]; if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return [a.map((v) => Math.round(v * 1000)), c.map((v) => Math.round(v * 1000))]; }
  return null;
}
/** Point dans un tour. */
export const dedans = (path, [x, y]) => path.reduce((inside, a, i) => { const b = path[(i + 1) % path.length]; return (a[1] > y) !== (b[1] > y) && x < a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) ? !inside : inside; }, false);
