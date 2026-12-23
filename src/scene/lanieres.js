// Lanières de suspension : cousues dans les côtés d'une tenue sans épaules, elles passent par-dessus le cintre.
import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Vector3 } from 'three';

const SIDE = 0.14, REACH = 0.02, DEPTH = 0.04, SEWN = 0.012, HALF = 0.0035, STEPS = 28;

/**
 * Point du bord supérieur, devant ou derrière, à quelques centimètres de la couture de côté.
 * @param {{ count: number, getX: Function, getY: Function, getZ: Function }} position @param {number} side -1 ou 1 @param {number} face 1 devant, -1 derrière
 */
export function edgePoint(position, side, face) {
  let best = null;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    if (Math.abs(x * side - SIDE) < REACH && z * face > DEPTH && (!best || y > best.y)) best = new Vector3(x, y, z);
  }
  return best;
}

/**
 * Les deux lanières d'une tenue, dans son repère. @param {object} position sommets de la tenue
 * @param {(x: number) => number} hanger hauteur du dessus du cintre à cette distance du crochet
 */
export function createStraps(position, hanger) {
  const points = [], index = [];
  for (const side of [-1, 1]) {
    const front = edgePoint(position, side, 1), back = edgePoint(position, side, -1);
    if (!front || !back) continue;
    const x = side * (SIDE - 0.015), top = hanger(Math.abs(x)), over = (z, y) => new Vector3(x, y, z);
    // Elle part de l'intérieur du bord, monte devant le bois, passe dessus et redescend derrière.
    const curve = new CatmullRomCurve3([front.clone().add(new Vector3(0, -SEWN, -0.003)), front.clone().lerp(over(0.02, top - 0.012), 0.6), over(0.02, top - 0.012), over(0, top + 0.004), over(-0.02, top - 0.012), back.clone().lerp(over(-0.02, top - 0.012), 0.6), back.clone().add(new Vector3(0, -SEWN, 0.003))], false, 'centripetal');
    const start = points.length / 3;
    curve.getPoints(STEPS).forEach((p, i) => {
      points.push(p.x - HALF, p.y, p.z, p.x + HALF, p.y, p.z);
      const a = start + 2 * i;
      if (i < STEPS) index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    });
  }
  const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(points), 3)).setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
