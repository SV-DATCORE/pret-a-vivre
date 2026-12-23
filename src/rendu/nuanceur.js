// Le lanceur de rayons, écrit pour la carte graphique. Un seul parcours de l'arbre dans tout le programme : il se prépare vite, même sous Windows.
import { HEIGHT, BAYS, RADIUS } from '../scene/gallery.js';
import { CELLS } from './ciel.js';
import { PRECISION, WIDTH } from './geometrie.js';
import { COMMON, TEXELS } from './matieres.js';

export const LAMPS = 4;

const f = (v) => (Number.isInteger(v) ? `${v}.0` : String(v));

// Suite régulière en quatre dimensions (Kronecker), en virgule fixe sur 32 bits.
const PACE = [0.8566748838545029, 0.7338918566271260, 0.6287067210378087, 0.5385972572236101].map((x) => `${Math.round(x * 2 ** 32)}u`).join(', ');

const HEAD = /* glsl */`
precision highp float; precision highp int; precision highp sampler2DArray;
#define PI 3.14159265359
#define LOIN 1e6
#define LARGE ${WIDTH}
#define PILE 48
uniform sampler2D uCoins, uNotes, uArbre, uMatieres, uCiel, uTirage, uMur, uSol;
uniform sampler2DArray uFin, uCommun;
uniform mat4 uVersMonde, uVersVue;
uniform vec4 uLampes[${LAMPS * 3}];
uniform vec3 uFond, uPierre;
uniform vec2 uTaille;
uniform float uTour, uForceCiel, uOuverture, uNet, uSolY, uPoli;
uniform int uNombre, uRebonds, uPas, uSens;
varying vec2 vUv;
// Repère du filtre : orientation et clarté propre de la première surface vue.
layout(location = 1) out highp vec4 repere;

// Hasard : suite régulière sur les deux premiers rebonds, bruit ensuite.
uvec4 graine;
void melange(){ graine = graine * 1664525u + 1013904223u; graine.x += graine.y * graine.w; graine.y += graine.z * graine.x; graine.z += graine.x * graine.y; graine.w += graine.y * graine.z; graine ^= graine >> 16u; graine.x += graine.y * graine.w; graine.y += graine.z * graine.x; graine.z += graine.x * graine.y; graine.w += graine.y * graine.z; }
vec4 hasard(){ melange(); return vec4(graine >> 8u) / 16777216.0; }
uint retourne(uint x){
  x = ((x >> 1u) & 0x55555555u) | ((x & 0x55555555u) << 1u); x = ((x >> 2u) & 0x33333333u) | ((x & 0x33333333u) << 2u); x = ((x >> 4u) & 0x0f0f0f0fu) | ((x & 0x0f0f0f0fu) << 4u);
  x = ((x >> 8u) & 0x00ff00ffu) | ((x & 0x00ff00ffu) << 8u); return (x >> 16u) | (x << 16u);
}
// Chaque groupe de tirages suit la même suite dans un ordre à lui (mélange de Laine et Karras) : les passes se complètent sans se copier.
vec4 regle(uint rang){
  uvec4 v = uvec4(uvec2(gl_FragCoord.xy), rang, 11u) * 1664525u + 1013904223u;
  v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z; v ^= v >> 16u; v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
  uint n = retourne(uint(uPas)); n ^= n * 0x3d20adeau; n += v.x; n *= (v.x >> 16u) | 1u; n ^= n * 0x05526c56u; n ^= n * 0x53a22864u; n = retourne(n);
  return vec4((v.wzyx + n * uvec4(${PACE})) >> 8u) / 16777216.0;
}

vec4 lit(sampler2D t, int i){ return texelFetch(t, ivec2(i & (LARGE - 1), i / LARGE), 0); }
vec3 deplie(float v){
  vec2 e = vec2(floor(v / ${f(PRECISION + 1)}), mod(v, ${f(PRECISION + 1)})) / ${f(PRECISION)} * 2.0 - 1.0;
  vec3 n = vec3(e, 1.0 - abs(e.x) - abs(e.y)); float t = max(-n.z, 0.0);
  n.xy += vec2(n.x >= 0.0 ? -t : t, n.y >= 0.0 ? -t : t);
  return normalize(n);
}
// bord : l'image s'arrête à son bord au lieu de se répéter.
vec4 page(float p, vec2 uv, float bord){
  vec2 demi = 0.5 / vec2(p >= ${f(COMMON)} ? textureSize(uCommun, 0).xy : textureSize(uFin, 0).xy); if (bord > 0.5) uv = clamp(uv, demi, 1.0 - demi);
  return p >= ${f(COMMON)} ? textureLod(uCommun, vec3(uv, p - ${f(COMMON)}), 0.0) : textureLod(uFin, vec3(uv, p), 0.0);
}
void base(vec3 n, out vec3 t, out vec3 b){ float s = n.z >= 0.0 ? 1.0 : -1.0, a = -1.0 / (s + n.z), c = n.x * n.y * a; t = vec3(1.0 + s * n.x * n.x * a, s * c, -s * n.x); b = vec3(c, s + n.y * n.y * a, -n.y); }
`;

