// Le décor du rendu réaliste : pierre polie veinée et lampes à surface, d'après la galerie affichée.
import { CanvasTexture, Color, RepeatWrapping, SRGBColorSpace, Vector3 } from 'three';

const SHEET = 1024, VEINS = 13, STEPS = 26;

// Hasard répétable : le même sol à chaque rendu.
const random = (seed) => { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
const grey = (v) => `rgb(${v},${v},${v})`;

function vein(g, dice, x, y) {
  let [px, py, turn] = [x, y, dice() * 6.3];
  g.beginPath(); g.moveTo(px, py);
  for (let k = 0; k < STEPS; k++) { turn += (dice() - 0.5) * 0.9; px += Math.cos(turn) * 22; py += Math.sin(turn) * 22; g.lineTo(px, py); }
  g.strokeStyle = dice() > 0.6 ? 'rgba(255,255,255,.16)' : 'rgba(0,0,0,.09)'; g.lineWidth = 0.6 + dice() * 2.6; g.stroke();
}

/** Quatre dalles qui se raccordent, avec leurs joints et de fines veines. */
export function slabs() {
  const canvas = Object.assign(document.createElement('canvas'), { width: SHEET, height: SHEET }), g = canvas.getContext('2d'), half = SHEET / 2, dice = random(7);
  for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    g.save(); g.beginPath(); g.rect(x * half, y * half, half, half); g.clip();
    g.fillStyle = grey((x + y) % 2 ? 250 : 222); g.fillRect(x * half, y * half, half, half);
    for (let v = 0; v < VEINS; v++) vein(g, dice, (x + dice()) * half, (y + dice()) * half);
    g.strokeStyle = 'rgba(0,0,0,.42)'; g.lineWidth = 2.4; g.strokeRect(x * half, y * half, half, half);
    g.restore();
  }
  return Object.assign(new CanvasTexture(canvas), { colorSpace: SRGBColorSpace, wrapS: RepeatWrapping, wrapT: RepeatWrapping, generateMipmaps: false });
}

const UP = new Vector3(0, 1, 0);

/**
 * Remplace une lampe lointaine par un disque lumineux qui donne le même éclairement au sujet : les ombres deviennent douces.
 * @param {{ at: Vector3, to: Vector3, color: object, light: number, radius: number, cone?: [number, number], turn?: number }} source `light` : éclairement au sujet
 * @returns {number[]} douze nombres : centre et rayon, axe et cosinus du bord, éclat et cosinus du cœur
 */
export function softbox({ at, to, color, light, radius, cone = [-2, -1.5], turn = 0 }) {
  const from = at.clone().sub(to).applyAxisAngle(UP, turn), far = from.length(), power = (light * far * far) / (Math.PI * radius * radius), axis = from.clone().multiplyScalar(-1 / far), place = from.add(to);
  return [...place.toArray(), radius, ...axis.toArray(), cone[0], color.r * power, color.g * power, color.b * power, cone[1]];
}

/** Lampes du studio au moment du rendu. */
export function lampsOf({ key, rim, spot }, turn = 0) {
  const sun = (l, radius) => softbox({ at: l.position, to: l.target.position, color: l.color, light: l.intensity, radius, turn }), lamps = [sun(key, 0.75), sun(rim, 0.55)];
  if (spot.intensity > 0.01) {
    const far = spot.position.distanceTo(spot.target.position), light = spot.intensity * Math.max(0, 1 - (far / spot.distance) ** 4) ** 2 / far ** spot.decay;
    lamps.push(softbox({ at: spot.position, to: spot.target.position, color: spot.color, light, radius: 0.09, cone: [Math.cos(spot.angle), Math.cos(spot.angle * (1 - spot.penumbra))] }));
  }
  return lamps.flat();
}

// En direct, un ciel d'appoint complète le panorama. Ici le panorama fait tout.
const AMBIENT = 0.9, POLISH = 0.2;

/** Toute la lumière du décor en cours. `degrees` fait tourner lampes et panorama autour du mannequin. */
export function lighting(stage, degrees = 0) {
  const turn = (degrees * Math.PI) / 180, { stone } = stage.gallery;
  return { lamps: lampsOf(stage.lamps, turn), turn, sky: stage.ambient * AMBIENT, stone: new Color().setRGB(stone.x, stone.y, stone.z, SRGBColorSpace), back: stage.wall, polish: POLISH };
}
