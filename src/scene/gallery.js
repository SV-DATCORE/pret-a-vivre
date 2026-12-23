// Galerie circulaire. Les plis sont en relief, les moulures et la lumière sont
// calculées sur place. Le sol réutilise le profil des baies sans seconde caméra.
import { Color, HalfFloatType, Mesh, PerspectiveCamera, PlaneGeometry, RepeatWrapping, Scene, ShaderMaterial, Vector3, WebGLRenderTarget } from 'three';
import { SETS } from '../config.js';
import { TAPE } from './runway.js';

export const BAYS = 16, RADIUS = 10.8, HEIGHT = 12;
const TURN = 2 * Math.PI, WIDTH = TURN * RADIUS / BAYS;
const MODES = { travail: new Vector3(1, 0, 0), craie: new Vector3(0, 1, 0), nuit: new Vector3(0, 0, 1) };

function rotunda() {
  const geo = new PlaneGeometry(1, 1, BAYS * 80, 12);
  const { position, uv } = geo.attributes;
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i), y = uv.getY(i) * HEIGHT, a = u * TURN;
    position.setXYZ(i, RADIUS * Math.sin(a), y - 0.01, -RADIUS * Math.cos(a));
  }
  return geo;
}

const common = `
  uniform vec3 mood;
  uniform float time;
  varying vec3 world;
  const float radius = ${RADIUS.toFixed(2)};
  const float width = ${WIDTH.toFixed(6)};
  float line(float d, float thickness, float aa) {
    return 1.0 - smoothstep(thickness, thickness + aa, abs(d));
  }
  // Angle mesuré depuis le fond de la piste.
  vec2 bay(vec3 p) {
    float u = radius * atan(p.x, -p.z);
    return vec2(mod(u + 0.5 * width, width) - 0.5 * width, p.y);
  }
  // La traverse du vitrage passe au-dessus du visage dans le cadrage de pose.
  float spring() { return 2.65 + .88*mood.y; }
  float pleat(vec2 p) {
    // Le tissu reste attaché en haut. La même onde déplace le relief et son reflet.
    p.x += .05*sin(time*1.4 + .85*p.y + 1.2*p.x)*(1.-smoothstep(0.,4.,p.y));
    return 18.5*p.x + 1.35*sin(4.3*p.x + p.y*0.25) + 0.45*sin(p.x*9. + p.y*0.72);
  }`;

const vertexShader = common + `
  void main() {
    #ifdef FLAT
      // Une travée déroulée à plat, pour en faire une image.
      float turn = (uv.x-.5)*width/radius;
      world = vec3(radius*sin(turn), uv.y*${HEIGHT.toFixed(1)}, -radius*cos(turn));
      gl_Position = vec4(uv*2.-1.,0.,1.);
      return;
    #endif
    world = (modelMatrix * vec4(position,1.)).xyz;
    #ifdef WALL
      vec2 p = bay(position);
      float d = length(vec2(p.x, max(0.,p.y-spring())));
      float cloth = (1. - smoothstep(.82, 1.40, d)) * smoothstep(.15, 1., p.y);
      world.xz *= 1. + cloth * (1. - mood.y) * (.004 + .0035 * sin(pleat(p)));
    #endif
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
  }`;

// Couleurs d'auteur en sRGB. Conversion linéaire avant le mélange des ambiances.
const finish = `
    vec3 rgb = max(col, vec3(0.));
    gl_FragColor = sRGBTransferEOTF(vec4(rgb,1.));
    #include <colorspace_fragment>
  }`;