// Parcours : le fils le plus proche d'abord. Un rayon d'ombre s'arrête au premier obstacle opaque.
const WALK = /* glsl */`
bool lance(vec3 o, vec3 d, float loin, bool ombre, out float t, out vec2 bc, out int tri){
  vec3 inv = 1.0 / mix(d, vec3(1e-9), vec3(lessThan(abs(d), vec3(1e-9))));
  int pile[PILE]; int haut = 0; pile[0] = 0; bool touche = false;
  t = loin; bc = vec2(0.0); tri = 0;
  for (int garde = 0; garde < 3000; garde++) {
    if (haut < 0) break;
    int i = pile[haut]; haut--;
    vec4 a = lit(uArbre, 2 * i), b = lit(uArbre, 2 * i + 1);
    vec3 u = (a.xyz - o) * inv, v = (b.xyz - o) * inv, bas = min(u, v), sup = max(u, v);
    if (max(max(bas.x, bas.y), max(bas.z, 0.0)) > min(min(sup.x, sup.y), min(sup.z, t))) continue;
    if (a.w < 0.0) {
      int premier = int(b.w) * 3, dernier = premier + int(-a.w) * 3;
      for (int k = premier; k < dernier; k += 3) {
        vec4 p0 = lit(uCoins, k); vec3 e1 = lit(uCoins, k + 1).xyz - p0.xyz, e2 = lit(uCoins, k + 2).xyz - p0.xyz;
        vec3 h = cross(d, e2); float det = dot(e1, h); vec3 s = o - p0.xyz, q = cross(s, e1);
        float r = 1.0 / det, x = dot(s, h) * r, y = dot(d, q) * r, l = dot(e2, q) * r;
        if (abs(det) > 1e-14 && x >= -1e-5 && y >= -1e-5 && x + y <= 1.00001 && l > 0.0 && l < t && !(ombre && p0.w < 0.0)) { t = l; bc = vec2(x, y); tri = k; touche = true; }
      }
      if (ombre && touche) break;
    } else if (haut < PILE - 2) {
      int gauche = i + 1, droite = int(b.w);
      bool avant = (a.w < 0.5 ? d.x : a.w < 1.5 ? d.y : d.z) >= 0.0;
      pile[haut + 1] = avant ? droite : gauche; pile[haut + 2] = avant ? gauche : droite; haut += 2;
    }
  }
  return touche;
}
`;

