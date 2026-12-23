// Quatre épingles aux coins du logo choisi : on les tire pour l'agrandir et l'incliner.
import { CylinderGeometry, Group, Mesh, MeshPhysicalMaterial, SphereGeometry, Vector3 } from 'three';
import { clamp } from '../core/sdf.js';
import { fromLocal, regionAt } from '../garment/design.js';
import { FRAME } from '../garment/garment.js';

export const CORNERS = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map((c) => c.map((v) => v * FRAME));
const UP = new Vector3(0, 1, 0), SMALL = 0.0062, LARGE = 0.0105;

/** Une épingle, pointe vers le bas. */
export function createPin(head, steel) {
  const pin = new Group(), ball = new Mesh(new SphereGeometry(1, 24, 16), head), needle = new Mesh(new CylinderGeometry(0.0007, 0.0005, 0.02, 8), steel);
  ball.position.y = 0.016; needle.position.y = 0.006; ball.castShadow = true;
  pin.add(ball, needle);
  return pin;
}

export function createPins(scene) {
  const head = new MeshPhysicalMaterial({ color: '#f7bd16', roughness: 0.22, clearcoat: 1 }), steel = new MeshPhysicalMaterial({ color: '#d8dde4', metalness: 1, roughness: 0.25 });
  const root = new Group(), pins = CORNERS.map(() => createPin(head, steel)), normal = new Vector3(), side = new Vector3();
  root.add(...pins); root.visible = false;
  scene.add(root);
  let faces = [], known = null;
  return {
    root, heads: () => pins.map((p) => (root.visible && p.visible ? p.children[0].getWorldPosition(new Vector3()) : null)),
    // Suit le tissu image après image ; un coin hors du tissu n'a pas d'épingle.
    update(garment, spot) {
      root.visible = Boolean(spot);
      if (!spot) { known = null; return; }
      const points = CORNERS.map((c) => fromLocal(c, spot, garment.layout.size)), key = `${garment.type} ${points.join()}`;
      if (key !== known) { faces = [spot.at, ...points].map((p) => garment.find(p)); known = key; }
      const center = garment.locate(spot.at, spot.width, spot.angle, faces[0]);
      root.visible = Boolean(center);
      if (!center) return;
      const bead = clamp(spot.width * 0.065, SMALL, LARGE);
      pins.forEach((pin, i) => {
        pin.children[0].scale.setScalar(bead);
        const own = faces[i + 1] && garment.locate(points[i], 1, 0, faces[i + 1]);
        pin.visible = Boolean(own) && regionAt(points[i], garment.layout) === regionAt(spot.at, garment.layout);
        if (!pin.visible) return;
        pin.position.setFromMatrixPosition(own);
        normal.setFromMatrixColumn(center, 2).normalize();
        side.setFromMatrixColumn(center, 0).normalize().multiplyScalar(Math.sign(CORNERS[i][0]) * 0.5);
        pin.quaternion.setFromUnitVectors(UP, normal.add(side).normalize());
      });
    },
  };
}
