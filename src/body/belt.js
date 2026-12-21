import {
  BufferGeometry, DataTexture, DoubleSide, Float32BufferAttribute, Group, LinearFilter, Mesh,
  MeshStandardMaterial, NoColorSpace, RepeatWrapping, RGBAFormat, SRGBColorSpace, Vector2,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { WAIST } from '../garment/models.js';
import { restPos } from './skeleton.js';

// Profil du pantalon à la taille, aligné sur les mesures réelles du haut du pantalon (y = 1,017..1,048 m).
function contour(angle, y, offset) {
  const x = Math.sin(angle), z = Math.cos(angle);
  const r = (Math.abs(x) ** 2.3 + Math.abs(z) ** 2.3) ** (-1 / 2.3);
  return [r * x * (.1815 - y * .42 + offset), y, r * z * (.1112 - y * .18 + offset) - .0092 + y * .05];
}

function band(profile, start = 0, end = Math.PI * 2, segments = 96) {
  const vertices = [], uvs = [], index = [], n = profile.length;
  for (let i = 0; i <= segments; i++) {
    const u = i / segments, a = start + (end - start) * u;
    profile.forEach(([y, offset], j) => {
      vertices.push(...contour(a, y, offset));
      uvs.push(u * 6, j / Math.max(1, n - 1));
      const k = i * n + j;
      if (i && j) index.push(k - n - 1, k - 1, k, k - n - 1, k, k - n);
    });
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

// Cuir pleine fleur grain fin (veau lisse) avec double piqûre sellier et carte de normales compatible glTF.
let leatherMaps = null;
function getLeatherMaps() {
  if (leatherMaps) return leatherMaps;
  const w = 256, h = 64, color = new Uint8Array(w * h * 4), height = new Float32Array(w * h), normal = new Uint8Array(w * h * 4);
  const hash = (x, y) => {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return n - Math.floor(n);
  };
  for (let y = 0; y < h; y++) {
    const v = y / (h - 1);
    const edgeShade = 0.74 + 0.26 * Math.pow(Math.sin(Math.min(1, Math.max(0, v)) * Math.PI), 0.55);
    const stitchRow = Math.abs(v - 0.17) < 0.022 || Math.abs(v - 0.83) < 0.022;
    const groove = Math.abs(v - 0.17) < 0.036 || Math.abs(v - 0.83) < 0.036;
    for (let x = 0; x < w; x++) {
      const fine = (hash(x, y) + hash(x >> 1, y >> 1)) * 0.5;
      const stitch = stitchRow && (x % 10 < 6);
      const o = (y * w + x) * 4;
      const shade = edgeShade * (0.955 + 0.065 * fine) * (groove && !stitch ? 0.88 : 1);
      color[o] = Math.min(255, Math.round((stitch ? 128 : 74) * shade));
      color[o + 1] = Math.min(255, Math.round((stitch ? 92 : 44) * shade));
      color[o + 2] = Math.min(255, Math.round((stitch ? 66 : 30) * shade));
      color[o + 3] = 255;
      height[y * w + x] = stitch ? 0.78 : (0.50 + fine * 0.10 - (groove ? 0.14 : 0));
    }
  }
  const at = (x, y) => height[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * 0.85;
      const dy = (at(x, y + 1) - at(x, y - 1)) * 0.85;
      const inv = 1 / Math.hypot(dx, dy, 1);
      const o = (y * w + x) * 4;
      normal[o] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      normal[o + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
      normal[o + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      normal[o + 3] = 255;
    }
  }
  const wrap = (tex) => Object.assign(tex, {
    wrapS: RepeatWrapping, wrapT: RepeatWrapping, magFilter: LinearFilter, minFilter: LinearFilter, needsUpdate: true,
  });
  leatherMaps = {
    map: wrap(Object.assign(new DataTexture(color, w, h, RGBAFormat), { colorSpace: SRGBColorSpace })),
    normalMap: wrap(Object.assign(new DataTexture(normal, w, h, RGBAFormat), { colorSpace: NoColorSpace })),
  };
  return leatherMaps;
}

export function createBelt() {
  const root = new Group();
  root.name = 'Ceinture';
  root.position.y = WAIST - restPos('hips')[1];
  root.visible = false;
  const { map, normalMap } = getLeatherMaps();
  const leather = new MeshStandardMaterial({ color: '#ffffff', map, normalMap, normalScale: new Vector2(0.28, 0.28), roughness: .44, side: DoubleSide });
  const brass = new MeshStandardMaterial({ color: '#d8b474', roughness: .26, metalness: .76 });
  const loops = new MeshStandardMaterial({ roughness: .88, side: DoubleSide });
  const well = new MeshStandardMaterial({ color: '#0c1118', roughness: .96, side: DoubleSide });

  function add(shape, material, name) {
    const mesh = new Mesh(shape, material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  }

  // Lanière en cuir biseautée de 32 mm, plaquée nettement devant la ceinture du pantalon sans frange au bord inférieur.
  add(band([[-.016, -.0012], [-.0155, .0014], [-.0132, .0030], [.0132, .0030], [.0155, .0014], [.016, -.0015]], 0, Math.PI * 2, 96), leather, 'Laniere');

  // Rebord supérieur de la ceinture montée du pantalon + fond d'ombre intérieur où le haut s'engage.
  add(band([[.0152, .0005], [.0174, -.0002], [.0172, -.0038], [.0135, -.0068]], 0, Math.PI * 2, 96), loops, 'CeinturePantalon');
  add(band([[.0145, -.0055], [.0125, -.016], [.005, -.016]], 0, Math.PI * 2, 72), well, 'CreuxTaille');

  // Sept passants ajustés en tissu du pantalon.
  for (const [idx, a] of [-2.42, -1.39, -.48, .48, 1.39, 2.42, Math.PI].entries()) {
    add(band([[-.021, -.003], [-.017, .0048], [.017, .0048], [.0185, -.002]], a - .036, a + .036, 4), loops, `Passant_${idx + 1}`);
  }

  // Boucle en laiton brossé, ardillon et passant de cuir plaqués contre la lanière.
  const buckle = (x, y, w, h, z = .1066, d = .0052) => {
    const m = add(new RoundedBoxGeometry(w, h, d, 2, .0014), brass, 'Boucle');
    m.position.set(x, y, z);
    return m;
  };
  for (const s of [-1, 1]) {
    buckle(0, s * .0165, .048, .0042);
    buckle(s * .022, 0, .0042, .033);
  }
  buckle(-.001, 0, .045, .0028, .1092, .004);
  add(band([[-.0165, .0005], [-.0155, .0058], [.0155, .0058], [.0165, .0005]], .18, .225, 4), leather, 'PassantCuir');

  return {
    root,
    update(design) {
      root.visible = design.port === 'rentre';
      if (root.visible) loops.color.set(design.bas);
    },
  };
}