// Lumière venue du dehors : panorama tiré par sa carte, murs de la galerie, lampes rondes.
const LIGHT = /* glsl */`
vec2 versCarte(vec3 d){ return vec2(fract(atan(d.z, d.x) / (2.0 * PI) + 0.5 + uTour), asin(clamp(d.y, -1.0, 1.0)) / PI + 0.5); }
vec3 ciel(vec3 d){ return textureLod(uCiel, versCarte(d), 0.0).rgb * uForceCiel; }
float densiteCiel(vec3 d){
  vec2 uv = versCarte(d); ivec2 c = min(ivec2(uv * vec2(${f(CELLS[0])}, ${f(CELLS[1])})), ivec2(${CELLS[0] - 1}, ${CELLS[1] - 1}));
  return texelFetch(uTirage, c, 0).z / (2.0 * PI * PI * max(1e-4, sqrt(max(0.0, 1.0 - d.y * d.y))));
}
vec3 tireCiel(vec4 h, out float densite){
  float rang = h.x * ${f(CELLS[0] * CELLS[1])}; int i = min(int(rang), ${CELLS[0] * CELLS[1] - 1});
  vec4 c = texelFetch(uTirage, ivec2(i % ${CELLS[0]}, i / ${CELLS[0]}), 0);
  bool garde = h.y < c.x; int j = garde ? i : int(c.y);
  vec2 uv = (vec2(float(j % ${CELLS[0]}), float(j / ${CELLS[0]})) + h.zw) / vec2(${f(CELLS[0])}, ${f(CELLS[1])});
  float phi = (uv.x - 0.5 - uTour) * 2.0 * PI, y = sin((uv.y - 0.5) * PI), r = sqrt(max(0.0, 1.0 - y * y));
  densite = (garde ? c.z : c.w) / (2.0 * PI * PI * max(1e-4, r));
  return vec3(r * cos(phi), y, r * sin(phi));
}
vec3 mur(vec3 o, vec3 d){
  float a = dot(d.xz, d.xz), b = dot(o.xz, d.xz), c = dot(o.xz, o.xz) - ${f(RADIUS * RADIUS)};
  if (a < 1e-6) return uFond;
  vec3 p = o + d * ((-b + sqrt(max(0.0, b * b - a * c))) / a);
  return p.y > ${f(HEIGHT)} ? uFond : textureLod(uMur, vec2(atan(p.x, -p.z) / (2.0 * PI) * ${f(BAYS)} + 0.5, p.y / ${f(HEIGHT)}), 0.0).rgb;
}
// Lampe k : (centre, rayon), (axe, cosinus du bord), (éclat, cosinus du cœur).
float faisceau(int k, vec3 d){ vec4 axe = uLampes[3 * k + 1]; return smoothstep(axe.w, uLampes[3 * k + 2].w, -dot(d, axe.xyz)); }
float versLampe(int k, vec3 o, vec3 d){
  vec4 c = uLampes[3 * k]; vec3 axe = uLampes[3 * k + 1].xyz; float pente = dot(d, axe); if (pente > -1e-4) return -1.0;
  float t = dot(c.xyz - o, axe) / pente; vec3 e = o + d * t - c.xyz;
  return dot(e, e) < c.w * c.w ? t : -1.0;
}
float densiteLampe(int k, vec3 d, float t){ float r = uLampes[3 * k].w; return t * t / max(1e-5, PI * r * r * dot(d, -uLampes[3 * k + 1].xyz)); }
`;

