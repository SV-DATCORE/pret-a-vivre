// Détails de tailleur des bas, dessinés sur le patron à plat : coutures, braguette, poches, ceinture et ourlet.
// Cotes en mètres, reprises de tools/couture/fiches.py : `u` va du pli repassé vers le côté, `y` est la hauteur portée.
export const DRAFT = {
  waist: 1.017, side: 0.1285, centre: -0.094,
  fly: { wide: 0.033, turn: 0.945, end: 0.915 },
  pocket: { from: [0.0935, 1.017], to: [0.1285, 0.88] },
  welt: { at: [0.0545, 0.962], half: [0.0625, 0.005] },
  hem: 0.022,
};

/** Force du trait quand aucun relief ne le creuse. */
export const INK = 1.7;

const f = (v) => v.toFixed(5), v2 = (p) => `vec2(${p.map(f).join(', ')})`;
const { waist, centre, fly, pocket, welt, hem } = DRAFT;

/**
 * `vTrace` : distance à la couture la plus proche, distance à l'ourlet, face (0 devant, 1 dos).
 * `sewingLines` rend l'ombre des coutures (x) et leur relief en mètres (y).
 */
export const SEWING = `
  const float INK = ${INK.toFixed(2)};
  // Un trait plus fin qu'un pixel s'élargit et pâlit au lieu de scintiller.
  float thread(float d, float w) { float wide = max(w, fwidth(d) * 0.8); return exp(-(d * d) / (wide * wide)) * w / wide; }
  float along(vec2 p, vec2 a, vec2 b, out float side) {
    vec2 e = b - a, q = p - a; float t = clamp(dot(q, e) / dot(e, e), 0.0, 1.0);
    side = (e.x * q.y - e.y * q.x) / length(e); return length(q - e * t);
  }
  float dashes(float s) { float soft = fwidth(s) / 0.0028; return mix(smoothstep(0.12, 0.3, abs(fract(s / 0.0028) - 0.5)), 0.55, clamp(soft * 2.0 - 0.4, 0.0, 1.0)); }
  vec2 sewingLines(vec2 p, vec3 trace, float left, float tailored) {
    float leg = step(p.y, ${f(waist)}), front = 1.0 - step(0.5, trace.z), shade = 0.0, relief = 0.0, side, d;
    // Coutures ouvertes au fer : un sillon, et les réserves qui gonflent à peine de chaque côté.
    shade += thread(trace.x, 0.0009) * 0.42 * leg;
    relief += (smoothstep(0.012, 0.004, trace.x) * 0.00012 - exp(-pow(trace.x / 0.0009, 2.0)) * 0.0005) * leg;
    // Ceinture rapportée : elle dépasse d'une épaisseur.
    d = p.y - ${f(waist)};
    shade += thread(d, 0.0008) * 0.40; relief += smoothstep(-0.0006, 0.0006, d) * 0.0008;
    // Ourlet : piqué sur le short, invisible sur le pantalon, où seule son épaisseur se devine.
    d = trace.y - mix(${f(hem)}, 0.04, tailored);
    shade += thread(d, 0.0007) * mix(0.34 * dashes(p.x), 0.05, tailored); relief += smoothstep(0.001, -0.001, d) * 0.00025;
    if (tailored > 0.5 && front > 0.5) {
      float a = p.x - (${f(centre)}), low = ${f(fly.turn)} - p.y;
      d = low > 0.0 ? (length(vec2(a / ${f(fly.wide)}, low / ${f(fly.turn - fly.end)})) - 1.0) * ${f((fly.wide + fly.turn - fly.end) / 2)} : a - ${f(fly.wide)};
      float placket = left * leg * step(${f(fly.end - 0.003)}, p.y);
      shade += thread(d, 0.0006) * 0.34 * dashes(p.y + a) * placket; relief += (smoothstep(0.001, -0.001, d) * 0.0004 - exp(-pow(d / 0.0006, 2.0)) * 0.0002) * placket;
    }
    if (tailored > 0.5 && front > 0.5) {
      d = along(p, ${v2(pocket.from)}, ${v2(pocket.to)}, side);
      float inside = step(p.y, ${f(pocket.from[1])}) * step(${f(pocket.to[1])}, p.y);
      shade += (thread(d, 0.0010) * 0.55 + smoothstep(0.004, 0.0, d) * step(0.0, side) * 0.16) * inside;
      relief += smoothstep(0.0006, -0.0006, side) * smoothstep(0.02, 0.004, d) * 0.0009 * inside;
      shade += thread(abs(d - 0.006) + step(0.0, side), 0.0006) * 0.22 * dashes(p.y) * inside;
    }
    if (tailored > 0.5 && front < 0.5) {
      vec2 q = abs(p - ${v2(welt.at)}) - ${v2(welt.half)}; d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
      float within = step(q.x, 0.0) * step(q.y, 0.0);
      shade += thread(d, 0.0006) * 0.40 + thread(p.y - ${f(welt.at[1])}, 0.0008) * 0.62 * within; relief += smoothstep(0.0006, -0.0006, d) * 0.0005 - exp(-pow((p.y - ${f(welt.at[1])}) / 0.0009, 2.0)) * 0.0008 * within;
    }
    // De loin, un creux plus fin qu'un pixel ferait des points noirs : il s'efface, et le trait s'appuie d'autant.
    float far = smoothstep(0.0005, 0.0016, max(fwidth(p.x), fwidth(p.y)));
    return vec2(min(min(shade, 0.62) * mix(1.0, INK, far), 0.8), relief * (1.0 - far));
  }
`;

/** Incline la normale d'après le relief `h`, en mètres, déjà connu en chaque pixel. */
export const RELIEF = `
  {
    vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
    float turn = dot(sx, r1) * faceDirection;
    normal = normalize(abs(turn) * normal - sign(turn) * (dFdx(gSewn.y) * r1 + dFdy(gSewn.y) * r2));
  }
`;
