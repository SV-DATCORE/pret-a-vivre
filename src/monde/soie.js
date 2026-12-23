// La soie : formes calculées sur la carte graphique (corps, robe, mer de tissu) et matière commune.
import { Color, DoubleSide, MeshDepthMaterial, MeshPhysicalMaterial, RGBADepthPacking, Vector2, Vector3, Vector4 } from 'three';

// Horloge et main du visiteur, partagées par tous les tissus du monde.
export const shared = { uTime: { value: 0 }, uHand: { value: new Vector4(0, 0, 0, 0) }, uEye: { value: new Vector3(0, 9, 0) } };

const list = (values) => `float[${values.length}](${values.map((v) => v.toFixed(4)).join(',')})`;
// Buste relevé tous les 6 cm, de la taille haute au haut du cou : demi-largeur, profondeur devant, profondeur derrière.
const LOW = 0.72, STEP = 0.06;
const WIDE = [0.166, 0.172, 0.17, 0.158, 0.134, 0.112, 0.113, 0.127, 0.141, 0.150, 0.158, 0.163, 0.088, 0.049, 0.045, 0.045];
const FRONT = [0.098, 0.102, 0.1, 0.094, 0.083, 0.074, 0.078, 0.09, 0.102, 0.099, 0.084, 0.066, 0.052, 0.047, 0.05, 0.052];
const BACK = [0.128, 0.132, 0.126, 0.106, 0.083, 0.071, 0.075, 0.085, 0.094, 0.098, 0.096, 0.082, 0.064, 0.050, 0.046, 0.044];

export const NOISE = /* glsl */`
  vec2 hash2(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453) * 2. - 1.; }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.);
    return mix(mix(dot(hash2(i), f), dot(hash2(i + vec2(1, 0)), f - vec2(1, 0)), u.x), mix(dot(hash2(i + vec2(0, 1)), f - vec2(0, 1)), dot(hash2(i + 1.), f - 1.), u.x), u.y);
  }`;

const CREASE = /* glsl */`
  float crease(vec2 p) {
    float m = noise(p * .5), a = noise(p * 1.7 + 2.2 * m), b = noise(p * 4.1 + 3. * a);
    return 1.6 * (1. - sqrt(a * a + .004) * 3.) + .55 * (1. - sqrt(b * b + .006) * 3.);
  }`;

const SHAPES = /* glsl */`
  uniform float uTime; uniform vec4 uHand; uniform vec3 uEye;
  uniform vec4 uCut;      // taille, profondeur du décolleté devant, dos, ampleur du drapé du corsage
  uniform vec4 uSkirt[2]; // courbe de la jupe : (r1, y1, r2, y2), (r3, y3, plis, relief)
  uniform vec4 uMove;     // balancement, avance de la jupe, rotation du drapé, ouverture de la traîne
  ${NOISE}
  const float WIDE[16] = ${list(WIDE)};
  const float FRONT[16] = ${list(FRONT)};
  const float BACK[16] = ${list(BACK)};
  float spline(float a, float b, float c, float d, float t) { return b + .5 * t * (c - a + t * (2. * a - 5. * b + 4. * c - d + t * (3. * (b - c) + d - a))); }
  vec3 measures(float y) {
    float k = clamp((y - ${LOW}) / ${STEP}, 0., 14.999); int i = int(k); float t = fract(k);
    int a = max(i - 1, 0), c = min(i + 1, 15), d = min(i + 2, 15);
    return vec3(spline(WIDE[a], WIDE[i], WIDE[c], WIDE[d], t), spline(FRONT[a], FRONT[i], FRONT[c], FRONT[d], t), spline(BACK[a], BACK[i], BACK[c], BACK[d], t));
  }
  vec3 body(float th, float y, float off) {
    vec3 m = measures(y);
    float s = sin(th), c = cos(th);
    vec3 p = vec3(m.x * s, y, (c > 0. ? m.y : m.z) * c);
    // Poitrine : deux volumes doux, tournés vers l'avant.
    if (c > 0.) { vec2 q = vec2(abs(p.x) - .066, y - 1.232); q.y *= q.y > 0. ? .74 : 1.25; p.z += .036 * exp(-dot(q, q) / .0030) * smoothstep(0., .5, c); }
    p.xz += normalize(vec2(s / m.x, c / (c > 0. ? m.y : m.z))) * off;
    return p;
  }
  float ridge(float phase) { float c = .5 + .5 * cos(phase); return c * (1.35 - .35 * c); }

  // Longs plis d'étoffe posée : une phase tordue par le bruit, à deux échelles.
  float swell(vec2 p) {
    float slow = noise(p * .055 + vec2(uTime * .012, 0.)), mid = noise(p * .17 - vec2(0., uTime * .02));
    float a = dot(p, vec2(.62, .34)) + 7.5 * slow + 1.6 * mid + uTime * .10;
    float b = dot(p, vec2(-1.1, 2.1)) + 9. * slow + 5.2 * mid - uTime * .16;
    float c = dot(p, vec2(2.9, 1.3)) + 14. * slow + 9. * mid + uTime * .12;
    return .62 * ridge(a) + .24 * ridge(b) * (.4 + .6 * ridge(a + 1.4)) + .075 * ridge(c) * ridge(b + 1.) + 1.2 * slow;
  }
  // Plafond de la houle : la robe d'entrée reste visible, et la caméra ne passe jamais sous la soie.
  float below(float a, float b) { float k = .22, h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
  float ceiling(vec2 p) {
    float lane = .10 + .058 * max(p.y, 0.) + .55 * smoothstep(1.4, 5., abs(p.x)) + 6. * smoothstep(1.2, -1.5, p.y);
    float near = uEye.y - .5 + .12 * distance(p, uEye.xz);
    return min(lane, near);
  }
  `;