const wall = common + `
  float random(float k) { return fract(sin(k * 48.253) * 4375.22); }
  vec3 glass(vec2 p, float aa) {
    vec3 sky = mix(vec3(.93,.90,.90), vec3(.70,.74,.84), smoothstep(.7,4.5,p.y));
    float window = max(line(mod(p.x,.76)-.38,.012,aa), line(p.y-spring(),.027,aa));
    window = max(window, line(p.y-1.07,.013,aa));
    vec2 fan = vec2(p.x,p.y-spring());
    if (fan.y > 0.) {
      float rays = abs(sin(atan(fan.x,fan.y)*6.))*length(fan)/6.;
      window = max(line(rays,.010,aa),line(length(fan)-.47,.022,aa));
    }
    vec3 pane = mix(sky,vec3(.60,.58,.63),window*.78);
    float veil = smoothstep(.61,1.46,abs(p.x) + .045*p.y);
    float sheer = .84 + .08*cos(pleat(p)*1.6);
    return mix(pane,vec3(.99,.975,.985)*sheer,veil);
  }
  // Suspension de fils de lumière, avec une longueur différente par brin.
  float lights(vec2 p, float aa) {
    p.x += .014*sin(time*1.25 + p.x*1.4)*max(0.,4.-p.y);
    float u = (p.x+2.)*9.;
    float end = 1.2 + 1.45*random(floor(u)+.5) + 1.35*(1.-abs(p.x)/1.6);
    float x = (fract(u)-.5)/9.;
    float d = length(vec2(x,p.y-end));
    float glimmer = .78+.22*sin(2.*time+floor(u)*1.84);
    return .24*line(x,.0015,aa)*step(end,p.y) + glimmer*(line(d,.014,aa) + .48*exp(-22.*d));
  }
  void main() {
    vec2 p = bay(world);
    float x = abs(p.x), y = p.y;
    float aa = max(.003,length(fwidth(world))*.6);
    float arch = length(vec2(x,max(y-spring(),0.)));
    float seam = arch - 1.54;
    float top = smoothstep(4.3,7.,y);
    float wave = pleat(p);
    float alignment = dot(normalize(cameraPosition-world),normalize(vec3(-world.x,0.,-world.z)));
    float satin = .60 + .22*sin(wave) + .09*sin(2.*wave-.6) + .075*cos(5.*p.x-y*.6);
    float glow = exp(-.44*y)*(.48+.52*pow(x/2.13,2.));
    vec3 metal = mix(vec3(.56,.38,.19),vec3(1.,.91,.67),.5+.5*sin(y*2.2+p.x*2.8));
    vec3 exterior = mood.x*vec3(.265,.024,.052) + mood.y*vec3(.862,.855,.878) + mood.z*vec3(.095,.063,.11);
    float flute = .5+.5*sin(x*87.);
    vec3 col = exterior * (.78 + .21*flute + .15*glow);
    // Les couches de la voussure, du creux sombre jusqu'au filet de laiton.
    col = mix(col,exterior*(.83+.16*cos(seam*54.)),line(seam-.085,.16,aa));
    metal *= .88 + .18 * cos(7.*alignment + p.y*2. + p.x);
    col = mix(col,metal,(1.-.58*mood.y)*max(line(seam-.018,.012,aa),line(seam-.185,.006,aa)));
    if (seam < 0.) {
      vec3 garance = vec3(.69,.036,.092)*satin + vec3(.33,.028,.05)*glow;
      garance += vec3(.17,.065,.06) * exp(-1.85*abs(y - 2.6 + .52*p.x)) * satin;
      vec3 night = vec3(.17,.075,.16)*satin + vec3(.24,.07,.035)*glow;
      night += vec3(1.,.77,.42)*lights(p,aa);
      col = mood.x*garance + mood.y*glass(p,aa) + mood.z*night;
      col *= .64 + .36*smoothstep(0.,.33,-seam);
    }
    float edge = abs(seam+.04);
    col += vec3(.86,.68,.46) * (exp(-12.*edge)*.23 + line(edge,.013,aa)*.93) * (mood.z+.24*mood.x);
    float foot = smoothstep(0.,.22,y);
    col *= (.55+.45*foot) * (1.-.62*top);
    col = mix(col,metal*.87, max(line(y-.072,.018,aa),line(y-.13,.006,aa)));
    col += vec3(.23,.20,.17)*exp(-7.*abs(y-.20))*(1.-mood.y);
    col *= .89+.11*cos(world.x*.66-world.z*.41);
    col += .012*(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5);
  ` + finish;

