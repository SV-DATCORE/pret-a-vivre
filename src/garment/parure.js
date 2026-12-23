// Les garnitures d'une pièce, à l'écran : le volant et le nœud dans son propre tissu, les perles, les paillettes, la fermeture et les boutons dans leur matière.
import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DataTexture, DoubleSide, DynamicDrawUsage, Group, InstancedMesh, Mesh, MeshPhysicalMaterial, RepeatWrapping, Sphere, SRGBColorSpace, Vector2, Vector3,
} from 'three';
import { behind } from '../body/surface.js';
import { boltOf, couponOf } from './coupon.js';
import { CUT } from '../coupon/raccord.js';
import { normalsOf } from './couches.js';
import { grainedTone } from './fabric.js';
import { sculpted } from './garnitures.js';
import { buttonColor, isMoulded, isWhole, isDrapedType, ownTrims } from './models.js';
import { bonesOf, buried, gathered, hasTrims, hiddenOf, layBow, layRank, laySoft, motifOf, openIn, pressed, sewTrims } from './passementerie.js';

const pixel = (...rgb) => Object.assign(new DataTexture(new Uint8Array([...rgb, 255]), 1, 1), { needsUpdate: true });
/** Matières qui ne dépendent pas du tissu. */
const MATTERS = {
  nacre: { color: '#f3e9dc', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.12, iridescence: 0.55, iridescenceIOR: 1.6 },
  or: { color: '#d9a441', metalness: 1, roughness: 0.24 }, acier: { color: '#d3d6da', metalness: 1, roughness: 0.24 },
  bouton: { color: '#ffffff', roughness: 0.24, clearcoat: 0.8, clearcoatRoughness: 0.15, vertexColors: true }, strass: { color: '#eef1f7', metalness: 1, roughness: 0.03, flatShading: true },
  paillettes: { metalness: 0.4, roughness: 0.18, specularIntensity: 1, flatShading: true, side: DoubleSide, envMapIntensity: 2.4 }, laiton: { color: '#caa66b', metalness: 0.57, roughness: 0.27, clearcoat: 0.6 },
};
/** Bouton choisi : son motif et sa matière. */
export const BUTTONS = { dore: ['bouton-dore', 'or'], nacre: ['bouton-nacre', 'bouton'], corne: ['bouton-corne', 'bouton'], strass: ['bouton-strass', 'strass'], perle: ['bouton-perle', 'nacre'], tissu: ['bouton-tissu', 'tissu'] };
const matterOf = (role) => new MeshPhysicalMaterial(MATTERS[role]);
/** La même matière, réduite à ce qu'un fichier 3D sait dire. @param {string} role @param {object} design couleurs résolues */
export function plainOf(role, design) {
  if (role === 'tissu' || role === 'ruban') { const tone = (own(design) && couponOf(design)?.teinte) || tintedBy(design); return { color: role === 'ruban' ? darker(tone) : tone, roughness: 0.8, metalness: 0 }; }
  if (role === 'paillettes') return { color: tintedBy(design), roughness: 0.3, metalness: 0.7 };
  const { color, roughness, metalness = 0, vertexColors = false } = MATTERS[role];
  return { color, roughness, metalness, vertexColors };
}
const darker = (hex) => `#${new Color(hex).multiplyScalar(TAPE).getHexString()}`;

export function geometryOf({ position, normal, uv, color, index }) {
  const g = new BufferGeometry().setAttribute('position', new BufferAttribute(position, 3)).setAttribute('normal', new BufferAttribute(normal, 3)).setIndex(new BufferAttribute(index, 1));
  if (uv) g.setAttribute('uv', new BufferAttribute(uv, 2));
  if (color) g.setAttribute('color', new BufferAttribute(color, 3));
  return g;
}
const DISC = () => new CylinderGeometry(0.0066, 0.007, 0.003, 28).rotateX(Math.PI / 2);
const VESTE = 1.35; // un bouton de veste est plus grand qu'un bouton de chemise
/** Les boutons de cette tenue : leur forme et leur matière ; ceux d'origine tant que rien n'est choisi. @param {object} design la pièce seule @param {boolean} [large] */
export function buttonOf(design, large = false) { // `under` : un bouton recouvert a la matière du tissu, qui recule sous une autre pièce ; lui n'est sous rien
  const chosen = hasTrims() ? BUTTONS[ownTrims(design).boutons] : null;
  if (!chosen) return { key: 'origine', role: 'laiton', geometry: DISC, color: buttonColor(design) };
  return { key: `${chosen[0]}${large}`, role: chosen[1], color: null, geometry: () => { const g = geometryOf(motifOf(chosen[0])); g.setAttribute('position', g.attributes.position.clone()).setAttribute('under', new BufferAttribute(new Float32Array(g.attributes.position.count).fill(-1), 1)); return large ? g.scale(VESTE, VESTE, VESTE) : g; } };
}