// Matière : diffus, reflet GGX, velours et vernis.
const SURFACE = /* glsl */`
struct Peau { vec3 teinte, f0, velours, n; float rugueux, douceur, vernis, lisse; };
float puis5(float x){ float y = x * x; return y * y * x; }
float clarte(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float ggx(float a2, float nh){ float d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (PI * d * d); }
float ombrage(float a2, float x){ return 2.0 * x / (x + sqrt(a2 + (1.0 - a2) * x * x)); }
vec3 facette(vec3 v, float a, vec2 u){
  vec3 w = normalize(vec3(v.xy * a, v.z)); float phi = 2.0 * PI * u.x, z = (1.0 - u.y) * (1.0 + w.z) - w.z, s = sqrt(clamp(1.0 - z * z, 0.0, 1.0));
  vec3 h = vec3(s * cos(phi), s * sin(phi), z) + w; return normalize(vec3(h.xy * a, h.z));
}
vec3 parts(Peau s, float nv){
  float reflet = clarte(s.f0 + (1.0 - s.f0) * puis5(1.0 - nv)), vernis = s.vernis * (0.04 + 0.96 * puis5(1.0 - nv)), diffus = clarte(s.teinte) + clarte(s.velours) + 1e-3;
  return vec3(diffus, reflet, vernis) / (diffus + reflet + vernis);
}
vec3 repond(Peau s, vec3 v, vec3 l, out float densite){
  float nl = dot(s.n, l), nv = max(1e-3, dot(s.n, v)); densite = 0.0;
  if (nl <= 0.0) return vec3(0.0);
  vec3 h = normalize(v + l), p = parts(s, nv); float nh = max(0.0, dot(s.n, h)), vh = max(0.0, dot(v, h)), k = puis5(1.0 - vh);
  float a2 = s.rugueux * s.rugueux, c2 = s.lisse * s.lisse, gv = ombrage(a2, nv), cv = ombrage(c2, nv), d = ggx(a2, nh), dc = ggx(c2, nh);
  vec3 fresnel = s.f0 + (1.0 - s.f0) * k; float fv = s.vernis * (0.04 + 0.96 * k);
  float inv = 1.0 / s.douceur, poil = (2.0 + inv) * pow(max(1e-4, 1.0 - nh * nh), 0.5 * inv) / (2.0 * PI) / (4.0 * (nl + nv - nl * nv));
  vec3 fond = s.teinte / PI * (1.0 - clarte(fresnel)) * (1.0 - 0.157 * max(s.velours.r, max(s.velours.g, s.velours.b))) + s.velours * poil + fresnel * d * gv * ombrage(a2, nl) / (4.0 * nl * nv);
  densite = p.x * nl / PI + p.y * d * gv / (4.0 * nv) + p.z * dc * cv / (4.0 * nv);
  return (fond * (1.0 - fv) + fv * dc * cv * ombrage(c2, nl) / (4.0 * nl * nv)) * nl;
}
vec3 rebond(Peau s, vec3 v, vec4 h){
  vec3 t, b; base(s.n, t, b); vec3 p = parts(s, max(1e-3, dot(s.n, v)));
  if (h.z < p.x) { float r = sqrt(h.x), phi = 2.0 * PI * h.y; return normalize(t * (r * cos(phi)) + b * (r * sin(phi)) + s.n * sqrt(max(1e-6, 1.0 - h.x))); }
  vec3 m = facette(vec3(dot(v, t), dot(v, b), max(1e-3, dot(v, s.n))), h.z < p.x + p.y ? s.rugueux : s.lisse, h.xy);
  return reflect(-v, normalize(t * m.x + b * m.y + s.n * m.z));
}
vec4 matiere(int id, int r){ return texelFetch(uMatieres, ivec2(r, id), 0); }

// Lit la surface touchée. Rend l'opacité.
float surface(int k, vec2 bc, vec3 d, float flou, out Peau s, out vec3 plat, out vec3 eclat){
  vec4 p0 = lit(uCoins, k), n0 = lit(uNotes, k), n1 = lit(uNotes, k + 1), n2 = lit(uNotes, k + 2); vec3 e1 = lit(uCoins, k + 1).xyz - p0.xyz, e2 = lit(uCoins, k + 2).xyz - p0.xyz, w = vec3(1.0 - bc.x - bc.y, bc);
  int id = int(abs(p0.w) + 0.5);
  vec4 m0 = matiere(id, 0), m1 = matiere(id, 1), m2 = matiere(id, 2), m3 = matiere(id, 3), m4 = matiere(id, 4), m5 = matiere(id, 5), m6 = matiere(id, 6), m7 = matiere(id, 7);
  vec2 uv = n0.yz * w.x + n1.yz * w.y + n2.yz * w.z, du = n1.yz - n0.yz, dv = n2.yz - n0.yz;
  plat = normalize(cross(e1, e2)); if (dot(plat, d) > 0.0) plat = -plat;
  vec3 n = normalize(deplie(n0.x) * w.x + deplie(n1.x) * w.y + deplie(n2.x) * w.z); if (dot(n, plat) < 0.0) n = -n;
  vec4 couleur = m4.x < 0.0 ? vec4(1.0) : page(m4.x, uv * m5.xy + m5.zw, m7.z); vec3 grain = m4.z < 0.0 ? vec3(1.0) : page(m4.z, uv * m6.xy + m6.zw, m7.w).rgb;
  float det = du.x * dv.y - du.y * dv.x;
  if (m4.y >= 0.0 && abs(det) > 1e-12) {
    vec3 creux = page(m4.y, uv * m6.xy + m6.zw, m7.w).xyz * 2.0 - 1.0, t = (e1 * dv.y - e2 * du.y) / det, b = (e2 * du.x - e1 * dv.x) / det;
    t = normalize(t - n * dot(n, t)); b = normalize(b - n * dot(n, b)); n = normalize(t * creux.x * m3.z + b * creux.y * m7.x + n * max(0.05, creux.z));
  }
  float face = dot(n, -d); if (face < 0.02) n = normalize(n + d * (face - 0.02));
  vec3 teinte = m0.rgb * (m4.x < 0.0 ? vec3(1.0) : couleur.rgb * couleur.rgb); float metal = m1.w * grain.b;
  s.n = n; s.teinte = teinte * (1.0 - metal); s.f0 = mix(vec3(0.04 * m7.y), teinte, metal); s.velours = m2.rgb; s.douceur = clamp(m2.w * m2.w, 0.02, 1.0);
  float r = max(flou, clamp(m0.w * grain.g, 0.045, 1.0)); s.rugueux = r * r; s.vernis = m3.x; r = max(flou, clamp(m3.y, 0.045, 1.0)); s.lisse = r * r;
  vec3 lueur = m4.w < 0.0 ? vec3(1.0) : page(m4.w, uv * m5.xy + m5.zw, m7.z).rgb; eclat = m1.rgb * lueur * lueur;
  // Au-delà de son bord, une image posée sur le tissu ne laisse rien.
  if (p0.w < 0.0 && m7.z > 0.5) { vec2 q = uv * m5.xy + m5.zw; if (q != clamp(q, 0.0, 1.0)) return 0.0; }
  return p0.w < 0.0 ? couleur.a * m3.w : 1.0;
}
// Pierre polie : le rayon choisit d'emblée le reflet, qui montre les murs de la galerie, ou la couleur mate, éclairée par le panorama.
Peau dalle(vec3 p, vec3 d, float flou, float choix, out bool miroir, out float poids){
  Peau s; vec3 c = uPierre * textureLod(uSol, (mat2(0.8, 0.6, -0.6, 0.8) * p.xz) / 2.5, 0.0).rgb; float k = 0.045 + 0.955 * puis5(1.0 + d.y), part = clamp(k / (k + clarte(c)), 0.2, 0.85), r = max(flou, uPoli);
  miroir = choix < part; poids = miroir ? 1.0 / part : 1.0 / (1.0 - part);
  s.n = vec3(0.0, 1.0, 0.0); s.teinte = miroir ? vec3(0.0) : c * (1.0 - k); s.f0 = vec3(miroir ? 0.045 : 0.0); s.velours = vec3(0.0); s.douceur = 1.0; s.rugueux = miroir ? r * r : 1.0; s.vernis = 0.0; s.lisse = 1.0;
  return s;
}
`;

