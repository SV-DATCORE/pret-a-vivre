// La table lumineuse elle-même, façonnée et animée dans Blender (tools/outils/table.py, gestes.py) : meuble, verre, plombs et ciseaux.
import { CanvasTexture, Group, Mesh, SRGBColorSpace } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import FILES from '../assets/table.glb?pieces';
import { line } from '../core/reprise.js';
import { gather, look } from '../scene/props.js';
import { along, VERRE } from './contours.js';

const AXLE = 0.8, HIDDEN = 1.35; // hauteur de l'axe, et profondeur où la table attend sous le plancher, en mètres
export const PLACE = { x: 0, z: 2.08 };
const SHEARS = { size: 0.44, reach: 0.3, from: [0.95, -0.2, 0.55], tip: 0.53 }; // taille ; distance de la vis au point de coupe, avant réduction ; d'où ils arrivent ; longueur d'une lame
const CORNER = 0.075, LAMP = '#fff3dc', TURN = 11; // plombs à cette distance des coins ; vitesse à laquelle les ciseaux tournent
const rad = (deg) => (deg * Math.PI) / 180;

/** Le verre opalin : quatre tubes derrière lui, à peine devinés, et des bords plus sombres. */
function glow() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), g = canvas.getContext('2d');
  g.fillStyle = '#efe8dc'; g.fillRect(0, 0, 128, 128);
  for (let k = 0; k < 4; k++) { const x = 16 + k * 32, tube = g.createLinearGradient(x - 17, 0, x + 17, 0); tube.addColorStop(0, 'rgb(255 255 255 / 0)'); tube.addColorStop(0.5, 'rgb(255 253 246 / 0.75)'); tube.addColorStop(1, 'rgb(255 255 255 / 0)'); g.fillStyle = tube; g.fillRect(x - 17, 0, 34, 128); }
  const edge = g.createRadialGradient(64, 64, 40, 64, 64, 92); edge.addColorStop(0, 'rgb(90 62 34 / 0)'); edge.addColorStop(1, 'rgb(120 86 50 / 0.42)'); g.fillStyle = edge; g.fillRect(0, 0, 128, 128);
  return Object.assign(new CanvasTexture(canvas), { colorSpace: SRGBColorSpace });
}

/** Charge la table une fois. @returns {Promise<{ parts: object, gestes: Record<string, number[]> }>} */
export async function loadTable() {
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await line.bring(FILES.table), ''), gestes = { ...scene.getObjectByName('table_plateau').userData };
  return { parts: gather(scene).parts, gestes };
}

/** @param {{ parts: object, props: object }} source pièces de la table, et outils de l'atelier */
export function createMeuble({ parts, props }) {
  const made = {}, matter = (name) => (made[name] ??= look(name)), make = (name, own) => { const { geometry, looks } = parts[name], list = own ? looks.map(() => own) : looks.map(matter), mesh = new Mesh(geometry, list.length > 1 ? list : list[0]); mesh.castShadow = mesh.receiveShadow = true; return mesh; };
  const pane = look('perle', { map: null, normalMap: null, color: '#f4efe6', emissive: LAMP, emissiveIntensity: 0, emissiveMap: glow(), roughness: 0.32 }), root = new Group(), top = new Group(), glass = new Group();
  const verre = make('table_verre', pane); verre.castShadow = false;
  top.position.y = AXLE; glass.position.y = VERRE; glass.rotation.x = -Math.PI / 2; top.add(make('table_plateau'), verre, glass); root.add(make('table_pieds'), top); root.position.set(PLACE.x, 0, PLACE.z); root.visible = false;

  const weights = [0, 1, 2, 3].map(() => { const w = make('plomb'); w.rotation.x = Math.PI / 2; glass.add(w); return w; });
  const blades = ['ciseaux_a', 'ciseaux_b'].map((n) => props.make(n)), pair = new Group().add(...blades, props.make('ciseaux_vis')), shears = new Group().add(pair);
  pair.scale.setScalar(SHEARS.size); glass.add(shears);
  let heading = null;

  return {
    root, glass,
    /** Milieu et directions du verre, table levée et penchée : c'est de là que les pièces s'envolent. @param {number} tilt en degrés */
    plan(tilt) { const s = Math.sin(rad(tilt)), c = Math.cos(rad(tilt)); return { at: [PLACE.x, AXLE + VERRE * c, PLACE.z + VERRE * s], right: [1, 0, 0], up: [0, s, -c] }; },
    /** @param {{ w: number, h: number }} sheet */
    fit({ w, h }) { weights.forEach((o, k) => { o.position.x = (k % 2 ? 1 : -1) * (w / 2 - CORNER); o.position.y = (k < 2 ? 1 : -1) * (h / 2 - CORNER); o.rotation.y = k * 1.3; }); heading = null; },
    /** @param {object} m état de la scène (deroule.js) @param {number[][]} outline chemin des ciseaux @param {number} dt */
    set({ table, lampe, plombs, coupe, ciseaux }, outline, dt) {
      root.visible = table.monte > 0.002; root.position.y = -HIDDEN * (1 - table.monte); top.rotation.x = rad(table.penche);
      pane.emissiveIntensity = lampe * 1.7;
      weights.forEach((o, k) => { o.visible = plombs[k] > 0; o.position.z = 0.0068 + 0.32 * (1 - plombs[k]) ** 2; });
      shears.visible = ciseaux.la > 0.01;
      if (!shears.visible) { heading = null; return; }
      const { at, way } = along(outline, coupe, true), goal = Math.atan2(way[1], way[0]) + Math.PI / 2;
      // Aux angles du dessin, la main tourne : elle ne pivote pas d'un coup.
      heading = heading === null ? goal : heading + Math.atan2(Math.sin(goal - heading), Math.cos(goal - heading)) * (1 - Math.exp(-TURN * dt));
      const back = (SHEARS.reach + ciseaux.avance * -0.12) * SHEARS.size, dir = [Math.sin(heading), -Math.cos(heading)], away = 1 - ciseaux.la, lean = rad(ciseaux.leve);
      shears.position.set(at[0] - dir[0] * back + SHEARS.from[0] * away, at[1] - dir[1] * back + SHEARS.from[1] * away, 0.014 + SHEARS.tip * SHEARS.size * Math.sin(lean) + SHEARS.from[2] * away * away);
      shears.rotation.z = heading + away * 0.7; pair.rotation.set(lean, rad(ciseaux.roule), 0);
      blades[0].rotation.z = -rad(ciseaux.ouvre); blades[1].rotation.z = rad(ciseaux.ouvre);
    },
  };
}
