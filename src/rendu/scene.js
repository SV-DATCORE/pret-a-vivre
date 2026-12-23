// L'atelier tel qu'il est à l'écran, figé pour les rayons : pièces, matières et textures. Les effets d'écran restent dehors.
import { tuck } from './dessous.js';
import { createLedger, readable } from './matieres.js';
import { join } from './geometrie.js';

const SKIN = 'Mannequin';
const listOf = (m) => (Array.isArray(m) ? m : [m]);

/** Pièces visibles et leurs matières. `skip` : objets remplacés ou réservés à l'écran. */
export function pick(root, skip, ledger, parts = []) {
  if (!root.visible || skip.has(root)) return parts;
  const { geometry, material } = root;
  if (root.isMesh && !root.isInstancedMesh && geometry.attributes.normal && listOf(material).every(readable)) parts.push({ geometry, matrix: root.matrixWorld, materials: listOf(material).map(ledger.of) });
  root.children.forEach((child) => pick(child, skip, ledger, parts));
  return parts;
}

/** Glisse le corps de la tenue figée sous une de ses pièces de tissu. */
function layer(outfit, sheet) {
  const cloth = outfit.getObjectByName(sheet);
  if (!cloth) return;
  outfit.traverse((o) => { if (o.isMesh && o.material.name === SKIN) { const { geometry } = o; o.geometry = tuck(geometry, cloth.geometry); geometry.dispose(); } });
}

/**
 * @param {{ studio: object, outfit: import('three').Group }} options `outfit` : tenue figée (garment/fige.js), déjà à sa place dans le monde
 * @returns {{ mesh: object, ledger: object }}
 */
export function freeze({ studio, outfit }) {
  const { scene, mannequin, garments, drapes, vestes, pins, tailor, wardrobe } = studio, cloth = new Set(), pieces = [...Object.values(garments), ...drapes.all(), ...vestes.all()];
  [wardrobe.garment, wardrobe.lower, wardrobe.jacket].forEach((piece) => { if (piece) layer(outfit, piece.mesh.name); });
  outfit.updateMatrixWorld(true); scene.updateMatrixWorld(true);
  outfit.traverse((o) => { if (o.isMesh) for (const m of listOf(o.material)) for (const t of [m.map, m.normalMap]) if (t) cloth.add(t.source); });
  const ledger = createLedger({ fine: (t) => cloth.has(t.source) }), skip = new Set([pins.root, tailor.root, mannequin.root, ...pieces.map((g) => g.group)]);
  return { mesh: join([...pick(scene, skip, ledger), ...pick(outfit, new Set(), ledger)]), ledger };
}
