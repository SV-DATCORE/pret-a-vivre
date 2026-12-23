// Le temps d'un travail qui emprunte la scène, l'affichage s'arrête et les commandes attendent.

/**
 * @param {{ loop: { paused: boolean, pause: () => void, resume: () => void }, house: { held: boolean } }} parts `house.held` : vrai pendant le travail
 * @returns {(work: () => Promise<void>) => Promise<void>} l'affichage ne reprend que si c'est ce travail qui l'a arrêté : une table ouverte ou un tournage le tiennent peut-être déjà
 */
export function createHold({ loop, house }) {
  return async (work) => {
    const running = !loop.paused;
    loop.pause(); house.held = true;
    try { await work(); } finally { house.held = false; if (running) loop.resume(); }
  };
}
