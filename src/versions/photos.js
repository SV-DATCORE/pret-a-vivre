// Deux photos de la même place : la version gardée et la tenue en cours, dans la même pose, sous le même regard.
import { settle } from '../export/files.js';

const REST = 1.2; // temps laissé au tissu pour tomber, en secondes simulées

const copyOf = ({ width, height }) => Object.assign(document.createElement('canvas'), { width, height });
/** Ce que montre la scène à cet instant. @param {object} studio @returns {HTMLCanvasElement} */
export function shoot(studio) {
  const { domElement } = studio.renderer, copy = copyOf(domElement);
  studio.render(); copy.getContext('2d').drawImage(domElement, 0, 0);
  return copy;
}

/**
 * La boucle d'affichage doit être arrêtée : la scène est prêtée le temps des deux photos, puis rendue.
 * @param {object} studio @param {object} version voir ecart.js @returns {Promise<{ kept: HTMLCanvasElement, current: HTMLCanvasElement }>}
 */
export async function shootPair(studio, version) {
  const pose = async () => { studio.show.direct('poser'); await settle(studio, REST); return shoot(studio); };
  const kept = await studio.borrow(version, pose), current = await studio.borrow({}, pose);
  return { kept, current };
}
