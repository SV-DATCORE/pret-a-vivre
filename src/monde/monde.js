// Le monde : deux tableaux, une caméra qui suit le fil, et la main du visiteur dans la soie.
import { PerspectiveCamera, Plane, Raycaster, Vector2, Vector3 } from 'three';
import { createSketch } from './croquis.js';
import { createSea, SEA_KEYS } from './mer.js';
import { createWaking } from './reveil.js';
import { createSalon, DYES, SALON_KEYS, SALON_TALL } from './salon.js';
import { shared } from './soie.js';
import { readKeys } from './voyage.js';

const DOOR = 1.5, DYED = 2.9, GONE = 0.04, GROUND = new Plane(new Vector3(0, 1, 0), -0.5);

export function createWorld({ renderer, name = 'Prêt-à-Vivre', small = false, calm = false }) {
  const camera = new PerspectiveCamera(28, 1, 0.06, 180), sea = createSea({ renderer, small, name }), salon = createSalon({ renderer, small });
  const ray = new Raycaster(), pointer = new Vector2(), spot = new Vector2(), hit = new Vector3(), aim = new Vector3(), eye = new Vector2(), hand = shared.uHand.value;
  const waking = createWaking({ calm });
  let sketch = calm ? null : createSketch({ renderer });
  let t = 0, awake = false, size = { w: 1, h: 1, ratio: 1 }, touch = 0, dyes = 0;
  const portrait = () => size.w / size.h < 0.8;
  const place = (dt) => {
    const k = readKeys(t < DOOR ? SEA_KEYS : portrait() ? SALON_TALL : SALON_KEYS, t), still = calm ? 0 : 1;
    eye.lerp(pointer, 1 - Math.exp(-2.6 * dt));
    camera.position.set(k.at[0] + eye.x * 0.22 * still, k.at[1] + eye.y * 0.09 * still, k.at[2]); aim.set(...k.aim);
    // Entre paysage et portrait, l'angle s'ouvre peu à peu : la silhouette tient toujours en largeur.
    const wide = Math.min(1, Math.max(0, (size.w / size.h - 0.46) / 1.0)), fov = k.tall + (k.fov - k.tall) * wide;
    if (Math.abs(camera.fov - fov) > 1e-3) { camera.fov = fov; camera.updateProjectionMatrix(); }
    camera.lookAt(aim); camera.updateMatrixWorld(); shared.uEye.value.copy(camera.position);
  };
  const feel = (dt) => {
    touch *= Math.exp(-0.9 * dt);
    if (t < DOOR && touch > 0.01) { ray.setFromCamera(pointer, camera); if (ray.ray.intersectPlane(GROUND, hit)) { const s = 1 - Math.exp(-5 * dt); hand.x += (hit.x - hand.x) * s; hand.y += (hit.z - hand.y) * s; } }
    hand.z += (touch - hand.z) * (1 - Math.exp(-3 * dt));
  };
  // Chaque robe est approchée par une colonne verticale : on cherche la plus proche que le regard traverse.
  const pick = (x, y) => {
    ray.setFromCamera(spot.set(x, y), camera);
    const { origin: o, direction: d } = ray.ray, flat = d.x ** 2 + d.z ** 2;
    return salon.figures.reduce((best, { root: { position: p } }, i) => {
      const along = ((p.x - o.x) * d.x + (p.z - o.z) * d.z) / flat, off = Math.hypot(o.x + d.x * along - p.x, o.z + d.z * along - p.z), height = o.y + d.y * along;
      return along > 0 && along < best.along && off < 0.55 && height > -0.1 && height < 2 ? { i, along } : best;
    }, { i: -1, along: Infinity }).i;
  };
  return {
    camera, sea, salon, get t() { return t; }, set t(v) { t = v; },
    wake() { awake = true; waking.start(); },
    /** Part de l'image que la couleur a gagnée : 0 tant que la robe n'est qu'un croquis, 1 quand elle est en soie. */
    get life() { return waking.life; },
    /** Position de la main, de -1 à 1. */
    point(x, y) { touch = Math.min(1, touch + 2.2 * Math.hypot(x - pointer.x, y - pointer.y)); pointer.set(x, y); },
    /** Rang de la robe sous ce point, ou -1. */
    over(x, y) { return t < DYED ? -1 : pick(x, y); },
    /** Robe touchée : elle change de teinture. Renvoie le nom du bain, ou `null`. */
    tap(x, y) {
      const i = this.over(x, y);
      if (i < 0) return null;
      dyes += 1; const dye = DYES[(i + dyes) % DYES.length];
      return salon.redye(i, dye.hex) ? dye.label : null;
    },
    resize(w, h, ratio = 1) { size = { w, h, ratio }; camera.aspect = w / h; camera.updateProjectionMatrix(); },
    update(dt) {
      if (!calm) shared.uTime.value += dt; feel(dt); place(dt); waking.update(dt, t > GONE);
      if (sketch && waking.done) { sketch.dispose(); sketch = null; }
      (t < DOOR ? sea : salon).update({ t, dt, camera, portrait: portrait(), awake, calm, ratio: size.ratio * size.h / 900 });
    },
    render() { renderer.render((t < DOOR ? sea : salon).scene, camera); if (t < DOOR) sketch?.cover({ camera, waking, time: shared.uTime.value }); },
    /** Compile les deux tableaux avant l'ouverture, pour ne pas saccader au passage. */
    async warm() {
      await Promise.all([renderer.compileAsync(sea.scene, camera), renderer.compileAsync(salon.scene, camera)]);
      // Derrière le rideau, chaque tableau est peint une fois : formes et ombres sont déjà sur la carte graphique au premier passage.
      const here = t;
      [2, 3.9, 5, here].forEach((stop) => { t = stop; this.update(0); this.render(); });
    },
  };
}
