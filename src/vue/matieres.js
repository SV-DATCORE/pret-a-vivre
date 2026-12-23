// Modes d'affichage « argile » et « fil de fer » : les mêmes objets, sans couleur ni reflet, ou réduits à leur maillage.
import { Color, Material } from 'three';
import { createGrid } from './sol.js';

export const SHADES = {
  argile: { level: 1, back: new Color('#cfcad3'), piece: new Color('#efe7e2'), corps: new Color('#a99ea4'), decor: new Color('#b9b1b8') },
  fil: { level: 2, back: new Color('#f6f3f7'), piece: new Color('#b01226'), corps: new Color('#7f717b'), decor: new Color('#a99fa8') },
};
const BEFORE = `if (uVue > 0.5) { diffuseColor.rgb = uTeinte; metalnessFactor = 0.0; roughnessFactor = 0.9; }`;
const AFTER = `if (uVue > 0.5) {
    #ifdef USE_SHEEN
      material.sheenColor = vec3(0.0);
    #endif
    #ifdef USE_CLEARCOAT
      material.clearcoat = 0.0;
    #endif
  }`;
// Les fils vus de face s'effacent, ceux du contour restent : le volume se lit même sur un maillage serré.
const WIRE = `if (uVue > 1.5) { float turned = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition))); outgoingLight = mix(uFond, uTeinte, 0.34 + 0.66 * turned); }`;

/** Ajoute les deux modes au shader d'un matériau, une seule fois. Le code déjà en place est conservé. */
export function teach(material, uniforms) {
  const before = material.onBeforeCompile, own = Object.hasOwn(material, 'customProgramCacheKey') ? material.customProgramCacheKey : null;
  const tint = { value: new Color() };
  material.onBeforeCompile = function compile(shader, renderer) {
    before.call(this, shader, renderer);
    Object.assign(shader.uniforms, uniforms, { uTeinte: tint });
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uVue; uniform vec3 uTeinte, uFond;')
      .replace('#include <lights_physical_fragment>', `${BEFORE}\n#include <lights_physical_fragment>\n${AFTER}`)
      .replace('#include <opaque_fragment>', `${WIRE}\n#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = function key() { return `vue ${own ? own.call(this) : before === Material.prototype.onBeforeCompile ? '' : before.toString()}`; };
  material.needsUpdate = true;
  return tint;
}

const listOf = (material) => (Array.isArray(material) ? material : [material]);
/** À quelle famille appartient un objet : la pièce, le corps ou le décor. */
export function familyOf(object, { pieces, body }) {
  for (let o = object; o; o = o.parent) { if (pieces.includes(o)) return 'piece'; if (o === body) return 'corps'; }
  return 'decor';
}

/** @param {{ studio: object }} options */
export function createShading({ studio }) {
  const { scene } = studio, grid = createGrid(), uniforms = { uVue: { value: 0 }, uFond: { value: new Color() } }, tints = new WeakMap();
  scene.add(grid);
  const prepare = (shade, wire) => {
    const undo = [], { garment, lower, jacket } = studio.wardrobe, roots = { pieces: [garment, lower, jacket].flatMap((p) => (p ? [p.group] : [])), body: studio.mannequin.root };
    scene.traverseVisible((o) => {
      if (!o.material || o === grid) return;
      const list = listOf(o.material), lit = list.every((m) => m.isMeshStandardMaterial), shadow = !wire && list.every((m) => m.isShadowMaterial);
      if (!lit) { if (!shadow) undo.push([o, 'visible', true]); return; }
      const family = familyOf(o, roots);
      list.forEach((m) => {
        if (!tints.has(m)) tints.set(m, teach(m, uniforms));
        tints.get(m).value.copy(shade[family]);
        if (wire && !m.wireframe) { undo.push([m, 'wireframe', false]); m.wireframe = true; }
      });
    });
    undo.filter(([, key]) => key === 'visible').forEach(([o]) => { o.visible = false; });
    return undo;
  };
  return {
    /** Dessine une image dans le mode demandé, puis remet chaque objet comme il était. */
    render(name, draw) {
      const shade = SHADES[name], wire = shade.level > 1, back = scene.background, undo = prepare(shade, wire);
      uniforms.uVue.value = shade.level; uniforms.uFond.value.copy(shade.back);
      scene.background = shade.back; grid.visible = true;
      try { draw(); } finally {
        uniforms.uVue.value = 0; scene.background = back; grid.visible = false;
        undo.forEach(([o, key, value]) => { o[key] = value; });
      }
    },
  };
}