const MAIN = /* glsl */`
void depart(out vec3 o, out vec3 d){
  vec4 h = regle(0u); vec2 regulier = h.xy, lentille = h.zw;
  // Filtre en tente : des bords nets sans crénelage.
  vec2 e = regulier * 2.0 - 1.0; e = sign(e) * (1.0 - sqrt(1.0 - abs(e)));
  vec4 cible = uVersVue * vec4((gl_FragCoord.xy + e) / uTaille * 2.0 - 1.0, 0.5, 1.0);
  o = uVersMonde[3].xyz; d = normalize(mat3(uVersMonde) * (cible.xyz / cible.w));
  if (uOuverture > 0.0) {
    vec3 net = o + d * (uNet / dot(d, -uVersMonde[2].xyz)); float r = uOuverture * sqrt(lentille.x), a = 2.0 * PI * lentille.y;
    o += uVersMonde[0].xyz * (r * cos(a)) + uVersMonde[1].xyz * (r * sin(a)); d = normalize(net - o);
  }
}

// Chance de viser chaque lampe depuis un point : selon ce qu'elle peut lui apporter.
void vise(vec3 p, vec3 n, out float chance[${LAMPS}]){
  float somme = 1e-6;
  for (int i = 0; i < ${LAMPS}; i++) {
    chance[i] = 0.0; if (i >= uNombre) continue;
    vec3 q = uLampes[3 * i].xyz - p; float loin = dot(q, q); q /= sqrt(loin);
    chance[i] = clarte(uLampes[3 * i + 2].rgb) * uLampes[3 * i].w * uLampes[3 * i].w * (max(0.0, dot(n, q)) + 0.04) * (faisceau(i, q) + 0.01) / loin; somme += chance[i];
  }
  for (int i = 0; i < ${LAMPS}; i++) chance[i] /= somme;
}

void main(){
  graine = uvec4(uvec2(gl_FragCoord.xy), uint(uPas), 7u); melange();
  vec3 o, d; depart(o, d); repere = vec4(0.0, 0.0, 0.0, 1.0);
  vec3 reste = vec3(1.0), total = vec3(0.0), oSuite = o, dSuite = d, duCiel = vec3(0.0), deLampe = vec3(0.0), versCiel = d, versFeu = d;
  float portee = LOIN, densite = 0.0, flou = 0.0, bord = LOIN, partCiel = 1.0, partLampe = 1.0, chance[${LAMPS}]; int ombre = 0, rebonds = 0; bool fin = false, murs = true;
  for (int i = 0; i < ${LAMPS}; i++) chance[i] = 0.0;
  for (int pas = 0; pas < 32; pas++) {
    float t; vec2 bc; int k;
    bool touche = lance(o, d, portee, ombre > 0, t, bc, k);
    float sol = d.y < -1e-5 ? (uSolY - o.y) / d.y : LOIN; bool pierre = sol > 0.0 && sol < t && dot(o.xz + d.xz * sol, o.xz + d.xz * sol) < ${f(RADIUS * RADIUS)};
    // Rayons d'ombre : 2 vers le panorama, puis 1 vers une lampe. Ensuite le chemin reprend.
    if (ombre > 0) {
      if (!touche && !pierre) total += ombre == 2 ? duCiel : deLampe;
      if (ombre == 2 && deLampe.x + deLampe.y + deLampe.z > 1e-5) { ombre = 1; d = versFeu; portee = bord; continue; }
      if (fin) break;
      ombre = 0; o = oSuite; d = dSuite; portee = LOIN; continue;
    }
    if (pierre) t = sol;
    if (rebonds > 0) for (int i = 0; i < uNombre; i++) {
      float l = versLampe(i, o, d);
      if (l > 0.0 && l < t) total += reste * uLampes[3 * i + 2].rgb * faisceau(i, d) * densite / (densite + densiteLampe(i, d, l) * partLampe * chance[i]);
    }
    if (!touche && !pierre) {
      if (murs) { vec3 fond = mur(o, d); total += reste * fond; if (rebonds == 0) repere = vec4(0.0, 0.0, 0.0, clarte(fond)); }
      else total += min(vec3(12.0), reste * ciel(d) * densite / (densite + densiteCiel(d) * partCiel));
      break;
    }
    bool tenu = rebonds < 2, miroir = false; uint rang = 3u * uint(rebonds); vec4 h = tenu ? regle(rang + 1u) : hasard(), g = tenu ? regle(rang + 2u) : hasard(), a = tenu ? regle(rang + 3u) : hasard();
    Peau s; vec3 plat = vec3(0.0, 1.0, 0.0), eclat = vec3(0.0), p = o + d * t, v = -d;
    if (pierre) { float poids; s = dalle(p, d, flou, g.z, miroir, poids); reste *= poids; }
    else if (g.w >= surface(k, bc, d, flou, s, plat, eclat)) { o = p + d * 2e-4; continue; }
    if (rebonds == 0) repere = vec4(s.n, clarte(s.teinte) + 0.5 * clarte(s.f0));
    total += reste * eclat; rebonds++;

    // Trois directions partent du point : le panorama, une lampe, et la suite du chemin. Au premier impact, les deux lumières ; ensuite, l'une ou l'autre.
    bool deux = rebonds == 1; partCiel = uNombre == 0 || deux ? 1.0 : 0.45; partLampe = deux ? 1.0 : 0.55; float ciels = 0.0, feux = 0.0, pareil; duCiel = deLampe = vec3(0.0);
    vise(p, s.n, chance);
    versCiel = tireCiel(a, ciels); ciels *= partCiel;
    int i = 0; float rang1 = g.y; for (int j = 0; j < uNombre - 1; j++) { if (rang1 < chance[j]) break; rang1 -= chance[j]; i = j + 1; }
    vec4 c = uLampes[3 * i], axe = uLampes[3 * i + 1]; vec3 e1, e2; base(axe.xyz, e1, e2); float r = c.w * sqrt(a.z), w = 2.0 * PI * a.w;
    versFeu = c.xyz + e1 * (r * cos(w)) + e2 * (r * sin(w)) - p; bord = length(versFeu); versFeu /= bord; feux = densiteLampe(i, versFeu, bord) * partLampe * chance[i]; bord -= 1e-3;
    // Le poli du sol renvoie les murs de la galerie, pas le panorama.
    bool voitCiel = !miroir && (deux || g.x < partCiel) && dot(versCiel, plat) > 0.0, voitFeu = uNombre > 0 && (deux || g.x >= partCiel) && dot(versFeu, plat) > 0.0 && dot(versFeu, axe.xyz) < -1e-3;
    vec3 eclair = uLampes[3 * i + 2].rgb * faisceau(i, versFeu), lointain = ciel(versCiel), suite = vec3(0.0); dSuite = rebond(s, v, h);
    // Borne lue dans un uniforme : la matière n'est écrite qu'une fois dans le programme, qui se prépare plus vite sous Windows.
    for (int e = 0; e < uSens; e++) {
      vec3 vu = repond(s, v, e == 0 ? versCiel : e == 1 ? versFeu : dSuite, pareil);
      if (e == 0) { if (voitCiel) duCiel = reste * vu * lointain / (ciels + pareil); }
      else if (e == 1) { if (voitFeu) deLampe = reste * vu * eclair / (feux + pareil); }
      else { suite = vu; densite = pareil; }
    }
    if (rebonds > 1) { duCiel = min(duCiel, vec3(6.0)); deLampe = min(deLampe, vec3(6.0)); }

    murs = miroir; reste *= suite / max(densite, 1e-6);
    if (h.z < parts(s, max(1e-3, dot(s.n, v))).x) flou = max(flou, 0.35);
    float vif = max(reste.r, max(reste.g, reste.b)); fin = rebonds >= uRebonds || densite <= 1e-6 || dot(dSuite, plat) <= 0.0 || vif < 0.004;
    if (!fin && rebonds > 2) { float q = clamp(vif, 0.1, 1.0); if (hasard().x > q) fin = true; else reste /= q; }
    oSuite = p + plat * 1.5e-4; o = oSuite;
    if (duCiel.x + duCiel.y + duCiel.z > 1e-5) { ombre = 2; d = versCiel; portee = LOIN; }
    else if (deLampe.x + deLampe.y + deLampe.z > 1e-5) { ombre = 1; d = versFeu; portee = bord; }
    else if (fin) break;
    else d = dSuite;
  }
  // Une valeur indéfinie devient noire : elle ne contamine pas la moyenne.
  gl_FragColor = vec4(min(max(total, vec3(0.0)), vec3(60.0)), 1.0);
}
`;

