// La scène de la table lumineuse : le dessin se pose, le fil trace, les ciseaux coupent, les pièces s'envolent et se cousent sur le mannequin.
import { Group } from 'three';
import { easing } from '../core/tween.js';
import { bordee, coupee, partsOf, posee } from './contours.js';
import { moment, MOTS, SONS, TEMPS } from './deroule.js';
import { createEnvol } from './envol.js';
import { createLacet, createTrace, filDe } from './fils.js';
import { createMeuble, loadTable, PLACE } from './meuble.js';
import { createPapier } from './papier.js';
import { createDark } from '../scene/noir.js';

const KEY = 'table-lumineuse', PATIENCE = 2500, AIR = { w: 0.42, h: 0.3 }, TILT = 14, HUSH = 0.5, VEIL = 0.4; // clé dans l'horloge ; attente des matières au plus, en millisecondes ; table laissée autour du papier, en mètres ; pente de la table ; part de la salle qui s'éteint ; voile sur les bords de l'image
/** Cadrages. Sur un téléphone tenu droit, `ph` et `pw`. */
const SHOTS = {
  large: { at: [0, 0.92, 1.25], h: 3.0, w: 3.1, ph: 3.2, pw: 2.2, az: 0.42, el: 0.36, speed: 2.4 },
  table: { at: [PLACE.x, 0.84, PLACE.z], az: 0.06, el: 0.98, speed: 2.2 },
  envol: { at: [0, 1.02, 0.95], h: 2.9, w: 2.8, ph: 3.0, pw: 2.0, az: 0.5, el: 0.34, speed: 2.1 },
  couture: { h: 1.45, w: 1.2, ph: 1.6, pw: 1.0, az: 0.62, el: 0.1, speed: 2 },
};

/** Un papier et un fil de rien du tout, dans les mêmes matières que ceux de la scène. */
function sample(props) {
  const outline = [[-0.1, -0.1], [-0.1, 0.1], [0.1, 0.1], [0.1, -0.1]], sheet = { w: 0.3, h: 0.3 }, view = Object.assign(document.createElement('canvas'), { width: 8, height: 8 }), root = new Group();
  root.add(createPapier({ view, k: 1, from: [0, 0, 8, 8], sheet, outline, seams: [] }).root, createTrace({ props, color: filDe('#ffffff'), outline, seams: [] }).root);
  return root;
}
/** Sur la table, on cadre le papier ; à la couture, le haut de la tenue. */
function framed({ w, h }, position) {
  let high = -Infinity;
  for (let i = 1; i < position.length; i += 3) high = Math.max(high, position[i]);
  const near = { w: w + AIR.w, h: h * 0.93 + AIR.h };
  return { ...SHOTS, table: { ...SHOTS.table, ...near, ph: near.h, pw: near.w * 0.94 }, couture: { ...SHOTS.couture, at: [0, high - 0.42, 0] } };
}

/**
 * @param {{ scene: object, renderer: object, rig: object, timeline: object, props: object, stage: object, mannequin: object, emit: Function }} studio
 * @returns {Promise<object>} la table, prête à servir ; à charger avec le premier dessin
 */
