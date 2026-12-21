// Caméra : cadrages nommés, orbite au doigt, et vue « fenêtre » décentrée selon la position de la tête.
import { PerspectiveCamera, Vector3 } from 'three';
import { frameCorners } from 'three/examples/jsm/utils/CameraUtils.js';
import { clamp } from '../core/sdf.js';
import { damp } from '../core/tween.js';
import { HOOP } from './hoop.js';
import { RACK } from './rack.js';

const STILL = { az: 0, el: 0, zoom: 1 }, FULL = { left: 0, right: 0, top: 0, bottom: 0 }, CENTER = { x: 0, y: 0, z: 1 };
const TAN = Math.tan((30 * Math.PI) / 360), UP = new Vector3(0, 1, 0);
// Chaque cadrage : point visé, hauteur et largeur à faire tenir dans la zone libre, azimut et élévation.
export const SHOTS = {
  accueil: { at: [HOOP.x, HOOP.y, HOOP.z], h: 2.95, w: 2.64, az: HOOP.turn + 0.1, el: 0.02 },
  logo: { at: [HOOP.x, HOOP.y, HOOP.z], h: 2.3, w: 2.15, az: HOOP.turn - 0.1, el: 0.03 },
  tenue: { at: [0, 1.0, 0], h: 2.28, w: 1.5, ph: 2.08, pw: 1.08, az: Math.PI / 8, el: 0.06 },
  coupe: { at: [0, 1.26, 0], h: 1.42, w: 1.07, pw: 0.88, az: 0, el: 0 },
  portrait: { at: [0, 1.7, 0], h: 0.56, w: 0.45, az: 0.28, el: 0.03 },
  dos: { at: [0, 1.26, 0], h: 1.42, w: 1.07, pw: 0.88, az: Math.PI, el: 0 },
  coeur: { at: [0.02, 1.27, 0], h: 1.05, w: 0.8, az: 0.2, el: 0.05 },
  torse: { at: [0, 1.22, 0], h: 1.25, w: 0.95, az: 0.12, el: 0.04 },
  manche: { at: [0.12, 1.3, 0], h: 1.0, w: 0.8, az: 1.15, el: 0.05 },
  manche2: { at: [-0.12, 1.3, 0], h: 1.0, w: 0.8, az: -1.15, el: 0.05 },
  col: { at: [0.03, 1.44, 0.04], h: 0.62, w: 0.5, az: 0.42, el: 0.12 },
  col2: { at: [-0.03, 1.44, 0.04], h: 0.62, w: 0.5, az: -0.42, el: 0.12 },
  exemples: { at: [RACK.x, 1.02, RACK.z], h: 2.25, w: 4.5, az: -0.16, el: 0.05 },
  'defile-face': { at: [0, 1.0, 0], h: 2.35, w: 1.5, ph: 2.1, pw: 1.08, az: 0.16, el: 0.0, follow: 1 },
  'defile-large': { at: [0, 0.85, 0.2], h: 3.3, w: 2.9, ph: 2.65, pw: 1.75, az: 0.62, el: 0.2, follow: 0.35 },
  'defile-profil': { at: [0, 1.05, 0], h: 2.2, w: 1.5, ph: 2.02, pw: 1.05, az: 1.28, el: 0.02, follow: 1 },
};

