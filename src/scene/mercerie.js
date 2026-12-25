// Deux postes de couture à l'échelle du tambour. Les outils viennent de Blender ;
// fils, tissu et poussières sont animés ici.
import {
  AdditiveBlending, BufferGeometry, CanvasTexture, CatmullRomCurve3, CylinderGeometry, DoubleSide, Group,
  Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, RepeatWrapping,
  Points, ShaderMaterial, Sprite, SpriteMaterial, SRGBColorSpace, TubeGeometry, Vector3,
} from 'three';
import { hexOf } from '../config.js';
import { clamp, lerp, smoothstep } from '../core/sdf.js';
import { easing } from '../core/tween.js';
import { HOOP } from './hoop.js';
import { look } from './props.js';
import { RACK } from './rack.js';
import { createRope } from './rope.js';

const PI = Math.PI, TURN = 2 * PI;
const THREAD = 'Fil de l’aiguille';
const LANDING = { each: .9, gap: .09, tiny: .001 }; // un outil se pose en `each` secondes, le suivant `gap` secondes après lui
const material = (color, metalness = 0, roughness = 0.42) => new MeshStandardMaterial({ color, metalness, roughness });
const disk = (r, h) => new CylinderGeometry(r, r, h, 36);
const cable = (points, r) => new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), 48, r, 6);
function add(parent, geometry, finish, x = 0, y = 0, z = 0) {
  const mesh = new Mesh(geometry, finish);
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

// Le fil quitte la grande bobine, fait une boucle et passe dans le chas.
// Ses deux extrémités sont fixes dans les repères de la bobine et de l'aiguille.
function threadLoop(root, props, spool) {
  const needle = props.make('aiguille');
  needle.position.set(.12, .82, -.02);
  needle.scale.setScalar(.92);
  const thread = createRope({ segments: 64, radius: .007, color: '#fff1e6' }), SPAN = thread.mesh.geometry.index.count, RIB = SPAN / 64;
  thread.mesh.material.emissive.set('#8a4a44'); thread.mesh.name = THREAD;
  const eye = new Vector3(), curve = new CatmullRomCurve3([
    new Vector3(-.56,.74,-.16), new Vector3(-.64,1.32,-.21), new Vector3(-.28,1.81,-.28),
    new Vector3(.12,2.01,-.15), new Vector3(.025,2.14,-.1), new Vector3(-.06,1.97,-.05), eye,
  ]);
  root.add(needle, thread.mesh);
  const trace = (t, p) => curve.getPoint(t,p);
  return (time, grown) => {
    thread.mesh.geometry.setDrawRange(0, Math.round(grown * SPAN / RIB) * RIB);
    spool.rotation.y = .31 * time;
    needle.rotation.z = -.36 - .085 * Math.sin(1.84*time);
    needle.updateMatrix();
    eye.set(0,.915,0).applyMatrix4(needle.matrix);
    const sway = .105*Math.sin(1.55*time);
    curve.points[1].x = -.64 + .05*Math.sin(1.63*time);
    curve.points[2].y = 1.81 + .068*Math.cos(1.55*time);
    curve.points[3].set(.145+sway, 2.01-sway*.5, -.15);
    curve.points[4].set(.025+sway, 2.17-sway*.6, -.1);
    curve.points[5].set(-.085+sway, 1.97-sway*.3, -.05);
    thread.shape(trace);
  };
}

// Les trois bobines de la tenue, et le brin qui en traîne : le mannequin s'habille de leur fil, elles sont là dès l'ouverture.
function reels(root, props) {
  const spools = [['corps', -.46, .31, .39], ['second', -.24, .58, .27], ['bas', -.59, -.16, .62]].map(([part, x, z, size]) => {
    const g = props.spool('#fbf0da', size);
    g.position.set(x, 0, z); root.add(g);
    return { part, g, size };
  });
  const strand = cable([[-.46,.38,.45],[-.51,.24,.54],[-.5,.013,.81],[-.06,.009,.96],[.14,.009,.78],[.018,.009,.68],[-.08,.01,.82],[.28,.012,1.06],[.5,.012,.95]], .009);
  add(root, strand, material('#fff1e6'));
  return spools;
}

// La table basse : boîte à chapeau, pelote piquée d'épingles, ciseaux plantés, dé, mètre et craies.
function notions(root, props, spools) {
  const box = props.group('boite', 'boite_laiton'), cushion = props.group('pelote_velours', 'pelote_metal', 'pelote_perles');
  cushion.position.z = .09;
  const blades = ['ciseaux_a', 'ciseaux_b'].map((n) => props.make(n)), pair = new Group().add(...blades, props.make('ciseaux_vis'));
  pair.position.set(-.12, 1.15, .03); pair.rotation.z = .24;
  const put = (o, x, y, z, scale, turn = [0, 0, 0]) => { o.position.set(x, y, z); o.scale.setScalar(scale); o.rotation.set(...turn); return o; };
  root.add(
    box, cushion, pair,
    put(props.make('de'), .32, 0, .41, .35),
    put(props.group('boitier', 'boitier_bouton', 'boitier_ruban'), .63, .054, .1, .44, [0, .5, 0]),
    put(props.make('craie_blanche'), .58, 0, .54, .62, [0, .4, 0]), put(props.make('craie_rose'), .645, .021, .6, .62, [0, 1.5, .02]),
    put(props.make('fer'), .84, 0, -.36, .92, [0, -.7, 0]),
    put(props.make('perroquet'), .3, .37, -.47, .82, [.24, .5, -.12]),
  );
  const wind = threadLoop(root, props, spools[2].g);
  return (time, grown) => {
    wind(time, grown);
    // Les lames s'entrouvrent à peine, comme si on venait de les poser.
    const open = .13 + .035 * Math.sin(time * .8);
    blades[0].rotation.z = -open; blades[1].rotation.z = open;
  };
}

// Le tissu passe à plat sous le pied, s'arrondit au bord de la table et tombe en plis.
function silk(root) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
  const ctx = canvas.getContext('2d');
  // Une toile : coton écru, bâti au fil rouge.
  ctx.fillStyle = '#e9e0d0'; ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#c4142b';
  for (const x of [8, 22, 232, 246]) ctx.fillRect(x, 0, 3, 256);
  for (let i = 0; i < 16; i++) ctx.fillRect(126, 16 * i, 4, 10);
  for (const x of [62, 194]) for (const y of [32, 96, 160, 224]) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(PI / 4);
    ctx.strokeStyle = '#cbbda6'; ctx.lineWidth = 2; ctx.strokeRect(-10, -10, 20, 20);
    ctx.fillRect(-3, -3, 6, 6); ctx.restore();
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace; map.wrapT = RepeatWrapping; map.repeat.y = 3.3;
  const cloth = new MeshPhysicalMaterial({ map, side: DoubleSide, roughness: .51, sheen: .7, sheenColor: '#fff6e8' });
  const geo = new PlaneGeometry(1, 1, 32, 34), { position, uv } = geo.attributes;
  const flutter = position.clone();
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i) - .5, t = 1 - uv.getY(i);
    const drape = smoothstep(.39, .96, t), curl = smoothstep(.38, .5, t);
    const x = u * (.43 + .16 * drape);
    const z = -.28 + Math.min(.6, t * 1.49) + curl * .04 + drape * (.08 + .045 * Math.sin(17*u+3*t));
    const y = .766 - Math.max(0,t-.407) * 1.18 + .027 * drape * Math.cos(10*u+t);
    position.setXYZ(i, x, y, z);
    flutter.setXYZ(i, x + .034*drape, y + .015*drape, z + drape * (.07 + .048*Math.cos(16*u-4*t)));
  }
  geo.morphAttributes.position = [flutter]; geo.computeVertexNormals();
  const mesh = add(root, geo, cloth, -.29, 0, 0);
  return (time, angle) => {
    mesh.morphTargetInfluences[0] = .5 + .46 * Math.sin(time * 1.8);
    map.offset.y = (angle - Math.sin(angle)) / (TURN * 16);
  };
}