/** Couleur d'une garniture teinte : celle du tissu, ou l'accent de la tenue. @param {object} design couleurs résolues */
export const tintedBy = (design) => (ownTrims(design).ton === 'accent' ? design.second : design.corps);
const own = (design) => ownTrims(design).ton !== 'accent';
/** Le carreau du tissu photographié où se coupent le volant et le nœud, et combien de fois il se répète par mètre ; `null` s'ils sont unis. @param {object} design la pièce seule @returns {{ tile: HTMLCanvasElement, repeat: [number, number] }|null} */
export function clothTile(design) {
  const coupon = own(design) ? couponOf(design) : null, tile = coupon && boltOf(coupon.id);
  return tile ? { tile, repeat: [CUT / tile.width / coupon.large, CUT / tile.height / coupon.large] } : null;
}

/** Un tissu qui n'a ni logo ni patron : la même armure que la pièce, lue en mètres. */
function clothMaterial(uniforms, size) {
  const material = new MeshPhysicalMaterial({ side: DoubleSide, map: pixel(255, 255, 255), normalMap: pixel(128, 128, 255), normalScale: new Vector2(1, 1) });
  material.customProgramCacheKey = () => `garniture-${size}`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float under; uniform float uRecede;').replace('#include <project_vertex>', behind('smoothstep(-0.03, -0.01, under) * uRecede'));
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uDetail; uniform float uDetailScale, uDetailAmp, uWeaveGrain, uRoughVar, uTinted, uPlain; uniform vec3 uTint;\nvec4 gWeave = vec4(0.5, 0.5, 0.58, 0.5);')
      .replace('#include <map_fragment>', `#include <map_fragment>
  gWeave = texture2D(uDetail, vNormalMapUv * uDetailScale / ${size.toFixed(5)});
  diffuseColor.rgb = mix(diffuseColor.rgb, uTint, gWeave.a * uTinted * uPlain);
  diffuseColor.rgb *= 1.0 + (gWeave.b - 0.58) * uWeaveGrain * 2.0;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness + (0.58 - gWeave.b) * 1.2 * uRoughVar, 0.2, 1.0);')
      .replace('#include <normal_fragment_maps>', 'vec3 mapN = vec3((gWeave.rg * 2.0 - 1.0) * uDetailAmp, 1.0); normal = normalize(tbn * mapN);');
  };
  return material;
}

/** Une garniture sur le tissu au repos : voir `atRest`. À chaque photo du tissu, elle y est recousue : elle s'incline avec lui. */
function restOf(piece, { position: P, simTris, skinIndex, skinWeight }, hidden, falls) {
  const depth = hidden && hiddenOf(piece, hidden), held = bonesOf(piece, { skinIndex, skinWeight }), { kind, name, role } = piece;
  const skinned = (picks, each) => Object.fromEntries(Object.entries(held).map(([key, list]) => { const out = new Uint8Array(4 * picks.length * each); picks.forEach((i, k) => { for (let v = 0; v < each; v++) out.set(list.subarray(4 * i, 4 * i + 4), 4 * (k * each + v)); }); return [key, out]; }));
  const worn = (lay, picks, each) => { const part = lay(P, normalsOf(P, simTris)); return [{ name, role, part: { ...part, ...skinned(picks, each), ...falls((fall) => { const Q = P.map((v, k) => v + fall[k]); return lay(Q, normalsOf(Q, simTris)).position.map((v, k) => v - part.position[k]); }) } }]; };
  if (kind === 'rang') {
    const shown = depth ? openIn(depth) : Array.from({ length: piece.count }, (_, i) => i), motif = motifOf(piece.motif, true);
    if (!shown.length) return [];
    return worn((Q, N) => {
      const all = new Float32Array(16 * piece.count); layRank(piece, Q, N, null, all);
      const { uv: _, ...part } = gathered(motif, Float32Array.from(shown.flatMap((i) => [...all.subarray(16 * i, 16 * i + 16)])), shown.length); return part;
    }, shown, motif.position.length / 3);
  }
  if (kind === 'pose' && depth && buried(depth)) return [];
  const n = piece.uv.length / 2, flat = kind === 'pose' ? piece : { ...piece, off: pressed(piece, depth) };
  return worn((Q, N) => {
    const position = new Float32Array(3 * n), normal = new Float32Array(3 * n);
    if (kind === 'pose') layBow(flat, Q, null, position, normal); else laySoft(flat, Q, N, null, position, normal);
    return { position, normal, uv: piece.uv, index: piece.index };
  }, Array.from({ length: n }, (_, i) => i), 1);
}

const TAPE = 0.5; // part de la couleur du tissu gardée par le ruban d'une fermeture
const LOOK = ['roughness', 'sheen', 'sheenRoughness', 'specularIntensity', 'metalness'];
/**
 * @param {{ type: string, uniforms: object, size: number }} options `uniforms` : ceux de la pièce, partagés ; `size` : côté de sa feuille, en mètres
 */
export function createFinery({ type, uniforms, size }) {
  const group = Object.assign(new Group(), { name: 'Garnitures' }), plain = { value: 1 }, cloth = clothMaterial({ ...uniforms, uPlain: plain }, size), tape = clothMaterial({ ...uniforms, uPlain: plain }, size), blank = cloth.map, matters = { tissu: cloth, ruban: tape };
  const matter = (role) => { matters[role] ??= matterOf(role); return matters[role]; };
  let pieces = [], key = '', bolt = '';
  const strip = () => { pieces.forEach(({ mesh }) => { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.dispose?.(); }); pieces = []; };

  function build(piece) {
    if (piece.kind === 'rang') {
      const mesh = new InstancedMesh(geometryOf(motifOf(piece.motif)), matter(piece.role), piece.count);
      return { piece, mesh, all: new Float32Array(16 * piece.count), shown: null };
    }
    const n = piece.uv.length / 2, geometry = geometryOf({ position: new Float32Array(3 * n), normal: new Float32Array(3 * n), uv: piece.uv, index: piece.index });
    geometry.setAttribute('under', new BufferAttribute(new Float32Array(n).fill(-1), 1)); geometry.boundingSphere = new Sphere(new Vector3(), 50);
    [geometry.attributes.position, geometry.attributes.normal].forEach((a) => a.setUsage(DynamicDrawUsage));
    return { piece, mesh: new Mesh(geometry, matters[piece.role]) };
  }

  return {
    group, material: cloth, matter,
    get pieces() { return pieces; },
    /** Coud les garnitures demandées, si la coupe ou le choix a changé. @param {object} design la pièce seule @param {string} fit façon dont elle est taillée @param {{ position: Float32Array, tris: Uint32Array, row: Uint32Array }} part @returns {boolean} */
    sew(design, fit, part) {
      const { ton: _, boutons: __, piqures: ___, ...trims } = ownTrims(design), next = hasTrims() && sculpted(trims) ? `${fit} ${JSON.stringify(trims)}` : '';
      if (next === key) return false;
      key = next; strip();
      if (!next) return true;
      const normal = normalsOf(part.position, part.tris);
      pieces = sewTrims({ ...part, normal, moulded: isWhole(type) || isMoulded(type), skirt: isDrapedType(type) }, trims).map(build);
      pieces.forEach(({ mesh, piece }) => { mesh.name = piece.name; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; group.add(mesh); });
      return true;
    },
    /** Teint les garnitures comme la pièce, ou de sa couleur d'accent. @param {object} design @param {object} worn matière de la pièce, déjà réglée */
    dye(design, worn) {
      const coupon = own(design) ? couponOf(design) : null, { tile = null, repeat } = clothTile(design) ?? {}, next = tile ? [coupon.id, coupon.large].join() : '';
      LOOK.forEach((k) => { cloth[k] = worn[k]; }); tape.roughness = 0.85; tape.color.set(coupon?.teinte ?? tintedBy(design)).multiplyScalar(TAPE); // un ruban de sergé, un ton plus sombre
      cloth.sheenColor.copy(worn.sheenColor);
      if (!own(design)) cloth.sheenColor.set(tintedBy(design)).lerp({ r: 1, g: 1, b: 1 }, 0.18);
      cloth.color.set(tile ? '#ffffff' : coupon?.teinte ?? (own(design) ? grainedTone(design) : tintedBy(design))); plain.value = own(design) && !tile ? 1 : 0;
      if (next !== bolt) {
        bolt = next; if (cloth.map !== blank) cloth.map.dispose();
        cloth.map = blank;
        if (tile) {
          cloth.map = Object.assign(new CanvasTexture(tile), { colorSpace: SRGBColorSpace, wrapS: RepeatWrapping, wrapT: RepeatWrapping, anisotropy: 8 });
          cloth.map.repeat.set(...repeat);
        }
      }
      matters.paillettes?.color.set(tintedBy(design)).lerp({ r: 1, g: 1, b: 1 }, 0.12);
    },
    /** Suit le tissu. @param {{ pos: Float32Array, normal: Float32Array }} cloth @param {Float32Array|null} sink de combien il rentre sous une autre pièce @param {(vertex: number) => ArrayLike<number>} turnAt rotation du corps près d'un point */
    follow({ pos, normal }, sink, turnAt) {
      for (const { piece, worn = piece, mesh, all, shown } of pieces) {
        if (piece.kind === 'rang') {
          layRank(piece, pos, normal, sink, all);
          if (shown) shown.forEach((i, k) => mesh.instanceMatrix.array.set(all.subarray(16 * i, 16 * i + 16), 16 * k)); else mesh.instanceMatrix.array.set(all);
          mesh.count = shown ? shown.length : piece.count; mesh.instanceMatrix.needsUpdate = true;
          continue;
        }
        const { position: p, normal: n } = mesh.geometry.attributes;
        if (piece.kind === 'pose') layBow(piece, pos, turnAt(piece.anchor), p.array, n.array); else laySoft(worn, pos, normal, sink, p.array, n.array);
        p.needsUpdate = n.needsUpdate = true;
      }
    },
    /** Ce qu'une autre pièce cache. @param {Float32Array|null} hidden voir `layered` */
    sinkUnder(hidden) {
      for (const made of pieces) {
        const depth = hidden && hiddenOf(made.piece, hidden);
        if (made.piece.kind === 'rang') { made.shown = depth && openIn(depth); continue; }
        if (made.piece.kind === 'pose') made.mesh.visible = !depth || !buried(depth); else made.worn = { ...made.piece, off: pressed(made.piece, depth) };
        const { under } = made.mesh.geometry.attributes; if (depth) under.array.set(depth); else under.array.fill(-1); under.needsUpdate = true;
      }
    },
    /** Les garnitures à leur place du moment, prêtes pour un rendu immobile. @returns {{ name: string, role: string, part: object }[]} */
    still: () => pieces.filter(({ mesh }) => mesh.visible && mesh.count !== 0).map(({ piece, mesh }) => {
      const { position: p, normal: n } = mesh.geometry.attributes;
      return { name: piece.name, role: piece.role, part: piece.kind === 'rang' ? gathered(motifOf(piece.motif), mesh.instanceMatrix.array, mesh.count) : { position: p.array.slice(), normal: n.array.slice(), uv: piece.uv, index: piece.index } };
    }),
    /**
     * Les mêmes sur la pièce au repos, chaque point attaché aux os et aux écarts du tissu qui le porte.
     * @param {{ position: Float32Array, simTris: Uint32Array, skinIndex: Uint8Array, skinWeight: Uint8Array }} part @param {Float32Array|null} hidden ce qu'une autre pièce en cache @param {(moved: (fall: Float32Array) => Float32Array) => object} falls écarts du tissu, voir `mapFalls`
     */
    atRest: (part, hidden, falls) => pieces.flatMap(({ piece }) => restOf(piece, part, hidden, falls)),
    dispose() { strip(); group.removeFromParent(); [blank, cloth.map, cloth.normalMap, tape.map, tape.normalMap, ...Object.values(matters)].forEach((x) => x.dispose()); },
  };
}