const SURFACE = /* glsl */`
  // Une robe entière en un seul drap : u fait le tour du corps, v descend du décolleté à l'ourlet, puis court au sol.
  vec4 silk(vec2 uv) {
    float th = uv.x * 6.28318530718, s = sin(th), c = cos(th), v = uv.y;
    vec2 dir = vec2(s, c), ring = dir * 2.1;
    float waist = uCut.x; vec4 made = vec4(0.);
    if (v < BODICE) {
      float k = v / BODICE;
      float heart = .035 * (1. - smoothstep(0., .42, abs(s))) * step(0., c);
      float top = mix(1.335 - uCut.z * smoothstep(-.15, -.95, c), 1.335 - uCut.y, smoothstep(-.1, .6, c)) - heart;
      float y = mix(top, waist, k);
      float fold = ridge(th * 2. * uMove.z + y * 88. + 3. * noise(vec2(s * 1.5, y * 9.)));
      vec3 p = body(th, y, .007 + uCut.w * (.0035 + .009 * fold) * smoothstep(0., .12, k));
      made = vec4(p, mix(1., .45 + .55 * fold, uCut.w));
    } else {
    vec4 A = uSkirt[0], B = uSkirt[1];
    float t = min((v - BODICE) / (HEM - BODICE), 1.), q = 1. - t;
    vec3 start = body(th, waist, .008 + uCut.w * .008);
    vec2 P0 = vec2(0., waist), P1 = A.xy, P2 = A.zw, P3 = B.xy;
    vec2 prof = q * q * q * P0 + 3. * q * q * t * P1 + 3. * q * t * t * P2 + t * t * t * P3;
    vec2 slope = normalize(3. * q * q * (P1 - P0) + 6. * q * t * (P2 - P1) + 3. * t * t * (P3 - P2) + vec2(1e-4, -1e-4));
    float out_ = max(v - HEM, 0.) / max(1. - HEM, .0001);
    float r = prof.x + (out_ > 0. ? P3.x * (exp(out_ * TRAIN) - 1.) : 0.);
    float reach = r / max(P3.x, .001);
    float turn = B.z * th + 1.5 * noise(ring + vec2(0., t * .8)) + .5 * noise(ring * 2.6 + r * .35) + uTime * .05;
    turn += out_ * 6. * noise(dir * 1.3 + vec2(r * .06, uTime * .015));
    float strong = .55 + .75 * smoothstep(-.35, .4, noise(ring * 1.9 + 7.));
    float fold = ridge(turn), amp = B.w * strong * (.05 + .95 * smoothstep(0., .72, t)) * smoothstep(0., .05, t + .012);
    amp *= mix(1., mix(1.5, .0, smoothstep(2.5, 9., reach)), smoothstep(1., 1.6, reach));
    vec3 p = start * vec3(1. - t * t * (3. - 2. * t), 0., 1. - t * t * (3. - 2. * t)) + vec3(dir.x * r, prof.y, dir.y * r);
    vec2 n = vec2(-slope.y, slope.x); if (out_ > 0.) n = vec2(0., 1.);
    p.xz += dir * n.x * amp * (fold - .35); p.y += n.y * amp * fold;
    // La marche : le bas suit avec un temps de retard.
    float late = t * t;
    p.x += uMove.x * late; p.z += uMove.y * late * (.6 + .4 * c);
    float ao = mix(.35 + .65 * fold, 1., .25 * (1. - t));
    #ifdef SEA
      float open_ = smoothstep(1.02, 3.4, reach), rise = swell(p.xz) * open_ * uMove.w;
      // L'aiguille pique la soie : creux au point d'entrée, fronces tout autour.
      vec2 prick = p.xz - PRICK; float near = length(prick), pull = exp(-near * near * .22);
      rise = mix(rise, .30 * near * .5 + .16 * ridge(atan(prick.x, prick.y) * 9. + near * 1.2) * smoothstep(.2, 1.1, near), pull);
      vec2 hand = p.xz - uHand.xy; float d = length(hand);
      rise += uHand.z * (.42 * exp(-d * d * .55) + .10 * sin(d * 3.4 - uTime * 4.2) * exp(-d * .55)) * smoothstep(1.2, 2.4, reach);
      p.y += below(rise, ceiling(p.xz));
      ao = mix(ao, clamp(.42 + .62 * swell(p.xz), .3, 1.), open_);
    #endif
    made = vec4(p, ao);
    }
    return made;
  }`;