const floor = common + `
  uniform vec3 stone;
  uniform float openTape;
  const float rail = ${TAPE.width / 2 + .06};
  const float startZ = ${TAPE.z0};
  const float lengthZ = ${TAPE.length};
  void main() {
    vec2 p = world.xz;
    float r = length(p);
    float aa = max(.001, fwidth(r)*.6);
    vec2 tile = mat2(.8,.6,-.6,.8)*p/1.25;
    float grain = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
    float checker = mod(floor(tile.x)+floor(tile.y),2.);
    vec3 col = stone*(.88+.12*checker + .045*grain);
    vec2 joint = abs(fract(tile)-.5);
    col *= 1.-.09*smoothstep(.496,.5,max(joint.x,joint.y));
    // Projection du reflet sur le cylindre, volontairement floue comme sur de la pierre polie.
    vec3 ray = world-cameraPosition;
    ray /= max(.0001,length(ray.xz));
    float dotP = dot(p,ray.xz);
    float dist = sqrt(max(0.,dotP*dotP+radius*radius-r*r))-dotP;
    vec2 q = bay(world+vec3(ray.x,-ray.y,ray.z)*dist);
    float edge = abs(length(vec2(q.x,max(q.y-spring(),0.)))-1.5);
    float paneLight = 1.-smoothstep(.76,1.72,abs(q.x));
    float soft = .04+.027*abs(q.y);
    float glint = exp(-edge/soft)*min(.85,.12/soft);
    vec3 reflection = mood.x*vec3(.33,.03,.055)*(.44+.20*sin(pleat(q))) + mood.y*vec3(.215,.22,.25)*paneLight;
    reflection += vec3(1.,.72,.43)*glint*(mood.z + .22*mood.x);
    col += reflection*(1.-smoothstep(3.,9.,q.y));
    col += (mood.x*vec3(.21,.075,.085) + mood.z*vec3(.16,.18,.23))*exp(-.17*r*r);
    // Bandes de soleil et ombres des meneaux dans le salon de jour.
    vec2 pane = vec2(mod(p.y+.46*p.x+1.9,3.8)-1.9, p.x-.42*p.y);
    float sun = (1.-smoothstep(1.18,1.52,abs(pane.x))) * (1.-smoothstep(1.6,3.4,abs(pane.y)));
    sun *= smoothstep(.0,.14,abs(mod(pane.x+.36,.72)-.36));
    col += vec3(.15,.135,.125)*sun*mood.y*(.84+.16*sin(.9*time+p.y));
    float rings = max(line(r-1.43,.009,aa),line(r-1.49,.003,aa));
    col = mix(col,vec3(.82,.68,.45),rings*.72*(1.-openTape));
    // Les points lumineux se découvrent au passage du rouleau.
    float z = p.y-startZ, border = abs(abs(p.x)-rail);
    float onTrack = step(0.,z)*step(z,openTape*lengthZ)*openTape;
    float dotDist = length(vec2(border,mod(z,.31)-.155));
    float stitch = line(border,.005,aa)*.46 + line(dotDist,.022,aa) + .4*exp(-25.*dotDist);
    col += vec3(1.,.8,.52)*onTrack*stitch*(.5+.65*mood.z);
    col *= .67+.33*smoothstep(0.,.72,dist);
  ` + finish;

export function createGallery(scene) {
  const mood = MODES.travail.clone(), stone = new Vector3();
  const uniforms = { mood: { value: mood }, stone: { value: stone }, openTape: { value: 0 }, time: { value: 0 } };
  const facade = new Mesh(rotunda(), new ShaderMaterial({ vertexShader, uniforms, fragmentShader: wall, defines: { WALL: 1 } }));
  const base = new Mesh(new PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new ShaderMaterial({ vertexShader, uniforms, fragmentShader: floor }));
  base.position.y = -0.006;
  scene.add(facade, base);
  const tones = Object.keys(MODES).map((key) => new Vector3().setFromColor(new Color(SETS[key].floor).convertLinearToSRGB()));
  let sheet = null;
  return {
    /** Couleur de la pierre au sol, en sRGB. */
    stone,
    /** Image d'une travée du mur, telle qu'on la voit depuis le podium. Sert au rendu réaliste. */
    bay(renderer, width = 1024, height = 2048) {
      sheet ??= new WebGLRenderTarget(width, height, { type: HalfFloatType, generateMipmaps: false, wrapS: RepeatWrapping });
      const flat = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({ vertexShader, uniforms, fragmentShader: wall, defines: { FLAT: 1 } })), eye = new PerspectiveCamera(), before = renderer.getRenderTarget();
      flat.frustumCulled = false; eye.position.set(0, 1.3, 1.5);
      renderer.setRenderTarget(sheet); renderer.render(new Scene().add(flat), eye); renderer.setRenderTarget(before);
      flat.geometry.dispose(); flat.material.dispose();
      return sheet.texture;
    },
    animate(t, elapsed) { uniforms.openTape.value = t; uniforms.time.value = elapsed; },
    transition(name) {
      const start = mood.clone();
      return (t) => {
        mood.lerpVectors(start, MODES[name], t);
        stone.copy(tones[0]).multiplyScalar(mood.x).addScaledVector(tones[1], mood.y).addScaledVector(tones[2], mood.z);
      };
    },
  };
}