export const VERTEX = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export const RAYS = HEAD + WALK + LIGHT + SURFACE + MAIN;

/** Moyenne des passes et de leurs repères, rangée d'une image à l'autre. La première passe ignore l'image d'avant, encore vierge ou d'une autre taille. */
export const BLEND = /* glsl */`
precision highp float; uniform sampler2D uAvant, uPasse, uAvantRepere, uPasseRepere; uniform float uPart; varying vec2 vUv;
layout(location = 1) out highp vec4 repere;
void main(){
  gl_FragColor = texture2D(uPasse, vUv); repere = texture2D(uPasseRepere, vUv);
  if (uPart < 1.0) { gl_FragColor = mix(texture2D(uAvant, vUv), gl_FragColor, uPart); repere = mix(texture2D(uAvantRepere, vUv), repere, uPart); }
}
`;

/** Affichage : le filtre moyenne les pixels d'une même surface, et se retire à mesure que l'image se nourrit. */
export const SHOW = /* glsl */`
precision highp float; uniform sampler2D uImage, uRepere; uniform vec2 uPixel; uniform float uGrain, uVoile; varying vec2 vUv;
vec3 doux(vec3 c){ return sqrt(c / (1.0 + max(c.r, max(c.g, c.b)))); }
void main(){
  vec3 c = texture2D(uImage, vUv).rgb;
  if (uGrain > 0.01) {
    vec4 ici = texture2D(uRepere, vUv); vec3 ton = doux(c), somme = c; float poids = 1.0, etendue = 1.5 + 4.5 * uGrain, ecart = 0.0025 + 0.06 * uGrain * uGrain;
    for (int i = 1; i < 32; i++) {
      float r = sqrt(float(i) / 32.0) * 1.6 * etendue, a = float(i) * 2.399963; vec2 ou = vUv + vec2(cos(a), sin(a)) * r * uPixel;
      vec3 x = texture2D(uImage, ou).rgb, e = doux(x) - ton; vec4 q = texture2D(uRepere, ou) - ici;
      float w = exp(-r * r / (etendue * etendue) - dot(e, e) / ecart - dot(q.xyz, q.xyz) * 24.0 - q.w * q.w * 160.0); somme += x * w; poids += w;
    }
    c = somme / poids;
  }
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.a = uVoile;
}
`;
