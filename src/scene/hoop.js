// Poste de broderie : le tambour géant, l'aiguille qui dessine le logo et la raclette de sérigraphie.
import { CircleGeometry, Color, DataTexture, DoubleSide, Group, Mesh, MeshPhysicalMaterial, PlaneGeometry, Quaternion, RepeatWrapping, RingGeometry, Vector2, Vector3 } from 'three';
import { STITCH_FIELDS } from '../logo/stitches.js';
import { createThreads } from '../logo/threads.js';
import { damp, easing } from '../core/tween.js';
import { createRope } from './rope.js';

export const HOOP = { x: -4.7, y: 1.5, z: 0.3, turn: 0.16, scale: 0.8, logo: 1.02 };
const RATE0 = 7, DURATION = 8.4;

// Cadence de la machine : quelques points bien visibles, puis une accélération continue jusqu'au dernier.
export function stitchCurve(count, duration = DURATION, rate = RATE0) {
  if (count <= rate * duration) return (t) => Math.min(count, (count * t) / duration);
  const made = (k) => (rate * (Math.exp(k * duration) - 1)) / k;
  let lo = 1e-4, hi = 4;
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (made(m) > count) hi = m; else lo = m; }
  const k = (lo + hi) / 2;
  return (t) => Math.min(count, (rate * (Math.exp(k * Math.min(t, duration)) - 1)) / k);
}

function rippledCloth(inner, outer) {
  const g = new RingGeometry(inner, outer, 220, 10), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), r = Math.hypot(x, y), a = Math.atan2(y, x), k = (r - inner) / (outer - inner);
    const wave = Math.sin(a * 17) * 0.5 + Math.sin(a * 29 + 1.3) * 0.3 + Math.sin(a * 11 + 4) * 0.4, stretch = 1 + k * 0.07 * Math.sin(a * 5 + 0.7);
    p.setXYZ(i, x * stretch, y * stretch - k * k * 0.05, wave * 0.05 * k - 0.1 * k * k);
  }
  g.computeVertexNormals();
  return g;
}

