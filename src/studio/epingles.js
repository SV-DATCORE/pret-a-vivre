// L'établi : des épingles piquées dans la tenue. On en tire une pour raccourcir un ourlet, cintrer la taille, ouvrir l'encolure ou évaser une jupe.
import { CapsuleGeometry, Group, InstancedMesh, Matrix4, MeshPhysicalMaterial, Quaternion, Vector3 } from 'three';
import { clamp } from '../core/sdf.js';
import { BONE_INDEX } from '../body/skeleton.js';
import { ownRetouch, retouchable, WAIST } from '../garment/models.js';
import { loopsOf } from '../garment/couches.js';
import { rimsOf } from '../garment/couture.js';
import { FULLNESS } from '../garment/tailoring.js';
import { createPin } from './pins.js';

const REACH = { mouse: 18, touch: 34 }; // rayon où l'on attrape une épingle, en pixels
const HEAD = { share: 0.0038, least: 0.006, most: 0.015 }; // tête d'épingle : part de la distance au regard, pour rester aussi visible de loin
const FACING = -0.15, SIDE = 0.45; // une épingle tournée vers l'arrière ne s'attrape pas ; place de celle de l'ourlet, en radians depuis le devant
const WAIST_UP = 0.10; // hauteur des épingles de la taille au-dessus de la ceinture
const STITCH = { every: 0.016, long: 0.007, wide: 0.0011, most: 420 }; // points de craie le long du bord qu'on tire, en mètres
const WIDTH = { taille: 0.05, ample: 0.16 }; // chemin de l'épingle qui vaut une part entière
const BEND = 60; // pixels par mètre au-dessous desquels un axe est vu de bout : on tire alors comme de face
const REST = 1.3; // le tissu se recoupe au plus une fois par « temps de recoupe » et des poussières : l'écran reste fluide

const best = (list, score) => list.reduce((top, i) => { const v = score(i); return v > top[1] ? [i, v] : top; }, [-1, -Infinity])[0];
/**
 * Où piquer les épingles d'une pièce, lu sur la pièce au repos.
 * @param {{ position: Float32Array, simTris: Uint32Array }} part @param {Record<string, [number, number]>} limits retouches permises
 * @returns {{ field: string, at: number, side: number, loop: number[] }[]} `at` : point du tissu ; `side` : -1 ou 1 pour celles qui vont par deux
 */
export function handlesOf({ position, simTris }, limits, loops = loopsOf(simTris)) {
  const X = (i) => position[3 * i], Y = (i) => position[3 * i + 1], Z = (i) => position[3 * i + 2], { hems, neck, arms } = rimsOf({ position, simTris }, loops);
  if (!hems.length) return [];
  // Deux jambes ont chacune leur bord ; une veste n'en a qu'un, ourlet et devants compris : seul le bas compte.
  const [hem] = hems, floor = Math.min(...hem.map(Y)), low = hem.filter((i) => Y(i) < floor + 0.12), out = [];
  const add = (field, at, side = 1, loop = []) => { if (at >= 0) out.push({ field, at, side, loop }); };
  if (limits.long) add('long', hems.length > 1 ? best(low, Z) : best(low, (i) => -Math.abs(Math.atan2(X(i), Z(i)) - SIDE)), 1, hem);
  if (limits.ample) for (const side of [1, -1]) add('ample', best(low, (i) => side * X(i)), side, hem);
  if (limits.manche) for (const { loop, side } of arms) add('manche', best(loop, (i) => side * X(i) + Y(i) * 0.5), side, loop);
  if (limits.col && neck) { add('col', best(neck, (i) => Z(i) - Math.abs(X(i)) * 3), 1, neck); }
  if (limits.taille) for (const side of [1, -1]) {
    const waist = Array.from({ length: position.length / 3 }, (_, i) => i).filter((i) => Math.abs(Y(i) - WAIST - WAIST_UP) < 0.02 && Math.abs(X(i)) < 0.24);
    add('taille', best(waist, (i) => side * X(i) - Math.abs(Z(i)) * 0.5), side);
  }
  return out;
}

/** Valeur d'une retouche au départ du geste : la taille part de la coupe choisie. */
export const valueOf = (design, field) => ownRetouch(design)[field] ?? (field === 'taille' ? FULLNESS[design.coupe] ?? 0 : 0);

/**
 * @param {{ scene: object, rig: object, wardrobe: object, mannequin: object, store: object, size: () => { w: number, h: number }, refresh: () => void, pieces: () => { piece: string, garment: object, design: object, look: object }[] }} options
 *   `refresh` : repose la tenue entière ; `pieces` : pièces portées qu'on peut retoucher ; `design` est la pièce seule, `look` la tenue
 */