const BODY = /* glsl */`
  vec4 silk(vec2 uv) { float y = mix(1.62, .74, uv.y); return vec4(body(uv.x * 6.28318530718, y, 0.), 1.); }`;

const VERTEX = /* glsl */`
  vec4 here = vec4(0.); here = silk(uv);
  vec3 silkRight = silk(uv + vec2(SPAN.x, 0.)).xyz - here.xyz, silkDown = silk(uv + vec2(0., uv.y > 1. - SPAN.y ? -SPAN.y : SPAN.y)).xyz - here.xyz;
  if (uv.y > 1. - SPAN.y) silkDown = -silkDown;
  vec3 silkNormal = normalize(cross(silkDown, silkRight));`;

function weave(shader, uniforms, defines, form, lit) {
  Object.assign(shader.uniforms, shared, uniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${SHAPES}\n${form}\nvarying float vHollow; varying vec3 vPlace;`)
    .replace('#include <begin_vertex>', `${lit ? '' : VERTEX}\nvec3 transformed = here.xyz; vHollow = here.w; vPlace = here.xyz;`);
  if (lit) shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', `${VERTEX}\nvec3 objectNormal = silkNormal;\n#ifdef USE_TANGENT\nvec3 objectTangent = normalize(silkRight);\n#endif`);
  if (!lit) return;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying float vHollow; varying vec3 vPlace; uniform vec3 uDye; uniform vec4 uTide; uniform float uBaste, uWaist; uniform float uTime;\n${NOISE}\n${CREASE}`)
    // La teinture monte dans la toile, avec un front irrégulier et un liseré plus dense.
    .replace('#include <color_fragment>', `#include <color_fragment>
      float front = uTide.x + uTide.y * (noise(vPlace.xz * 5. + vPlace.y * 2.) + .5 * noise(vPlace.xy * 17.));
      float dyed = smoothstep(front + .02, front - .05, vPlace.y);
      diffuseColor.rgb = mix(diffuseColor.rgb, uDye * (1. - .3 * smoothstep(.10, .0, abs(vPlace.y - front + .03))), dyed);
      // Bâti au fil rouge : milieu devant, côtés et taille, comme sur une toile de couturière.
      if (uBaste > .01) {
        float thin = .0016 + .0007 * length(vViewPosition) * .5, turnAt = atan(vPlace.x, vPlace.z);
        float front_ = smoothstep(thin * 1.8, thin, abs(vPlace.x)) * step(.0, vPlace.z) + smoothstep(thin * 1.8, thin, abs(vPlace.z)) * step(.02, abs(vPlace.x));
        float dash = smoothstep(.36, .42, fract(vPlace.y * 22.)), belt = smoothstep(thin * 1.8, thin, abs(vPlace.y - uWaist)) * smoothstep(.36, .42, fract(turnAt * 5.4));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .006, .015), min(1., front_ * dash + belt) * uBaste * (1. - dyed));
      }`)
    // Froissé fin, trop petit pour le maillage : il ne dévie que la lumière.
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      #ifdef SEA
        vec2 fp = vPlace.xz; float far = length(vViewPosition), keep = smoothstep(1.3, 3.2, length(fp)) * smoothstep(17., 3., far);
        if (keep > .01) {
          const vec2 e = vec2(.012, 0.);
          float f0 = crease(fp), fx = crease(fp + e.xy) - f0, fz = crease(fp + e.yx) - f0;
          normal = normalize(normal - (viewMatrix * vec4(fx, 0., fz, 0.)).xyz / e.x * .011 * keep);
        }
      #endif`)
    .replace('#include <aomap_fragment>', `#include <aomap_fragment>
      vec3 hollow = pow(vec3(clamp(vHollow, .02, 1.)), 1.15 - .75 * diffuseColor.rgb / max(max(diffuseColor.r, diffuseColor.g), max(diffuseColor.b, .001)));
      reflectedLight.indirectDiffuse *= hollow; reflectedLight.directDiffuse *= mix(vec3(1.), hollow, .75);
      reflectedLight.indirectSpecular *= hollow * hollow; reflectedLight.directSpecular *= hollow;`);
}