// Machine à pédale : le volant entraîne l'aiguille, la bobine et l'avance du tissu.
function machine(root, props) {
  const deck = .74, wheel = props.make('machine_volant'), needle = props.make('machine_aiguille'), reel = props.spool('#e3613f', .126);
  root.add(props.make('machine_corps'), props.make('machine_fil', look('fil', { color: '#ffb64d' })), wheel, needle, reel);
  wheel.position.set(.463, 1.126, 0);
  needle.position.set(-.29, deck, 0);
  reel.position.set(.18, 1.215, 0);
  const lay = (name, x, z, turn, lift) => { const o = props.make(name); o.position.set(x, deck + lift, z); o.rotation.set(-Math.PI / 2, 0, turn); o.scale.setScalar(.62); root.add(o); };
  lay('decoud_vite', .3, .235, 1.35, .004); lay('roulette', .06, .262, -1.9, .02);
  const glow = workLight(root), cloth = silk(root);
  return (time) => {
    const angle = time * 12 + .8 * Math.sin(2.8*time);
    wheel.rotation.x = angle; reel.rotation.y = angle * .18;
    needle.position.y = deck + .026 + .046 * (1 - Math.cos(angle));
    glow.material.opacity = .53 + .1 * Math.cos(angle);
    cloth(time, angle);
  };
}