export function createRig() {
  const camera = new PerspectiveCamera(30, 1, 0.05, 60);
  let now = { at: new Vector3(...SHOTS.accueil.at), h: 2.5, w: 2.25, az: 0.1, el: 0.02 }, name = 'accueil', override = null;
  let orbit = STILL, film = null, rate = 2.6, size = { w: 1, h: 1 }, inset = { left: 0, right: 0, top: 0, bottom: 0 }, shown = { ...inset }, eye = { x: 0, y: 0, z: 1 }, live = { x: 0, y: 0, z: 1 };
  const right = new Vector3(), up = new Vector3(), back = new Vector3(), bl = new Vector3(), br = new Vector3(), tl = new Vector3(), at = new Vector3();

  // Pose la caméra devant un écran virtuel passant par le sujet, puis déforme la vue selon l'œil.
  const place = (cam, shot, frame, edges, look, orbit) => {
    const freeW = Math.max(80, frame.w - edges.left - edges.right), freeH = Math.max(80, frame.h - edges.top - edges.bottom);
    const d = (Math.max((shot.h * frame.h) / freeH, (shot.w * frame.h) / freeW) / (2 * TAN)) / orbit.zoom;
    const az = shot.az + orbit.az, el = clamp(shot.el + orbit.el, -0.12, 1.2);
    back.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    right.crossVectors(UP, back).normalize(); up.crossVectors(back, right);
    const H = 2 * d * TAN, W = (H * frame.w) / frame.h, cx = (edges.left + freeW / 2) / frame.w, cy = (edges.bottom + freeH / 2) / frame.h;
    bl.copy(shot.at).addScaledVector(right, -W * cx).addScaledVector(up, -H * cy);
    br.copy(bl).addScaledVector(right, W); tl.copy(bl).addScaledVector(up, H);
    cam.position.copy(shot.at).addScaledVector(back, d * look.z).addScaledVector(right, look.x * d).addScaledVector(up, look.y * d);
    if (cam.position.y < 0.12) cam.position.y = 0.12;
    cam.aspect = frame.w / frame.h;
    frameCorners(cam, bl, br, tl, false);
    cam.updateMatrixWorld();
    return d;
  };
  return {
    camera, get shot() { return name; }, get orbit() { return orbit; },
    resize(w, h) { size = { w, h }; },
    setInsets(next) { inset = { ...inset, ...next }; },
    to(next, { speed = 2.6, keep = false } = {}) { if (!SHOTS[next]) return; name = next; rate = speed; override = null; if (!keep) orbit = STILL; },
    cut(next) { this.to(next); const s = SHOTS[next]; now = { ...s, at: new Vector3(...s.at) }; },
    // Cadrage libre, par exemple le suivi de l'aiguille en gros plan.
    track(shot) { override = shot; },
    turn(dx, dy) { orbit = { ...orbit, az: orbit.az - dx * 0.0062, el: clamp(orbit.el + dy * 0.004, -0.3, 1) }; },
    zoom(factor) { orbit = { ...orbit, zoom: clamp(orbit.zoom * factor, 0.65, 2.6) }; },
    setEye(next) { eye = next; },
    update(dt, subject) {
      if (film) { const s = film.shot(subject); place(camera, { ...s, at: at.set(...s.at) }, film, FULL, CENTER, STILL); return; }
      const s = { ...SHOTS[name], ...(override ?? {}) }, f = s.follow ?? 0, portrait = size.h > size.w;
      const goalH = portrait && s.ph ? s.ph : s.h, goalW = portrait && s.pw ? s.pw : s.w;
      at.set(s.at[0] + subject.x * f, s.at[1], s.at[2] + subject.z * f);
      const k = override?.speed ?? rate, spin = Math.atan2(Math.sin(s.az - now.az), Math.cos(s.az - now.az));
      now = { at: now.at.lerp(at, 1 - Math.exp(-k * dt)), h: damp(now.h, goalH, k, dt), w: damp(now.w, goalW, k, dt), az: now.az + spin * (1 - Math.exp(-k * dt)), el: damp(now.el, s.el, k, dt) };
      shown = Object.fromEntries(Object.entries(inset).map(([key, v]) => [key, damp(shown[key], v, 5, dt)]));
      live = { x: damp(live.x, eye.x, 14, dt), y: damp(live.y, eye.y, 14, dt), z: damp(live.z, eye.z, 8, dt) };
      place(camera, now, size, shown, live, orbit);
    },
    // Caméra de tournage pour un fichier exporté : `{ w, h, shot(sujet) }`, ou `null` pour rendre la main.
    film(next) { film = next; },
    now: () => now,
  };
}