/**
 * Matière de tissu dont la forme est calculée sur la carte graphique.
 * `form` : 'robe' ou 'corps'. `sea` ([x, z] de l'aiguille) prolonge l'ourlet en étendue de soie.
 */
export function createSilk({ form = 'robe', sea = null, hem = 1, bodice = 0.2, train = 0, span = [1 / 720, 1 / 400], cut, skirt, ...look }) {
  const uniforms = {
    uCut: { value: new Vector4(...(cut ?? [1.03, 0, 0.1, 1])) }, uMove: { value: new Vector4(0, 0, 3, 1) },
    uSkirt: { value: (skirt ?? [[0.3, 0.95, 0.4, 0.3], [0.5, 0, 16, 0.03]]).map((v) => new Vector4(...v)) },
    uDye: { value: new Color('#b5121b') }, uBaste: { value: 0 }, uWaist: { value: (cut ?? [1.03])[0] }, uTide: { value: new Vector4(-9, 0.09, 0, 0) },
  };
  const defines = { BODICE: bodice.toFixed(4), HEM: hem.toFixed(4), TRAIN: train.toFixed(4), SPAN: `vec2(${span.map((v) => v.toFixed(7))})`, ...(sea ? { SEA: 1, PRICK: `vec2(${sea.map((v) => v.toFixed(2))})` } : {}) };
  const source = form === 'corps' ? BODY : SURFACE, key = `${form}-${JSON.stringify(defines)}`;
  const material = new MeshPhysicalMaterial({ side: DoubleSide, roughness: 0.44, sheen: 1, sheenRoughness: 0.38, ...look });
  const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide });
  [[material, true], [depth, false]].forEach(([m, lit]) => {
    m.defines = { ...m.defines, ...defines };
    m.onBeforeCompile = (shader) => weave(shader, uniforms, defines, source, lit);
    m.customProgramCacheKey = () => `${key}-${lit}`;
  });
  return { material, depth, uniforms };
}
export { Vector2, Vector3 };
