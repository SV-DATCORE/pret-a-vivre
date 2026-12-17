// Naissance du vêtement : un fil part de la bobine, tourne autour du corps et tisse la tenue de bas en haut.
import { Vector3 } from 'three';
import { lerp } from '../core/sdf.js';
import { easing } from '../core/tween.js';
import { createRope } from './rope.js';

const LOW = 0.7, HIGH = 1.66, TURNS = 1.35;

export function createWeaver(scene, timeline) {
  const rope = createRope({ radius: 0.0052, segments: 110 });
  rope.mesh.visible = false;
  scene.add(rope.mesh);
  const start = new Vector3(), ring = (a, y, out) => { const r = 0.31 - 0.07 * Math.max(0, (y - 1.3) / 0.3); return out.set(Math.sin(a) * r * 1.12, y, Math.cos(a) * r * 0.86); };
  const p = new Vector3();
  const wind = (from, y, angle, taut) => rope.shape((t, out) => {
    const lead = 0.34;
    if (t < lead) { const k = t / lead; ring(angle, y + 0.015, p); out.lerpVectors(from, p, k); out.y += Math.sin(Math.PI * k) * 0.28 * taut; } else { const k = (t - lead) / (1 - lead); ring(angle - k * TURNS * Math.PI * 2, y + 0.015 - k * 0.045, out); }
  });
  return {
    // `origin` : sommet de la bobine d'où part le fil.
    weave({ garment, origin, color, base, duration = 2.7 }) {
      start.copy(origin);
      rope.mesh.material.color.set(color);
      rope.mesh.visible = true;
      garment.setReveal(LOW);
      return timeline.run(duration, (t) => { const y = lerp(LOW, HIGH, t); garment.setReveal(y); wind(start, Math.min(1.5, y - 0.09) + base, t * 34, 1 - t * 0.4); }, { ease: easing.inOut, key: 'tissage' })
        .then((done) => { if (done) { garment.setReveal(2); rope.mesh.visible = false; } return done; });
    },
    // Un simple tour de fil quand on change de couleur.
    wrap({ origin, color, base }) {
      start.copy(origin);
      rope.mesh.material.color.set(color);
      rope.mesh.visible = true;
      return timeline.run(0.95, (t) => wind(start, lerp(0.85, 1.42, t) + base, t * 15, 1 - t), { ease: easing.inOut, key: 'tissage' }).then((done) => { if (done) rope.mesh.visible = false; });
    },
    stop(garment) { timeline.cancel('tissage'); rope.mesh.visible = false; garment.setReveal(2); },
  };
}
