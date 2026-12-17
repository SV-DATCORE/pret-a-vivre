// Fils en 3D : chaque point de broderie est un petit brin bombé, posé sur le tissu.
import {
  BufferGeometry, Color, DataUtils, Float32BufferAttribute, HalfFloatType, InstancedBufferAttribute, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh,
  MeshBasicMaterial, MeshNormalMaterial, MeshPhysicalMaterial, OrthographicCamera, PlaneGeometry, Quaternion, Scene, Vector3, WebGLRenderTarget,
} from 'three';
import { STITCH_FIELDS } from './stitches.js';

function strandGeometry(radial = 6, along = 6) {
  const pos = [], nor = [], uv = [], idx = [];
  for (let i = 0; i <= along; i++) {
    const t = i / along, x = t - 0.5, tip = Math.sqrt(Math.max(0.1, 1 - (2 * x) ** 8)), lift = 1.1 * (1 - (2 * x) ** 4);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      pos.push(x, Math.cos(a) * tip, Math.sin(a) * tip + lift);
      nor.push(0, Math.cos(a), Math.sin(a));
      uv.push(t, j / radial);
    }
  }
  const w = radial + 1;
  for (let i = 0; i < along; i++) for (let j = 0; j < radial; j++) idx.push(i * w + j, i * w + j + 1, (i + 1) * w + j, i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)).setAttribute('normal', new Float32BufferAttribute(nor, 3)).setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// Torsade du fil et ombre entre les brins.
const twist = (shader) => {
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLen; varying vec3 vStrand;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvStrand = vec3(uv.x * aLen, uv.y, normal.z);');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vStrand;')
    .replace('#include <color_fragment>', '#include <color_fragment>\nfloat ply = sin((vStrand.x * 0.55 + vStrand.y * 2.0) * 6.2831853);\ndiffuseColor.rgb *= (0.9 + 0.1 * ply) * mix(0.42, 1.0, smoothstep(-0.2, 0.75, vStrand.z));');
};

// Envol des fils : chaque brin quitte le tambour et rejoint sa place sur le vêtement.
const flight = (uniforms) => (shader) => {
  twist(shader);
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aSeed; uniform float uFly; uniform mat4 uFlyTo;')
    .replace('#include <project_vertex>', `
      vec4 strand = instanceMatrix * vec4(transformed, 1.0);
      vec3 from = (modelMatrix * strand).xyz, to = (uFlyTo * strand).xyz;
      float k = clamp(uFly * 1.6 - aSeed.x * 0.6, 0.0, 1.0); k = k * k * (3.0 - 2.0 * k);
      float arc = sin(3.14159 * k);
      vec3 drift = vec3(sin(k * 9.0 + aSeed.y * 40.0), cos(k * 7.0 + aSeed.y * 31.0), sin(k * 8.0 + aSeed.y * 23.0));
      vec3 place = mix(from, to, k) + arc * (vec3(0.0, 0.35 + 0.5 * aSeed.y, 0.45 + 0.3 * aSeed.y) + 0.2 * drift);
      vec4 mvPosition = viewMatrix * vec4(place, 1.0);
      gl_Position = projectionMatrix * mvPosition;`);
};

export function createThreads({ stitches, count, size, blocks }, radius = 0.0053) {
  const geometry = strandGeometry();
  const material = new MeshPhysicalMaterial({ roughness: 0.44, sheen: 0.6, sheenRoughness: 0.35, sheenColor: new Color('#ffffff') });
  const uniforms = { uFly: { value: 0 }, uFlyTo: { value: new Matrix4() } };
  material.onBeforeCompile = flight(uniforms);
  const mesh = new InstancedMesh(geometry, material, Math.max(1, count));
  const seed = new Float32Array(Math.max(1, count) * 2), len = new Float32Array(Math.max(1, count)), colors = blocks.map((b) => new Color(b.hex)), m = new Matrix4(), q = new Quaternion(), p = new Vector3(), s = new Vector3(), Z = new Vector3(0, 0, 1), c = new Color();
  for (let i = 0; i < count; i++) {
    const o = i * STITCH_FIELDS, x0 = stitches[o] / size - 0.5, y0 = 0.5 - stitches[o + 1] / size, x1 = stitches[o + 2] / size - 0.5, y1 = 0.5 - stitches[o + 3] / size;
    const l = Math.hypot(x1 - x0, y1 - y0), layer = stitches[o + 5];
    const r = radius * (layer ? 0.92 : 1);
    q.setFromAxisAngle(Z, Math.atan2(y1 - y0, x1 - x0));
    m.compose(p.set((x0 + x1) / 2, (y0 + y1) / 2, r * (layer ? 1.15 : 0.35)), q, s.set(l + r * 1.2, r, r));
    mesh.setMatrixAt(i, m);
    len[i] = l / (r * 5);
    seed[2 * i] = i / count; seed[2 * i + 1] = ((i * 7919) % 101) / 101;
    const j = 1 + (((i * 7919) % 97) / 97 - 0.5) * 0.13;
    mesh.setColorAt(i, c.copy(colors[stitches[o + 4]]).multiplyScalar(j));
  }
  geometry.setAttribute('aLen', new InstancedBufferAttribute(len, 1));
  geometry.setAttribute('aSeed', new InstancedBufferAttribute(seed, 2));
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.name = 'fils';
  mesh.userData.flight = uniforms;
  return mesh;
}

