// Lumière de l'atelier : un panorama calculé par Cycles (hautes fenêtres, rampes, appliques de laiton), le même pour l'écran et pour le rendu réaliste.
import { EquirectangularReflectionMapping, PMREMGenerator } from 'three';
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';

// Part du panorama dans l'atelier en direct : le reste vient des projecteurs, qui dessinent les ombres.
export const GAIN = 0.55;

/** @param {ArrayBuffer} file contenu d'atelier.exr */
export async function loadLight(file) {
  const url = URL.createObjectURL(new Blob([file]));
  try { return Object.assign(await new EXRLoader().loadAsync(url), { mapping: EquirectangularReflectionMapping }); } finally { URL.revokeObjectURL(url); }
}

/** Version filtrée pour la 3D en direct, où chaque rugosité lit son propre niveau de flou. */
export function filterLight(renderer, sky) {
  const pmrem = new PMREMGenerator(renderer), { texture } = pmrem.fromEquirectangular(sky);
  pmrem.dispose();
  return texture;
}
