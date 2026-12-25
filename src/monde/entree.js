// L'entrée du site : le monde, le voyage et sa couche lisible, présentés comme une seule scène.
import { bindGestures } from './gestes.js';
import { createWorld } from './monde.js';
import { createVisit } from './visite.js';
import { createVoyage } from './voyage.js';

const DOOR = 1.5, STEP = 0.52, FLASH = 1.7;

/**
 * @param {{ renderer: object, canvas: HTMLElement, root: HTMLElement, name: string, small: boolean, calm: boolean, active: () => boolean, play: (sound: string) => void }} options
 */
export async function createEntrance({ renderer, canvas, root, name, small, calm, active, play }) {
  const world = createWorld({ renderer, name, small, calm }), voyage = createVoyage({ calm });
  const visit = createVisit({ root, onGo: (stop) => { if (stop !== voyage.stop) play('tissage'); voyage.go(stop); } });
  bindGestures({ canvas, active, voyage, world, onDye: (dye) => { play('pose'); visit.dye(dye); } });
  world.resize(innerWidth, innerHeight, renderer.getPixelRatio()); world.update(0); visit.update(0, world.life);
  await world.warm();
  let last = 0, beat = 0, burst = 0, dry = true;
  // Le son suit le décor : souffle au passage du chas, pas et flashs pendant le défilé.
  const listen = (t, dt) => {
    if (dry && world.life > 0) { dry = false; if (!calm) play('tissage'); } // la couleur gagne le croquis
    if ((last - DOOR) * (t - DOOR) < 0) play('envol');
    if (Math.floor(t + 0.004) !== Math.floor(last + 0.004) && Math.abs(t - Math.round(t)) < 0.1) play('clic');
    last = t;
    if (t < 3.75 || t > 4.3 || calm) return;
    beat += dt; burst += dt;
    if (beat > STEP) { beat -= STEP; play('pas'); }
    if (burst > FLASH) { burst = 0; play('flash'); }
  };
  return {
    world, voyage,
    /** Le rideau est levé : le nom de la maison se trace. */
    wake() { world.wake(); },
    /** Rien ne bouge qu'on pourrait saccader : ni la caméra, ni la couleur qui gagne le croquis. */
    get still() { return !voyage.moving && world.life === 1; },
    /** Le croquis coûte un peu plus à peindre, le temps du réveil : ce n'est pas le moment de juger la machine. */
    get waking() { return world.life < 1; },
    resize(w, h, ratio) { world.resize(w, h, ratio); },
    advance(dt) { const t = voyage.update(dt); world.t = t; world.update(dt); visit.update(t, world.life); listen(t, dt); },
    render() { world.render(); },
  };
}
