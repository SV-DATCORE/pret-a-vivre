// Le papier posé sur le verre : le dessin du visiteur, éclairé par-dessous. À l'intérieur du trait, il se change en étoffe ; le long de la coupe, la lumière passe.
import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Group, LinearFilter, Mesh, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, SRGBColorSpace } from 'three';

const DETAIL = 1024, CELLS = 28, OVER = 0.0065, SLIT = 0.0082, HALO = 0.017; // côté du papier peint, en pixels ; finesse ; hauteurs au-dessus du verre et demi-largeur de la lueur, en mètres
const LIT = 0.62, WARM = '#ffe9c4';
const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

/** Teinte du papier autour du dessin : la moyenne du bord de l'image. */
function edgeTone(context, w, h) {
  const strips = [[0, 0, w, 2], [0, h - 2, w, 2], [0, 0, 2, h], [w - 2, 0, 2, h]].map((s) => context.getImageData(...s).data), sum = [0, 0, 0, 0];
  strips.forEach((d) => { for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { sum[0] += d[i]; sum[1] += d[i + 1]; sum[2] += d[i + 2]; sum[3] += 1; } });
  return sum[3] ? `rgb(${sum.slice(0, 3).map((v) => Math.round(v / sum[3])).join(' ')})` : '#fbfaf6';
}
/** L'image, cadrée sur la tenue ; au-delà de ses bords, le papier continue. */
function printed(view, from, k, sheet) {
  const scale = DETAIL / Math.max(sheet.w, sheet.h), canvas = canvasOf(Math.round(sheet.w * scale), Math.round(sheet.h * scale)), g = canvas.getContext('2d'), [x, y, w, h] = from.map((v) => v * k);
  g.fillStyle = edgeTone(view.getContext('2d', { willReadFrequently: true }), view.width, view.height); g.fillRect(0, 0, canvas.width, canvas.height);
  g.imageSmoothingQuality = 'high'; g.drawImage(view, (-x * canvas.width) / w, (-y * canvas.height) / h, (view.width * canvas.width) / w, (view.height * canvas.height) / h);
  return canvas;
}
/** L'intérieur du trait, en blanc. */
function inner(outline, sheet) {
  const scale = DETAIL / Math.max(sheet.w, sheet.h), canvas = canvasOf(Math.round(sheet.w * scale), Math.round(sheet.h * scale)), g = canvas.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, canvas.width, canvas.height); g.fillStyle = '#fff'; g.beginPath();
  outline.forEach(([a, b]) => g.lineTo((a + sheet.w / 2) * scale, (sheet.h / 2 - b) * scale)); g.closePath(); g.fill();
  return canvas;
}
const textured = (canvas, color) => Object.assign(new CanvasTexture(canvas), { anisotropy: 8, minFilter: LinearFilter, generateMipmaps: false, ...(color && { colorSpace: SRGBColorSpace }) });