export async function createLumineuse({ scene, renderer, rig, timeline, props, stage, mannequin, emit }) {
  const { parts: pieces, gestes } = await loadTable(), meuble = createMeuble({ parts: pieces, props }), dark = createDark({ iris: 1.1 });
  scene.add(meuble.root, dark.mesh);
  let act = null; // ce qui se joue en ce moment
  // Les matières se préparent pendant que le visiteur règle son dessin : la première image ne saccade pas. Le modèle reste en mémoire, il les garde prêtes.
  const model = sample(props);
  meuble.glass.add(model); await renderer.compileAsync(scene, rig.camera); model.removeFromParent();

  /** Montre la tenue, ou le mannequin nu, avec ou sans ses boutons et ses garnitures. */
  const dress = ({ garment, over }, { cloth, warm, whole }) => {
    over?.setReveal(whole ? 2 : 0);
    if (whole) { garment.mesh.visible = true; garment.setReveal(2); mannequin.setReveal(2); return; }
    garment.setReveal(cloth ? 2 : 0); garment.mesh.visible = cloth || warm; garment.mesh.castShadow = true; garment.buttons.visible = garment.finery.group.visible = false;
  };
  /** Tant que la tenue est sur la table, son tissu n'a pas à tomber : le calcul ne reprend qu'à l'envol. */
  const sleep = ({ garment, over }, on) => { garment.asleep = on; if (over) over.asleep = on; };
  function clear() {
    if (!act) return;
    const { garment, papier, trace, lacet } = act, worn = act;
    act = null;
    garment.bend = null; sleep(worn, false); dress(worn, { whole: true }); garment.refresh();
    [papier, trace, lacet].forEach((o) => { o.root.removeFromParent(); o.dispose(); });
    meuble.root.visible = false; dark.set(0); stage.hush(0, 0); emit('table', null);
  }
  function show(t) {
    const { papier, trace, outline, envol } = act, m = moment(gestes, t, envol.parts), dt = Math.max(0, t - act.t);
    MOTS.filter(({ at }) => at <= t && at > act.t).forEach(({ mot }) => emit('table', mot)); SONS.filter(([at]) => at <= t && at > act.t).forEach(([, name]) => emit('sound', name));
    // Les ciseaux claquent une fois par coup de lames.
    const cuts = t < TEMPS.coupe[0] ? -1 : Math.floor((t - TEMPS.coupe[0]) / ((gestes.ciseaux_ouvre.length - 1) / 60)); if (m.coupe > 0 && m.coupe < 1 && cuts !== act.cuts) emit('sound', 'ciseaux');
    // Deux images durant, la tenue et le fil sont là sans qu'on les voie : leurs images montent dans la carte graphique à ce moment, et pas en pleine scène.
    const warm = act.warm > 0;
    Object.assign(act, { t, m, cuts, warm: act.warm - 1 });
    meuble.set(m, outline, dt); papier.set(m); trace.set(m);
    dress(act, { cloth: m.etoffe > 0, warm }); if (m.etoffe <= 0) act.lacet.root.visible = warm; sleep(act, t < TEMPS.envol); mannequin.setReveal(m.porte ? 2 : 0);
    dark.set(m.salle * VEIL); stage.hush(m.salle * HUSH, m.lampe);
  }

  return {
    get playing() { return Boolean(act); },
    /** Cadrage du moment, ou `null` quand la caméra est libre. */
    get shot() { return act?.shots[act.m?.plan] ?? null; },
    /** Point que la lumière de la salle suit : ses ombres couvrent aussi la table. */
    get focus() { return act && act.t < TEMPS.descend ? [0, 0.95, 1.1] : null; },
    /**
     * Joue la scène pour la tenue qui vient d'être mise sur le mannequin.
     * @param {{ garment: object, over?: object, cloth: string, plat: { at: Float32Array, k: number, dessous: Uint8Array, relief: Float32Array }, view: HTMLCanvasElement, mask: Uint8Array, wide: number }} tenue
     *   `over` : la veste qui attend la fin ; `cloth` : couleur du tissu ; `plat` : place de chaque point sur le dessin (couture.js) ; `view` : l'image du visiteur ; `mask` : la tenue dans l'image lue ; `wide` : largeur de celle-ci, en pixels
     * @returns {Promise<boolean>} vrai si la scène est allée au bout
     */
    async play({ garment, over = null, cloth, plat, view, mask, wide }) {
      clear();
      const { geo, layout } = garment, parts = partsOf(geo.uv, layout), { flat, scale, sheet, from } = posee({ ...plat, at: bordee(plat, { parts, uv: geo.uv }, { mask, w: wide }) }), { outline, seams } = coupee({ flat, index: geo.index, parts }, sheet, { mask, w: wide, from });
      if (outline.length < 3) return false;
      const { position } = garment.mesh.geometry.attributes, centers = Object.fromEntries(layout.pieces.map(({ id, center }) => [id, center]));
      const envol = createEnvol({ flat, dessous: plat.dessous, relief: plat.relief, parts, uv: geo.uv, centers, scale, position: position.array }), color = filDe(cloth), lacet = createLacet({ geo, parts, position: position.array, color }), papier = createPapier({ view, k: view.width / wide, from, sheet, outline, seams }), trace = createTrace({ props, color, outline, seams });
      meuble.glass.add(papier.root, trace.root); scene.add(lacet.root); meuble.fit(sheet);
      act = { shots: framed(sheet, position.array), garment, over, papier, trace, lacet, outline, envol, t: -1, warm: 0, m: null, cuts: -1 };
      const mine = act, table = meuble.plan(TILT);
      // Chaque image, le tissu simulé est repris là où l'envol en est.
      garment.bend = (P, N) => { const { m, t } = mine; if (!m || m.etoffe <= 0) return; envol.bend(P, N, { table, time: t, gap: m.jour, pieces: m.pieces }); lacet.set(m, P, N); };
      show(0);
      // Les matières de cette tenue se préparent sans bloquer l'image ; au-delà, on part quand même.
      await Promise.race([renderer.compileAsync(scene, rig.camera), new Promise((ok) => { setTimeout(ok, PATIENCE); })]);
      if (act !== mine) return false;
      mine.warm = 2;
      const done = await timeline.run(TEMPS.fin, (t) => { if (act === mine) show(t * TEMPS.fin); }, { ease: easing.linear, key: KEY });
      if (act === mine) clear();
      return done;
    },
    /** Va droit à la tenue finie. */
    stop() { if (act) { timeline.cancel(KEY); clear(); } },
  };
}
