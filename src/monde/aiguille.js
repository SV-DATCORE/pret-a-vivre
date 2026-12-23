// L'aiguille monumentale plantée dans la soie, et le fil qui la traverse.
import { AdditiveBlending, CanvasTexture, CatmullRomCurve3, Color, Curve, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, Shape, ShapeGeometry, SplineCurve, Sprite, SpriteMaterial, TubeGeometry, Vector2, Vector3 } from 'three';

export const EYE = { y: 3.05, half: 1.45, wide: 0.52 };
const THICK = 0.17;

// Le chas : un anneau ovale de section ronde, plus fort en bas où il rejoint la tige.
class Oval extends Curve {
  getPoint(t, out = new Vector3()) { const a = t * 2 * Math.PI; return out.set(Math.sin(a) * (EYE.wide + THICK), EYE.y - Math.cos(a) * (EYE.half + THICK), 0); }
}
function shaft() {
  const top = EYE.y - EYE.half - THICK, profile = [[0, 0.32], [0.1, 0.24], [0.2, 0.06], [0.265, -0.2], [0.27, -0.55], [0.235, -1.3], [0.2, -2.4], [0.17, -4]];
  return new LatheGeometry(new SplineCurve(profile.map(([r, y]) => new Vector2(r, top + y)).reverse()).getPoints(60), 48);
}

function halo() {
  const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), g = c.getContext('2d'), r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(0.25, 'rgba(255,240,240,.35)'); r.addColorStop(1, 'rgba(255,220,220,0)');
  g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  return new CanvasTexture(c);
}

/** @param {{ light: string, shine: object }} options couleur de la pièce suivante, reflets propres à l'acier */
export function createNeedle({ light, shine }) {
  const root = new Group(), door = new Shape().absellipse(0, EYE.y, EYE.wide + THICK, EYE.half + THICK, 0, 2 * Math.PI);
  const steel = new MeshPhysicalMaterial({ color: '#ffffff', metalness: 1, roughness: 0.16, envMap: shine, envMapIntensity: 1.15 });
  const metal = [new TubeGeometry(new Oval(), 160, THICK, 28, true), shaft()].map((geo) => { const m = new Mesh(geo, steel); m.castShadow = true; return m; });
  // Derrière le chas, la lumière de la pièce suivante.
  const light_ = new Mesh(new ShapeGeometry(door, 64), new MeshBasicMaterial({ color: new Color(light), fog: false, toneMapped: false }));
  const glow = new Sprite(new SpriteMaterial({ map: halo(), blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.5, fog: false }));
  glow.scale.set(6.5, 9, 1); glow.position.set(0, EYE.y, -0.3);
  root.add(...metal, light_, glow);
  return { root, glow };
}

/** Fil tendu le long d'une courbe ; `reach` (0 à 1) dit jusqu'où il est déroulé. */
export function createThread(points, { radius = 0.016, color = '#ffe9e4', segments = 420, glow = 0.35 } = {}) {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'centripetal', 0.5), geo = new TubeGeometry(curve, segments, radius, 8);
  const material = new MeshPhysicalMaterial({ color, roughness: 0.7, specularIntensity: 0.4, emissive: color, emissiveIntensity: glow });
  // Deux brins retors : une hélice ombrée le long du fil.
  const twist = (curve.getLength() / radius / 7).toFixed(1);
  material.defines = { ...material.defines, USE_UV: '' };
  material.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\nfloat strand = abs(sin(3.14159 * (vUv.x * ${twist} + vUv.y * 2.))); diffuseColor.rgb *= .34 + .66 * smoothstep(.0, .55, strand);`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= .4 + .6 * smoothstep(.0, .55, strand);'); };
  material.customProgramCacheKey = () => `fil-${twist}`;
  const mesh = new Mesh(geo, material); mesh.castShadow = true;
  return { mesh, curve, material, set reach(v) { geo.setDrawRange(0, Math.max(0, Math.floor(segments * v)) * 48); } };
}
