// Lumière de l'atelier : un panorama calculé par Cycles (hautes fenêtres, rampes, appliques de laiton), le même pour l'écran et pour le rendu réaliste.
import { EquirectangularReflectionMapping, PMREMGenerator } from 'three';
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';
import url from '../assets/atelier.exr?url';

// Part du panorama dans l'atelier en direct : le reste vient des projecteurs, qui dessinent les ombres.
export const GAIN = 0.55;

export async function loadLight() {
  const sky = await new EXRLoader().loadAsync(url);
  sky.mapping = EquirectangularReflectionMapping;
  return sky;
}

/** Version filtrée pour la 3D en direct, où chaque rugosité lit son propre niveau de flou. */
export function filterLight(renderer, sky) {
  const pmrem = new PMREMGenerator(renderer), { texture } = pmrem.fromEquirectangular(sky);
  pmrem.dispose();
  return texture;
}
