// Pointage dans la scène : poser, attraper, agrandir ou incliner un logo ; désigner une tenue du portant.
import { Matrix4, Plane, Raycaster, Vector2, Vector3 } from 'three';
import { COLLAR_FOLD } from '../garment/atlas.js';
import { fromLocal, resolvePlacements, toLocal } from '../garment/design.js';
import { WAIST } from '../garment/models.js';
import { CORNERS } from './pins.js';

const REACH = { mouse: 16, touch: 30 }, GRIP = 0.56, SNAP = 5, NUDGE_MARGIN = 0.001;
const degrees = (r) => (r * 180) / Math.PI;
/** Angle aimanté sur les quarts de tour et les diagonales. @param {number} a @returns {number} */
export const snapAngle = (a) => { const step = Math.round(a / 45) * 45; return Math.abs(a - step) < SNAP ? step : a; };
/** Nouvelle taille et nouvel angle quand l'épingle `corner` est tirée en `local` (mètres, logo droit). */
export function stretchTo([x, y], corner) {
  const reach = Math.hypot(...corner);
  return { width: Math.hypot(x, y) / reach, angle: snapAngle(degrees(Math.atan2(corner[1], corner[0]) - Math.atan2(y, x))) };
}

export function createPicker({ rig, wardrobe, rack, store, pins, size }) {
  const ray = new Raycaster(), ndc = new Vector2(), plane = new Plane(), hitPoint = new Vector3(), seen = new Vector3();
  const aim = (x, y) => { const { w, h } = size(); ndc.set((x / w) * 2 - 1, 1 - (y / h) * 2); ray.setFromCamera(ndc, rig.camera); };
  // Le pan rentré sous la ceinture est masqué au rendu : on ignore ses faces au pointage.
  const visible = (hit) => {
    if (store.get().design.port !== 'rentre' || hit.object !== wardrobe.garment.mesh || !hit.face) return true;
    const rest = hit.object.geometry.attributes.rest, { a, b, c } = hit.face;
    const rx = (rest.getX(a) + rest.getX(b) + rest.getX(c)) / 3;
    const ry = (rest.getY(a) + rest.getY(b) + rest.getY(c)) / 3;
    return !(ry < WAIST && Math.abs(rx) < 0.26);
  };
  // Une veste couvre le haut : on ne pose rien à travers elle.
  const hides = ({ distance }) => wardrobe.jacket && ray.intersectObjects(wardrobe.jacket.cut, false).some((over) => over.distance < distance);
  const fabric = (x, y) => { aim(x, y); const found = ray.intersectObjects(wardrobe.garment.cut, false).find(visible), hit = found && !hides(found) ? found : null, at = hit?.uv && [hit.uv.x, hit.uv.y]; return at && at[1] < COLLAR_FOLD ? at : null; };
  const spots = () => { const { design, placements } = store.get(); return resolvePlacements(design, placements).map(wardrobe.garment.stretched); };
  const pinAt = (x, y, kind) => {
    const { w, h } = size(), reach = REACH[kind] ?? REACH.mouse;
    const far = pins.heads().map((p) => { if (!p) return Infinity; seen.copy(p).project(rig.camera); return Math.hypot(((seen.x + 1) / 2) * w - x, ((1 - seen.y) / 2) * h - y); });
    const best = far.indexOf(Math.min(...far));
    return best >= 0 && far[best] < reach ? best : -1;
  };
  const onScreen = (p) => { const { w, h } = size(); seen.copy(p).project(rig.camera); return [((seen.x + 1) / 2) * w, ((1 - seen.y) / 2) * h]; };
  const centre = (id) => {
    const spot = spots().find((p) => p.id === id), flat = spot && wardrobe.garment.locate(spot.at);
    return flat ? onScreen(hitPoint.setFromMatrixPosition(flat)) : null;
  };
  // Écart entre le doigt et le centre du logo, à l'écran : le même d'une pièce de tissu à l'autre.
  const gripOf = (id, [x, y]) => { const c = centre(id); return c ? [x - c[0], y - c[1]] : [0, 0]; };
  return {
    fabric, gripOf,
    /** Centre d'un logo à l'écran, en pixels. */
    centre,
    // Ce que le doigt touche : une épingle du logo choisi, un logo, ou rien.
    logo(x, y, kind = 'mouse') {
      if (!wardrobe.dressed) return null;
      const at = fabric(x, y), list = spots(), chosen = list.find((p) => p.id === store.get().logoId);
      const inside = (p, limit) => at && toLocal(at, p, wardrobe.garment.layout.size).every((v) => Math.abs(v) < limit);
      // Le cœur du logo déplace toujours, même quand les épingles sont très proches.
      const corner = chosen && !inside(chosen, 0.3) ? pinAt(x, y, kind) : -1;
      if (corner >= 0) return { id: chosen.id, corner };
      const found = chosen && inside(chosen, GRIP) ? chosen : list.findLast((p) => inside(p, GRIP));
      return found ? { id: found.id, grip: gripOf(found.id, [x, y]) } : null;
    },
    drag(grab, x, y) {
      const spot = spots().find((p) => p.id === grab.id);
      if (!spot) return;
      if (grab.corner === undefined) {
        const at = fabric(x - grab.grip[0], y - grab.grip[1]);
        if (at) store.dispatch('adjustLogo', grab.id, { at });
        return;
      }
      const flat = wardrobe.garment.locate(spot.at);
      if (!flat) return;
      aim(x, y);
      plane.setFromNormalAndCoplanarPoint(seen.setFromMatrixColumn(flat, 2), hitPoint.setFromMatrixPosition(flat));
      if (!ray.ray.intersectPlane(plane, hitPoint)) return;
      hitPoint.applyMatrix4(new Matrix4().copy(flat).invert());
      store.dispatch('adjustLogo', grab.id, stretchTo([hitPoint.x, hitPoint.y], CORNERS[grab.corner]));
    },
    // Décale le logo choisi de quelques centimètres, sans sortir du tissu.
    nudge(id, dx, dy) {
      const spot = spots().find((p) => p.id === id);
      if (!spot) return;
      const at = fromLocal([dx, dy], { ...spot, width: 1, angle: 0 }, wardrobe.garment.layout.size);
      if (wardrobe.garment.find([at[0] + Math.sign(dx) * NUDGE_MARGIN, at[1]])) store.dispatch('adjustLogo', id, { at });
    },
    example(x, y) {
      aim(x, y);
      const [hit] = ray.intersectObjects(rack.hit.filter((m) => m.parent.parent.visible), false), id = hit?.object.userData.example ?? null;
      rack.hover(id);
      return id;
    },
  };
}