export function createTailor({ scene, rig, mannequin, store, size, pieces, refresh }) {
  const head = new MeshPhysicalMaterial({ color: '#fff6df', roughness: 0.18, clearcoat: 1, emissive: '#f7bd16', emissiveIntensity: 0.25 }), hot = Object.assign(head.clone(), { emissiveIntensity: 1 }), steel = new MeshPhysicalMaterial({ color: '#d8dde4', metalness: 1, roughness: 0.25 });
  const chalk = new InstancedMesh(new CapsuleGeometry(STITCH.wide, STITCH.long, 2, 6), new MeshPhysicalMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.55, roughness: 0.9 }), STITCH.most);
  const root = new Group(), pins = [], listeners = new Set(), known = new WeakMap();
  chalk.frustumCulled = false; chalk.count = 0; root.add(chalk); root.visible = false; scene.add(root);
  let handles = [], key = '', hovered = null, grab = null, resume = 0;
  const up = new Vector3(0, 1, 0), spot = new Vector3(), normal = new Vector3(), view = new Vector3(), a = new Vector3(), b = new Vector3(), turn = new Quaternion(), place = new Matrix4(), one = new Vector3(1, 1, 1);
  const pinFor = (n) => { while (pins.length <= n) { const pin = createPin(head, steel); pins.push(pin); root.add(pin); } return pins[n]; };
  const point = (cloth, i, out) => out.fromArray(cloth.pos, 3 * i), facing = (cloth, i, out) => out.fromArray(cloth.normal, 3 * i).normalize();
  const onScreen = (p) => { const { w, h } = size(); view.copy(p).project(rig.camera); return [((view.x + 1) / 2) * w, ((1 - view.y) / 2) * h]; };
  const none = new Vector3(), ahead = new Vector3();
  // L'épingle suit la main à chaque image ; le tissu, plus long à recouper, la rattrape.
  const leadOf = (handle) => (grab && same(handle, grab) && grab.cut !== null ? axisOf(handle, ahead).multiplyScalar((grab.want - grab.cut) * (WIDTH[handle.field] ?? 1)) : none);
  const same = (p, q) => Boolean(p && q) && p.piece === q.piece && p.field === q.field && p.side === q.side;

  // Les épingles se repiquent quand la pièce ou sa coupe change.
  function repin(worn) {
    const now = worn.map(({ piece, garment }) => `${piece} ${garment.type} ${garment.fit}`).join('|');
    if (now === key) return;
    key = now;
    handles = worn.flatMap(({ piece, garment, look }) => {
      const { tailored } = garment;
      if (!known.has(garment)) known.set(garment, loopsOf(tailored.simTris));
      return handlesOf(tailored, retouchable(look, piece), known.get(garment)).map((handle) => ({ ...handle, piece, garment }));
    });
  }
  // Direction dans laquelle une épingle glisse, dans la scène, pour une valeur qui grandit.
  function axisOf({ field, side }, out) {
    if (field === 'long' || field === 'col') return out.set(0, -1, 0);
    if (field === 'manche') { const [fore, hand] = [side > 0 ? 'foreL' : 'foreR', side > 0 ? 'handL' : 'handR'].map((name) => mannequin.bones[BONE_INDEX[name]]); hand.getWorldPosition(out); return out.sub(fore.getWorldPosition(a)).normalize(); }
    return out.setFromMatrixColumn(mannequin.root.matrixWorld, 0).setY(0).normalize().multiplyScalar(side);
  }
  function drawChalk({ garment: { cloth }, loop }, lead) {
    let n = 0;
    for (let i = 0; i < loop.length && n < STITCH.most; i++) {
      point(cloth, loop[i], a).add(lead); point(cloth, loop[(i + 1) % loop.length], b).add(lead);
      const long = a.distanceTo(b), count = Math.max(1, Math.round(long / STITCH.every));
      if (long > 0.08) continue; // le bord d'une veste ouverte ne se referme pas dans le vide
      facing(cloth, loop[i], normal); turn.setFromUnitVectors(up, spot.copy(b).sub(a).normalize());
      for (let k = 0; k < count && n < STITCH.most; k++) chalk.setMatrixAt(n++, place.compose(spot.copy(a).lerp(b, (k + 0.5) / count).addScaledVector(normal, 0.004), turn, one));
    }
    chalk.count = n; chalk.instanceMatrix.needsUpdate = true;
  }
  const tell = (value) => listeners.forEach((fn) => fn(value));
  function recut(now) {
    const { piece, field, want } = grab;
    if (want === grab.cut || now < resume) return;
    grab = { ...grab, cut: want };
    store.dispatch('retouch', piece, { [field]: want });
    const spent = performance.now() - now;
    resume = performance.now() + spent * REST;
  }
  // Les pièces mises au brouillon sont retenues : une autre peut avoir pris leur place avant la fin du geste.
  let drafted = [];
  const draft = (on) => { drafted.forEach((garment) => { garment.drafting = false; }); drafted = on ? pieces().map(({ garment }) => garment) : []; drafted.forEach((garment) => { garment.drafting = true; }); };

  return {
    root,
    /** Têtes d'épingles à l'écran, en pixels, avec ce qu'elles commandent. */
    heads: () => handles.map(({ piece, field, side, garment, at }) => ({ piece, field, side, at: onScreen(point(garment.cloth, at, spot)) })),
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    get pulling() { return Boolean(grab); },
    /** @param {boolean} on l'établi est ouvert @param {boolean} [hidden] les épingles ne se montrent pas ; le curseur du panneau, lui, travaille toujours */
    update(on, hidden = false) {
      if (!on) { if (grab) this.drop(); if (root.visible) { root.visible = false; hovered = null; tell(null); } return; }
      if (grab) recut(performance.now());
      repin(pieces());
      root.visible = !hidden && handles.length > 0;
      if (hidden) { hovered = null; tell(null); return; }
      const chosen = grab ?? hovered;
      handles.forEach((handle, n) => {
        const pin = pinFor(n), { cloth } = handle.garment;
        point(cloth, handle.at, spot).add(leadOf(handle)); facing(cloth, handle.at, normal);
        pin.visible = true; pin.position.copy(spot); pin.quaternion.setFromUnitVectors(up, normal);
        const bead = clamp(spot.distanceTo(rig.camera.position) * HEAD.share, HEAD.least, HEAD.most), [ball] = pin.children;
        ball.scale.setScalar(same(handle, chosen) ? bead * 1.35 : bead); ball.material = same(handle, chosen) ? hot : head;
      });
      pins.forEach((pin, n) => { if (n >= handles.length) pin.visible = false; });
      const active = handles.find((handle) => same(handle, chosen));
      if (active?.loop.length) drawChalk(active, active.field === 'long' ? leadOf(active) : none); else chalk.count = 0;
      tell(active ? { piece: active.piece, field: active.field, at: onScreen(point(active.garment.cloth, active.at, spot).add(leadOf(active))), value: grab ? grab.want : valueOf(pieces().find((p) => p.piece === active.piece).design, active.field), held: Boolean(grab) } : null);
    },
    /** L'épingle sous le doigt, `null` s'il n'y en a pas. */
    under(x, y, kind = 'mouse') {
      let found = null, near = REACH[kind] ?? REACH.mouse;
      if (!root.visible) return null; // cachées, elles ne retiennent pas la main
      for (const handle of handles) {
        const { cloth } = handle.garment;
        point(cloth, handle.at, spot); facing(cloth, handle.at, normal);
        if (normal.dot(a.copy(rig.camera.position).sub(spot).normalize()) < FACING) continue;
        const [sx, sy] = onScreen(spot), far = Math.hypot(sx - x, sy - y);
        if (far < near) { near = far; found = handle; }
      }
      return found;
    },
    hover(x, y, kind) { hovered = x === null ? null : this.under(x, y, kind); return hovered; },
    /** Attrape une épingle. @returns {object|null} */
    take(x, y, kind) {
      const handle = this.under(x, y, kind);
      if (!handle) return null;
      const { design } = pieces().find((p) => p.piece === handle.piece), from = point(handle.garment.cloth, handle.at, new Vector3()), axis = axisOf(handle, new Vector3()), gain = 1 / (WIDTH[handle.field] ?? 1);
      const [x0, y0] = onScreen(from), [x1, y1] = onScreen(b.copy(from).addScaledVector(axis, 0.05)), way = [(x1 - x0) / 0.05, (y1 - y0) / 0.05], long = Math.hypot(...way);
      // Vu de bout, l'axe ne dirait rien : on tire vers le bas pour une longueur, vers l'extérieur pour une largeur.
      const straight = long < BEND, [ux, uy] = straight ? (gain > 1 ? [handle.side, 0] : [0, 1]) : way.map((v) => v / long), scale = straight ? BEND * 5 : long, value = valueOf(design, handle.field);
      grab = { piece: handle.piece, field: handle.field, side: handle.side, start: [x, y], ux, uy, gain: gain / scale, value, want: value, cut: value, limits: retouchable(store.get().design, handle.piece)[handle.field] };
      draft(true);
      return grab;
    },
    pull(x, y) {
      if (!grab) return;
      const { start, ux, uy, gain, value, limits } = grab, asked = value + ((x - start[0]) * ux + (y - start[1]) * uy) * gain;
      // Au demi-centimètre, ou au vingtième d'une largeur ; et zéro attire un peu, pour revenir à la coupe d'origine.
      const fine = grab.field in WIDTH ? 0.05 : 0.005, want = Math.abs(asked) < fine * 1.2 ? 0 : Math.round(asked / fine) * fine;
      grab = { ...grab, want: clamp(want, ...limits) };
    },
    /** La même retouche, demandée au curseur du panneau. */
    slide(piece, field, want) {
      if (grab?.piece !== piece || grab.field !== field) {
        const worn = pieces().find((p) => p.piece === piece), value = valueOf(worn?.design ?? store.get().design, field);
        grab = { piece, field, side: 1, value, want: value, cut: null, limits: retouchable(store.get().design, piece)[field] }; draft(true);
      }
      grab = { ...grab, want: clamp(want, ...grab.limits) };
    },
    /** Repique l'épingle. Les coutures prennent leur nouvelle place. @returns {boolean} si quelque chose a changé */
    drop() {
      if (!grab) return false;
      const { piece, field, value, want, cut } = grab;
      grab = null; resume = 0; draft(false);
      // Une dernière coupe, avec toutes ses coutures ; si le tissu y est déjà, il ne reste qu'à le poser.
      if (want === cut) refresh(); else store.dispatch('retouch', piece, { [field]: want });
      return want !== value;
    },
  };
}