export function createHoop(props) {
  const root = new Group();
  root.position.set(HOOP.x, HOOP.y, HOOP.z);
  root.rotation.y = HOOP.turn;
  const frame = props.group('tambour_int', 'tambour_ext', 'tambour_vis');
  frame.rotation.x = Math.PI / 2;
  frame.scale.setScalar(HOOP.scale);

  // La trame du tissu tendu arrive après l'ouverture (`setWeave`) : jusque-là, il est lisse.
  const plain = Object.assign(new DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1), { needsUpdate: true });
  const linen = new MeshPhysicalMaterial({ color: '#f6f3ec', roughness: 0.92, sheen: 0.3, sheenRoughness: 0.7, normalMap: plain, normalScale: new Vector2(0.55, 0.55), side: DoubleSide });
  const cloth = new Mesh(new CircleGeometry(0.972 * HOOP.scale, 96), linen), skirt = new Mesh(rippledCloth(0.99 * HOOP.scale, 1.3 * HOOP.scale), linen);
  skirt.position.z = -0.03;
  cloth.receiveShadow = skirt.receiveShadow = skirt.castShadow = cloth.castShadow = true;

  const art = new Group();
  art.scale.setScalar(HOOP.logo);
  art.position.z = 0.002;
  const needle = props.make('aiguille');
  needle.scale.setScalar(0.62);
  const leaning = new Vector3(0.42, 0.5, 0.78).normalize();
  needle.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), leaning));
  const rope = createRope({ radius: 0.0042, segments: 48 }), tail = createRope({ radius: 0.0036, segments: 14 });
  const stand = props.spool('#04603f', 0.545);
  stand.position.set(0, -HOOP.y, 0);
  const squeegee = new Group(); // arrive avec le décor (`furnish`)
  squeegee.scale.setScalar(0.68);
  squeegee.rotation.x = 0.95;
  squeegee.visible = false;

  // Impression : la raclette découvre le motif, encore brillant d'encre.
  const reveal = { value: 1.2 };
  const ink = new MeshPhysicalMaterial({ transparent: true, roughness: 0.34, clearcoat: 0.25, polygonOffset: true, polygonOffsetFactor: -2 });
  ink.onBeforeCompile = (shader) => {
    shader.uniforms.uReveal = reveal;
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uReveal;').replace('#include <map_fragment>', '#include <map_fragment>\nif (1.0 - vMapUv.y > uReveal) discard;');
  };
  const print = new Mesh(new PlaneGeometry(1, 1), ink);
  print.receiveShadow = true; print.visible = false;
  art.add(print);
  root.add(frame, cloth, skirt, art, needle, rope.mesh, tail.mesh, stand, squeegee);

  let logo = null, threads = null, job = null, time = 0;
  const tip = new Vector3(0.3, 0.25, 0.18), goal = new Vector3(), eye = new Vector3(), knot = new Vector3(), far = new Vector3(1.5, 1.9, 0.5);
  const stitchEnd = (i, end, out) => {
    const { stitches, size } = logo.program, o = i * STITCH_FIELDS + (end ? 2 : 0);
    return out.set((stitches[o] / size - 0.5) * HOOP.logo, (0.5 - stitches[o + 1] / size) * HOOP.logo, 0.004);
  };
  const clear = () => {
    if (threads) { art.remove(threads); threads.geometry.dispose(); threads.material.dispose(); threads.dispose(); threads = null; }
    print.visible = false;
  };

  const embroider = (dt, boost) => {
    const { curve, count } = job, before = job.done;
    job = { ...job, t: job.t + dt * (boost ? 3 : 1) };
    const n = curve(job.t), rate = (n - before) / Math.max(dt, 1e-4);
    job = { ...job, done: n, rate };
    threads.count = Math.max(1, Math.floor(n));
    const i = Math.min(count - 1, Math.floor(n)), part = rate < 16 ? n - Math.floor(n) : 0.5;
    stitchEnd(i, false, knot); stitchEnd(i, true, goal);
    goal.lerpVectors(knot, goal, rate < 16 ? easing.inOut(Math.min(1, part * 1.3)) : 1);
    const lift = rate < 16 ? Math.sin(part * Math.PI) * 0.13 : 0.035 * (1 + Math.sin(time * 78));
    goal.addScaledVector(leaning, lift - 0.015);
    const follow = rate < 16 ? 26 : 34;
    tip.set(damp(tip.x, goal.x, follow, dt), damp(tip.y, goal.y, follow, dt), damp(tip.z, goal.z, 40, dt));
    stand.thread.rotation.y -= Math.min(rate, 120) * dt * 0.06;
    const hex = logo.program.blocks.find((b) => i < b.start + b.count)?.hex;
    if (hex) [rope, tail].forEach((r) => r.mesh.material.color.lerp(new Color(hex), 1 - Math.exp(-dt * 10)));
    if (n >= count) { const { resolve } = job; job = null; resolve(true); }
    return Math.floor(n) - Math.floor(before);
  };
  const squeeze = (dt, boost) => {
    job = { ...job, t: job.t + dt * (boost ? 2.4 : 1) };
    const u = Math.min(1, job.t / 3), down = easing.inOut(Math.min(1, Math.max(0, (u - 0.15) / 0.7))), away = Math.max(0, (u - 0.87) / 0.13), come = 1 - Math.min(1, u / 0.13);
    reveal.value = down * 1.1 - 0.03;
    squeegee.position.set(0, (0.53 - down * 1.1) * HOOP.logo, 0.01 + (come + away) ** 2 * 0.9);
    if (u >= 1) { squeegee.visible = false; const { resolve } = job; job = null; resolve(true); }
    return 0;
  };

  return {
    root, tip, art, cloth,
    get threads() { return threads; }, get working() { return Boolean(job); }, get progress() { return job?.count ? job.done / job.count : 1; }, get stitched() { return Math.floor(job?.done ?? logo?.program.count ?? 0); },
    setFabric(hex) { linen.color.set(hex); },
    /** Donne sa raclette au poste, une fois le décor arrivé. @returns {Group} ce qu'il reste à préparer pour la carte graphique */
    furnish() { if (!squeegee.children.length) squeegee.add(props.group('raclette_bois', 'raclette_lame')); return squeegee; },
    /** Donne sa trame au tissu tendu. @param {object} weave armure chargée, voir `weaveTexture` */
    setWeave(weave) { weave.wrapS = weave.wrapT = RepeatWrapping; weave.repeat.set(26, 26); linen.normalMap = weave; plain.dispose(); },
    setLogo(next, finish) {
      job?.resolve(false); job = null;
      clear(); logo = next;
      squeegee.visible = false;
      if (finish === 'broderie') { threads = createThreads(next.program); threads.count = next.program.count; art.add(threads); }
      else { ink.map = next.texture; ink.needsUpdate = true; print.visible = true; reveal.value = 1.2; }
      return threads;
    },
    // Rejoue la création. La promesse vaut `false` si un autre logo a pris la place entre-temps.
    play(finish) {
      job?.resolve(false);
      return new Promise((resolve) => {
        if (finish === 'broderie') { threads.count = 1; job = { run: embroider, t: 0, done: 0, rate: 0, count: logo.program.count, curve: stitchCurve(logo.program.count), resolve }; }
        else { squeegee.visible = true; reveal.value = 0; job = { run: squeeze, t: 0, resolve }; }
      });
    },
    skip() { if (job) { if (threads) threads.count = logo.program.count; reveal.value = 1.2; squeegee.visible = false; const { resolve } = job; job = null; resolve(true); } },
    // Renvoie le nombre de points piqués pendant cette image (pour le son).
    update(dt, boost = false) {
      time += dt;
      const made = job ? job.run(dt, boost) : 0;
      if (!job || !threads) {
        goal.set(0.62 + Math.sin(time * 0.7) * 0.012, 0.16 + Math.cos(time * 0.9) * 0.016, 0.24);
        tip.set(damp(tip.x, goal.x, 3.2, dt), damp(tip.y, goal.y, 3.2, dt), damp(tip.z, goal.z, 3.2, dt));
        knot.copy(tip).addScaledVector(leaning, 0.3);
      }
      needle.position.copy(tip);
      eye.copy(tip).addScaledVector(leaning, 0.62 * 0.915);
      rope.hang(eye, far, 0.3 + 0.02 * Math.sin(time * 2));
      tail.mesh.visible = Boolean(job && threads);
      if (tail.mesh.visible) tail.hang(knot, eye, 0.05);
      return made;
    },
  };
}
