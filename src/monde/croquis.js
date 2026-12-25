// Le croquis du seuil : une feuille de papier posée sur l'image, où la scène n'est qu'un trait d'encre, avant que la couleur la gagne depuis le corsage.
import { Color, FramebufferTexture, LinearFilter, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, SRGBColorSpace, Vector2, Vector3 } from 'three';
import { NOISE } from './soie.js';

const PAPER = '#f7efe3', INK = '#6d0615', WASH = '#d8323f';
const HEART = new Vector3(0, 1.22, 0); // le corsage : la couleur part de là
const BEAT = 7; // le trait tremble sept fois par seconde, comme un dessin animé à la main

const SHEET = /* glsl */`
  varying vec2 vUv; uniform sampler2D tScene; uniform vec2 uTexel, uHeart; uniform float uAspect, uFar, uTraced, uLife, uBeat, uPen; uniform vec3 uPaper, uInk, uWash;
  ${NOISE}
  float tone(vec2 uv) { return dot(texture2D(tScene, uv).rgb, vec3(.62, .26, .12)); }
  float ring(vec2 uv, float r) {
    vec2 a = uTexel * r, b = a * .7071;
    return (tone(uv + vec2(a.x, 0.)) + tone(uv - vec2(a.x, 0.)) + tone(uv + vec2(0., a.y)) + tone(uv - vec2(0., a.y)) + tone(uv + b) + tone(uv - b) + tone(uv + vec2(b.x, -b.y)) + tone(uv + vec2(-b.x, b.y))) / 8.;
  }
  float stroke(vec2 p, float turn, float gap) { float c = cos(turn), s = sin(turn), v = dot(p, vec2(c, s)) / gap + .5 * noise(p * .012 + turn); return smoothstep(.30, .12, abs(fract(v) - .5)); }
  void main() {
    vec2 px = vUv / uTexel / uPen; // en points d'un écran de 900 de haut : le trait garde son épaisseur partout
    vec2 shake = vec2(noise(px * .021 + uBeat * 3.1), noise(px * .021 + 40. + uBeat * 2.3)), uv = vUv + shake * uTexel * uPen * 2.2;
    float near = ring(uv, 1.1 * uPen), far = ring(uv, 3.4 * uPen), core = tone(uv);
    float line = smoothstep(.006, .035, far - .5 * (near + core));
    // Les creux du drapé se hachurent au crayon, deux fois dans les plus sombres. La main ne s'attarde que sur la silhouette.
    vec2 q = (vUv - uHeart) * vec2(uAspect, 1.); float figure = smoothstep(.46, .20, length(q * vec2(1., .72) + vec2(0., .10)));
    float shade = 1. - smoothstep(.22, .50, far), deep = 1. - smoothstep(.12, .34, far);
    float hatch = max(stroke(px, .72, 6.5) * shade * .42, stroke(px, 2.2, 6.5) * deep * .38) * figure * (.65 + .35 * noise(px * .06));
    float grain = noise(px * .55) * .5 + noise(px * .21) * .5;
    vec3 paper = uPaper * (1. + .035 * grain - .05 * dot(vUv - .5, vUv - .5));
    // La main descend la feuille.
    float drawn = smoothstep(0., .16, uTraced * 1.35 - (1. - vUv.y) + .12 * noise(px * .008) - .02);
    // Loin de la robe, le trait s'allège : les légendes se lisent par-dessus.
    float quiet = 1. - .66 * smoothstep(.20, .40, length(q)) * smoothstep(.47, .39, vUv.y);
    vec3 page = mix(paper, uInk, clamp(max(line * (.82 + .3 * grain), hatch), 0., 1.) * drawn * quiet);
    vec3 alive = texture2D(tScene, vUv).rgb;
    // La teinture gagne le papier par capillarité : un front inégal, un lavis devant, un liseré plus dense.
    float reach = uLife * (uFar + .32) - .12, run = length(q) + .10 * noise(px * .006 + 3.) + .035 * noise(px * .03) + .008 * noise(px * .16);
    float wet = smoothstep(reach + .16, reach - .02, run) * step(.0001, uLife), soaked = smoothstep(reach + .004, reach - .03, run), rim = smoothstep(.030, .0, abs(run - reach + .006)) * step(.0001, uLife);
    vec3 color = mix(page, page * mix(vec3(1.), uWash, .62), wet * (1. - soaked));
    color = mix(mix(color, alive, soaked), uInk * 1.6, .5 * rim * (1. - smoothstep(.8, 1., uLife)));
    gl_FragColor = vec4(color, 1.);
  }`;
// La feuille se peint par-dessus l'image déjà développée : ses couleurs sont celles de l'écran.
const shade = (style) => { const { r, g, b } = new Color(style).getRGB({}, SRGBColorSpace); return new Vector3(r, g, b); };

/**
 * La scène se peint comme d'habitude, puis la feuille la recouvre. La peindre à part obligerait la carte graphique à préparer chaque matière une seconde fois, et figerait le lever du rideau.
 * @param {{ renderer: object }} options
 */
export function createSketch({ renderer }) {
  const size = new Vector2(), heart = new Vector3();
  let picture = null;
  const uniforms = { tScene: { value: null }, uTexel: { value: new Vector2(1, 1) }, uHeart: { value: new Vector2(0.5, 0.5) }, uAspect: { value: 1 }, uFar: { value: 1 }, uTraced: { value: 0 }, uLife: { value: 0 }, uBeat: { value: 0 }, uPen: { value: 1 }, uPaper: { value: shade(PAPER) }, uInk: { value: shade(INK) }, uWash: { value: shade(WASH) } };
  const material = new ShaderMaterial({ uniforms, toneMapped: false, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: SHEET });
  const quad = new Mesh(new PlaneGeometry(2, 2), material), sheet = new Scene(), lens = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quad.frustumCulled = false; sheet.add(quad);
  const fit = () => {
    renderer.getDrawingBufferSize(size);
    if (picture?.image.width === size.x && picture.image.height === size.y) return;
    picture?.dispose(); picture = Object.assign(new FramebufferTexture(size.x, size.y), { minFilter: LinearFilter, magFilter: LinearFilter }); uniforms.tScene.value = picture;
  };
  return {
    /** Recouvre l'image qui vient d'être peinte. @param {{ camera: object, waking: { traced: number, life: number }, time: number }} now */
    cover({ camera, waking, time }) {
      fit(); renderer.copyFramebufferToTexture(picture);
      heart.copy(HEART).project(camera); uniforms.uTexel.value.set(1 / size.x, 1 / size.y); uniforms.uHeart.value.set(heart.x * 0.5 + 0.5, heart.y * 0.5 + 0.5);
      const wide = size.x / size.y, { x, y } = uniforms.uHeart.value;
      uniforms.uAspect.value = wide; uniforms.uFar.value = Math.hypot(Math.max(x, 1 - x) * wide, Math.max(y, 1 - y)); // le coin le plus loin du corsage
      uniforms.uPen.value = Math.max(1, Math.max(size.y, size.x * 0.7) / 900);
      uniforms.uTraced.value = waking.traced; uniforms.uLife.value = waking.life; uniforms.uBeat.value = Math.floor(time * BEAT) % 64;
      renderer.render(sheet, lens);
    },
    /** La robe est en soie : la feuille ne sert plus. */
    dispose() { picture?.dispose(); material.dispose(); quad.geometry.dispose(); },
  };
}