const target = (size) => new WebGLRenderTarget(size, size, { type: HalfFloatType, samples: 4, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, anisotropy: 8 });

// Photographie le logo (couleur puis relief) pour l'appliquer sur le vêtement.
export function createLogoBaker(renderer, SIZE = 1024) {
  const camera = new OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.1, 4);
  camera.position.z = 2;
  const color = target(SIZE), normal = target(SIZE);
  const flat = new MeshBasicMaterial({ toneMapped: false }), normals = new MeshNormalMaterial();
  flat.onBeforeCompile = twist;

  // Image du logo à plat : encre de l'impression, ou couche de fond sous les points de broderie.
  const plate = (texture, output) => {
    const material = new MeshBasicMaterial({ map: texture, transparent: true, premultipliedAlpha: true, toneMapped: false });
    material.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `gl_FragColor = vec4((${output}) * diffuseColor.a, diffuseColor.a);`).replace('#include <premultiplied_alpha_fragment>', '').replace('#include <colorspace_fragment>', '');
    };
    material.customProgramCacheKey = () => output;
    const mesh = new Mesh(new PlaneGeometry(1, 1), material);
    mesh.position.z = -0.05;
    return mesh;
  };
  const INK = 'outgoingLight', UNDER = 'outgoingLight * 0.62', FLAT = 'vec3(0.5, 0.5, 1.0)';
  const drop = (...meshes) => meshes.forEach((m) => { m.geometry.dispose(); m.material.dispose(); });

  const shoot = (object, material, rt, under = null) => {
    const scene = new Scene(), saved = object.material, parent = object.parent, count = object.count;
    const matrix = object.matrix.clone();
    object.material = material;
    if (object.isInstancedMesh) object.count = object.instanceMatrix.count;
    if (under) scene.add(under);
    scene.add(object);
    object.matrix.identity(); object.matrixAutoUpdate = false;
    const before = renderer.getRenderTarget(), clear = renderer.getClearColor(new Color()), alpha = renderer.getClearAlpha(), tone = renderer.toneMapping, shadows = renderer.shadowMap.autoUpdate;
    renderer.toneMapping = 0; renderer.shadowMap.autoUpdate = false;
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(before);
    renderer.setClearColor(clear, alpha);
    renderer.toneMapping = tone; renderer.shadowMap.autoUpdate = shadows;
    object.material = saved; object.matrix.copy(matrix); object.matrixAutoUpdate = true;
    if (object.isInstancedMesh) object.count = count;
    parent?.add(object);
  };

  return {
    color: color.texture, normal: normal.texture,
    embroidery(mesh, art) { const a = plate(art, UNDER), b = plate(art, FLAT); shoot(mesh, flat, color, a); shoot(mesh, normals, normal, b); drop(a, b); },
    print(art) { const a = plate(art, INK), b = plate(art, FLAT); shoot(a, a.material, color); shoot(b, b.material, normal); drop(a, b); },
    // Version en pixels, pour les fichiers téléchargés.
    toCanvas(which) {
      const rt = which === 'color' ? color : normal, raw = new Uint16Array(SIZE * SIZE * 4), out = new ImageData(SIZE, SIZE);
      renderer.readRenderTargetPixels(rt, 0, 0, SIZE, SIZE, raw);
      const enc = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
      for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
        const i = ((SIZE - 1 - y) * SIZE + x) * 4, o = (y * SIZE + x) * 4, a = DataUtils.fromHalfFloat(raw[i + 3]);
        for (let k = 0; k < 3; k++) { const v = a > 0.003 ? Math.min(1, DataUtils.fromHalfFloat(raw[i + k]) / a) : 0; out.data[o + k] = which === 'color' ? enc(v) : v * 255; }
        out.data[o + 3] = a * 255;
      }
      const canvas = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE });
      canvas.getContext('2d').putImageData(out, 0, 0);
      return canvas;
    },
    dispose() { color.dispose(); normal.dispose(); flat.dispose(); normals.dispose(); },
  };
}