function workLight(root) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
  const ctx = canvas.getContext('2d'), gradient = ctx.createRadialGradient(32,32,0,32,32,32);
  gradient.addColorStop(0, '#fff6c5'); gradient.addColorStop(.27, '#ffd78d88'); gradient.addColorStop(1, '#ffaf4600');
  ctx.fillStyle = gradient; ctx.fillRect(0,0,64,64);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const glow = new Sprite(new SpriteMaterial({ map, depthWrite: false, blending: AdditiveBlending }));
  glow.position.set(-.29,.958,.085); glow.scale.setScalar(.32); root.add(glow);
  add(root, disk(.049,.018), new MeshBasicMaterial({ color: '#fff2b7' }), -.29,.982,.0);
  return glow;
}

// Quelques fibres dans la lumière, en retrait des vêtements.
function floatingFibres(scene) {
  const seeds = Array.from({ length: 210 }, (_, i) => {
    const a = i * 2.39996, radius = 5.2 + (i % 17) * .21;
    return new Vector3(radius*Math.sin(a), .1 + (i*1.635)%4.1, radius*Math.cos(a));
  });
  const time = { value: 0 };
  const motes = new Points(new BufferGeometry().setFromPoints(seeds), new ShaderMaterial({
    uniforms: { time }, transparent: true, blending: AdditiveBlending, depthWrite: false,
    vertexShader: `
      uniform float time;
      varying float opacity;
      void main() {
        float phase = position.x*11.+position.y*7.;
        vec3 p = position + vec3(.21*sin(time*.51+phase),.28*sin(time*.69+phase),.14*cos(time+phase));
        vec4 view = modelViewMatrix*vec4(p,1.);
        gl_Position = projectionMatrix*view;
        gl_PointSize = clamp(44./max(1.,-view.z),2.,6.);
        opacity = (.36+.32*sin(time*1.42+phase))*smoothstep(3.,6.,-view.z);
      }`,
    fragmentShader: `
      varying float opacity;
      void main() {
        float d = length(gl_PointCoord-.5);
        gl_FragColor = vec4(1.,.85,.6,opacity*(1.-smoothstep(0.,.5,d)));
      }`,
  }));
  scene.add(motes);
  return time;
}

function contact(root) {
  const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
  const ctx = c.getContext('2d'), shadow = ctx.createRadialGradient(64,64,0,64,64,64);
  shadow.addColorStop(0,'#000b'); shadow.addColorStop(.57,'#0006'); shadow.addColorStop(1,'#0000');
  ctx.fillStyle = shadow; ctx.fillRect(0,0,128,128);
  const mat = new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, depthWrite: false });
  add(root, new PlaneGeometry(2.08,1.4).rotateX(-PI/2), mat, 0,.001,.07);
}

/**
 * Les deux postes de couture. Les bobines sont là tout de suite ; les autres outils attendent `furnish`, puis `land`.
 * @param {object} scene @param {object} props outils de l'atelier (props.js)
 */