/** Ruban le long d'un trait : `aSide` d'un bord à l'autre, `aAt` du début à la fin de la coupe. */
function ribbon(lines) {
  const position = [], side = [], at = [], index = [];
  for (const { line, closed, from, to } of lines) {
    const n = line.length, base = position.length / 3, count = closed ? n + 1 : n;
    for (let i = 0; i < count; i++) {
      const p = line[i % n], a = line[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = line[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
      for (const s of [-1, 1]) { position.push(p[0] + nx * s * HALO, p[1] + ny * s * HALO, 0); side.push(s); at.push(from + ((to - from) * i) / (count - 1)); }
      if (i) { const q = base + 2 * i; index.push(q - 2, q - 1, q, q - 1, q + 1, q); }
    }
  }
  const g = new BufferGeometry();
  return g.setAttribute('position', new BufferAttribute(Float32Array.from(position), 3)).setAttribute('aSide', new BufferAttribute(Float32Array.from(side), 1)).setAttribute('aAt', new BufferAttribute(Float32Array.from(at), 1)).setIndex(index);
}

/**
 * @param {{ view: HTMLCanvasElement, k: number, from: number[], sheet: { w: number, h: number }, outline: number[][], seams: { line: number[][] }[] }} dessin
 *   `view` : l'image du visiteur ; `k` : ses pixels par pixel de l'image lue ; `from` : la partie qu'on en montre (contours.js)
 */
export function createPapier({ view, k, from, sheet, outline, seams }) {
  const root = new Group(), print = textured(printed(view, from, k, sheet), true), mask = textured(inner(outline, sheet), false);
  const open = { uMask: { value: mask }, uOpen: { value: 0 }, uWarm: { value: new Color(WARM) } };
  const material = new MeshStandardMaterial({ map: print, emissiveMap: print, emissive: WARM, emissiveIntensity: 0, roughness: 0.92, transparent: true, side: DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, open);
    // Le papier se change en étoffe du haut vers le bas, derrière un front de lumière.
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uMask; uniform float uOpen; uniform vec3 uWarm;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float inside = texture2D(uMask, vMapUv).r, turned = smoothstep(0.0, 0.22, uOpen * 1.24 - (1.0 - vMapUv.y) + 0.03 * sin(vMapUv.x * 31.0) - 0.02);
        diffuseColor.a *= 1.0 - inside * turned; totalEmissiveRadiance += uWarm * inside * turned * (1.0 - turned) * 3.2;`);
  };
  const geometry = new PlaneGeometry(sheet.w, sheet.h, CELLS, CELLS), rest = geometry.attributes.position.array.slice(), paper = new Mesh(geometry, material);
  paper.receiveShadow = true; paper.castShadow = false; paper.renderOrder = 1; paper.visible = false;
  // La lumière sort de la fente derrière les ciseaux ; celle des coutures s'ouvre quand le tour est presque fait.
  const slit = { uCut: { value: 0 }, uPower: { value: 0 }, uWarm: open.uWarm }, light = new Mesh(ribbon([{ line: outline, closed: true, from: 0, to: 1 }, ...seams.map(({ line }, i) => ({ line, closed: false, from: 0.72 + 0.06 * i, to: 0.86 + 0.06 * i }))]), new ShaderMaterial({
    uniforms: slit, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    vertexShader: 'attribute float aSide, aAt; varying float vSide, vAt; void main(){ vSide = aSide; vAt = aAt; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying float vSide, vAt; uniform float uCut, uPower; uniform vec3 uWarm;
      void main(){ float d = abs(vSide), behind = uCut - vAt; if (behind < 0.0) discard;
        float glow = smoothstep(0.13, 0.05, d) + exp(-d * 5.0) * (0.22 + 0.9 * exp(-behind * 26.0)) * (1.0 - d); gl_FragColor = vec4(uWarm * glow * uPower, glow * uPower); }`,
  }));
  light.position.z = SLIT; light.renderOrder = 2; light.visible = false;
  root.add(paper, light);
  let flat = false;

  /** Fait planer la feuille : posée d'abord par son bord proche, elle s'aplatit en chassant l'air. */
  function shape({ haut, pente, courbe }) {
    const P = geometry.attributes.position.array, lean = (pente * Math.PI) / 180, s = Math.sin(lean), c = Math.cos(lean), low = -sheet.h / 2;
    for (let i = 0; i < P.length; i += 3) {
      const x = rest[i], y = rest[i + 1] - low, belly = courbe * 0.1 * (Math.cos((x / sheet.w) * Math.PI) * 0.6 + Math.sin((y / sheet.h) * Math.PI) * 0.4);
      P[i + 1] = low + y * c - belly * s; P[i + 2] = OVER + Math.max(0, haut + y * s + belly * c);
    }
    geometry.attributes.position.needsUpdate = true; geometry.computeVertexNormals();
    flat = haut === 0 && pente === 0 && courbe === 0;
  }
  return {
    root,
    /** @param {object} m état de la scène (deroule.js) */
    set({ papier, lampe, coupe, etoffe }) {
      paper.visible = papier.la;
      if (papier.la && !(flat && papier.haut === 0 && papier.pente === 0 && papier.courbe === 0)) shape(papier);
      material.emissiveIntensity = lampe * LIT * (1 - Math.min(1, papier.haut * 1.6)); open.uOpen.value = etoffe;
      slit.uCut.value = coupe; slit.uPower.value = lampe * (0.35 + 0.65 * (1 - etoffe)) * 0.9; light.visible = coupe > 0 && lampe > 0.02;
    },
    dispose() { [print, mask, material, geometry, light.geometry, light.material].forEach((o) => o.dispose()); },
  };
}