export function createHaberdashery(scene, props) {
  const left = new Group(), right = new Group(), room = new Group(), table = new Group(), bench = new Group(), stations = [table, bench];
  const spools = reels(left, props), fibres = floatingFibres(scene);
  left.name = 'Mercerie'; right.name = 'Machine à coudre'; table.name = 'Outils'; bench.name = 'Établi';
  stations.forEach((s) => { s.visible = false; });
  left.add(table); right.add(bench);
  room.add(left, right); scene.add(room);
  // `since` : début de la pose sur l'horloge de la scène, `null` si la prochaine image doit le donner.
  let wind = null, sew = null, landing = [], since = null, landed = 0;

  /** Pose chaque outil à son tour. @param {number} t secondes depuis le début de la pose, `Infinity` pour tout poser d'un coup */
  function settle(t) {
    landing.forEach(({ o, size }, i) => o.scale.setScalar(Math.max(LANDING.tiny, size * easing.back(clamp((t - i * LANDING.gap) / LANDING.each)))));
    landed = clamp(t / (LANDING.each + landing.length * LANDING.gap));
  }

  // Les accessoires restent au fond de chaque poste. La piste se dégage au déroulé du ruban.
  function layout(step, open, camera, aspect) {
    const hoop = step === 'accueil' || step === 'logo', rack = step === 'exemples';
    const center = hoop ? HOOP : rack ? RACK : null;
    room.position.set(center?.x ?? 0, 0, center?.z ?? 0);
    const yaw = hoop ? HOOP.turn + (step === 'accueil' ? .1 : -.1) : rack ? -.16 : lerp(PI / 8, 0, open);
    room.rotation.y = yaw;
    const wide = smoothstep(.53, 1.55, aspect);
    const offset = hoop ? 1.51 : rack ? 2.72 : lerp(lerp(1.13, 1.42, wide), 2.26, open);
    const depth = hoop ? -2.28 : rack ? -1.35 : lerp(-2.28, -3.38, open);
    const size = hoop ? .69 : rack ? .75 : lerp(lerp(.68, .94, wide), .8, open);
    left.position.set(-offset, 0, depth);
    right.position.set(offset, 0, depth);
    right.rotation.y = .27; left.rotation.y = .19;
    const view = Math.atan2(camera.position.x-room.position.x, camera.position.z-room.position.z) - yaw;
    for (const station of room.children) {
      const behind = -depth*Math.cos(view) - station.position.x*Math.sin(view);
      const scale = size * smoothstep(.04, 1.24, behind);
      station.visible = scale > .001;
      station.scale.setScalar(Math.max(.001,scale));
    }
  }

  return {
    spools, layout,
    /** Place des outils : elle change quand la caméra passe derrière eux. */
    get staging() { return [room.rotation.y, ...room.children.map((s) => s.scale.x), landed].map((v) => v.toFixed(2)).join(' '); },
    /** Installe les grands outils, une fois arrivés, sans les montrer. @returns {Group[]} ce qu'il reste à préparer pour la carte graphique */
    furnish() {
      if (wind) return stations;
      contact(table); wind = notions(table, props, spools); contact(bench); sew = machine(bench, props);
      // Le fil n'est pas un outil : il court de la bobine à l'aiguille, et finit d'arriver avec le dernier.
      landing = [bench, ...table.children.filter((o) => o.name !== THREAD)].map((o) => ({ o, size: o.scale.x }));
      return stations;
    },
    /** Montre les outils. @param {boolean} soft un par un, sous les yeux du visiteur ; sinon d'un coup */
    land(soft) { stations.forEach((s) => { s.visible = true; }); since = null; settle(soft ? 0 : Infinity); },
    /** Finit la pose en cours : une image arrêtée ou exportée ne doit pas la surprendre à mi-chemin. */
    rush() { if (bench.visible) settle(Infinity); },
    animate(time) {
      if (bench.visible && landed < 1) { since ??= time; settle(time - since); }
      if (bench.visible && left.visible) wind(time, landed);
      if (bench.visible && right.visible) sew(time);
      fibres.value = time;
    },
    setColors(design) {
      for (const { part, g } of spools) g.setColor(hexOf(design[part]));
    },
  };
}
