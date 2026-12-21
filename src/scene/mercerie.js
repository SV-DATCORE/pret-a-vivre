// Deux postes de couture à l'échelle du tambour. Les objets fixes de même
// matière sont regroupés, les pièces articulées gardent leur propre pivot.
import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CanvasTexture, CatmullRomCurve3, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group,
  Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, RepeatWrapping,
  Points, ShaderMaterial, Shape, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hexOf } from '../config.js';
import { lerp, smoothstep } from '../core/sdf.js';
import { HOOP } from './hoop.js';
import { RACK } from './rack.js';
import { createRope } from './rope.js';

const PI = Math.PI, TURN = 2 * PI;
const material = (color, metalness = 0, roughness = 0.42) => new MeshStandardMaterial({ color, metalness, roughness });
const block = (w, h, d) => new BoxGeometry(w, h, d);
const disk = (r, h) => new CylinderGeometry(r, r, h, 36);
const ring = (radius, tube) => new TorusGeometry(radius, tube, 8, 40);
const ball = (r) => new SphereGeometry(r, 16, 12);
const cable = (points, r) => new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), 48, r, 6);
function add(parent, geometry, finish, x = 0, y = 0, z = 0) {
  const mesh = new Mesh(geometry, finish);
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function batch(group) {
  const batches = new Map();
  for (const mesh of group.children) {
    if (!mesh.isMesh) continue;
    if (!batches.has(mesh.material)) batches.set(mesh.material, []);
    batches.get(mesh.material).push(mesh);
  }
  for (const [finish, meshes] of batches) {
    if (meshes.length < 2) continue;
    const parts = meshes.map((mesh) => {
      mesh.updateMatrix();
      const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
      return geo.applyMatrix4(mesh.matrix);
    });
    group.remove(...meshes);
    add(group, mergeGeometries(parts), finish).castShadow = meshes.some((m) => m.castShadow);
  }
}

// Velours capitonné, creusé le long des huit coutures.
function cushion(frame, { gold, steel }) {
  const geo = new SphereGeometry(1, 80, 32), pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const angle = Math.atan2(pos.getZ(i), pos.getX(i));
    const seam = Math.pow(Math.cos(4 * angle), 12);
    const r = .36 - seam * .028;
    pos.setXYZ(i, r * pos.getX(i), pos.getY(i) * (.204 - .031 * seam * (1 - pos.getY(i) ** 2) - .038 * pos.getY(i) ** 12), r * pos.getZ(i));
  }
  geo.computeVertexNormals();
  const velvet = new MeshPhysicalMaterial({ color: '#ae1539', sheen: .72, sheenColor: '#ff8692', roughness: .82 });
  add(frame, geo, velvet, 0, .735, .09);
  add(frame, disk(.285, .048), gold, 0, .587, .09);
  add(frame, ball(.034), gold, 0, .91, .09);
  const pearls = ['#faf0d0', '#f3b942', '#7ac5c1', '#ff8e87'].map((c) => material(c, .15, .22));
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4, l = .37 + .09 * Math.sin(i * 4);
    const tip = new Vector3(.41 * Math.cos(a), .81 + l, .09 + .28 * Math.sin(a));
    const stem = tip.clone().sub(new Vector3(0, .71, .09));
    const mid = tip.clone().addScaledVector(stem, -.5);
    add(frame, disk(.005, stem.length()), steel, mid.x, mid.y, mid.z).quaternion.setFromUnitVectors(new Vector3(0, 1, 0), stem.normalize());
    add(frame, ball(.029), pearls[i % 4], tip.x, tip.y, tip.z);
  }
}

function shears(frame, { gold, steel, enamel }) {
  // Les deux branches passent l'une devant l'autre au niveau de la vis.
  const pair = new Group();
  for (const sign of [-1, 1]) {
    const blade = new Shape();
    blade.moveTo(-.036, .025); blade.lineTo(.032, .045); blade.lineTo(.018, -.51);
    blade.quadraticCurveTo(-.03, -.38, -.036, .025);
    const piece = new ExtrudeGeometry(blade, { depth: .014, bevelThickness: .004, bevelSize: .004, bevelSegments: 2 });
    piece.rotateZ(sign * .16);
    add(pair, piece, steel, 0, 0, sign * .012);
    const handle = ring(.099, .021).scale(sign < 0 ? 1.16 : .88, sign < 0 ? 1.52 : 1.08, 1);
    handle.rotateZ(-sign * .26);
    add(pair, handle, gold, sign * .14, .34, -sign * .014);
    add(pair, cable([[0, 0, 0], [sign * .035, .127, 0], [sign * .127, .239, 0]], .023), gold);
  }
  add(pair, disk(.045, .074).rotateX(PI / 2), gold, 0, 0, .009);
  add(pair, block(.045, .009, .003).rotateZ(.57), enamel, 0, 0, .047);
  pair.position.set(-.12, 1.15, .03); pair.rotation.z = .24;
  batch(pair);
  frame.add(pair);
}

// Le fil quitte la grande bobine, fait une boucle et passe dans le chas.
// Ses deux extrémités sont fixes dans les repères de la bobine et de l'aiguille.
function threadLoop(root, props, spool) {
  const needle = props.make('aiguille');
  needle.position.set(.12, .82, -.02);
  needle.scale.setScalar(.92);
  const thread = createRope({ segments: 64, radius: .007, color: '#ffc76d' });
  thread.mesh.material.emissive.set('#ae5b14');
  const eye = new Vector3(), curve = new CatmullRomCurve3([
    new Vector3(-.56,.74,-.16), new Vector3(-.64,1.32,-.21), new Vector3(-.28,1.81,-.28),
    new Vector3(.12,2.01,-.15), new Vector3(.025,2.14,-.1), new Vector3(-.06,1.97,-.05), eye,
  ]);
  root.add(needle, thread.mesh);
  const trace = (t, p) => curve.getPoint(t,p);
  return (time) => {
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

function notions(root, props, palette) {
  const { gold, enamel } = palette, frame = new Group();
  root.add(frame);
  add(frame, disk(.45, .52), enamel, 0, .27, 0).castShadow = true;
  for (const y of [.04, .49, .54]) add(frame, disk(.46, .023), gold, 0, y, 0);
  cushion(frame, palette);
  shears(frame, palette);
  batch(frame);
  const thimble = props.make('de');
  thimble.scale.setScalar(.35); thimble.position.set(.32, 0, .41);
  root.add(thimble);
  const spools = [['corps', -.46, .31, .39], ['second', -.24, .58, .27], ['bas', -.59, -.16, .62]].map(([part, x, z, size]) => {
    const g = props.spool('#fbf0da', size);
    g.position.set(x, 0, z); root.add(g);
    return { part, g, size };
  });
  const strand = cable([[-.46,.38,.45],[-.51,.24,.54],[-.5,.013,.81],[-.06,.009,.96],[.14,.009,.78],[.018,.009,.68],[-.08,.01,.82],[.28,.012,1.06],[.5,.012,.95]], .009);
  add(root, strand, material('#e9b047'));
  return { spools, wind: threadLoop(root, props, spools[2].g) };
}

// Le tissu passe à plat sous le pied, s'arrondit au bord de la table et tombe en plis.
function silk(root) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#27918e'; ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#ebbd74';
  for (const x of [8, 22, 232, 246]) ctx.fillRect(x, 0, 3, 256);
  for (let i = 0; i < 16; i++) ctx.fillRect(126, 16 * i, 4, 10);
  for (const x of [62, 194]) for (const y of [32, 96, 160, 224]) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(PI / 4);
    ctx.strokeStyle = '#82cdc1'; ctx.lineWidth = 2; ctx.strokeRect(-10, -10, 20, 20);
    ctx.fillRect(-3, -3, 6, 6); ctx.restore();
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace; map.wrapT = RepeatWrapping; map.repeat.y = 3.3;
  const cloth = new MeshPhysicalMaterial({ map, side: DoubleSide, roughness: .51, sheen: .7, sheenColor: '#85deda' });
  const geo = new PlaneGeometry(1, 1, 32, 34), { position, uv } = geo.attributes;
  const flutter = position.clone();
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i) - .5, t = 1 - uv.getY(i);
    const drape = smoothstep(.39, .96, t), curl = smoothstep(.38, .5, t);
    const x = u * (.43 + .16 * drape);
    const z = -.28 + Math.min(.6, t * 1.49) + curl * .04 + drape * (.08 + .045 * Math.sin(17*u+3*t));
    const y = .751 - Math.max(0,t-.407) * 1.18 + .027 * drape * Math.cos(10*u+t);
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

function casing() {
  const outline = new Shape();
  outline.moveTo(.12, 0); outline.lineTo(.41, 0);
  outline.bezierCurveTo(.31,.16,.48,.49,.28,.5);
  outline.lineTo(-.303,.5); outline.quadraticCurveTo(-.38,.5,-.38,.4);
  outline.lineTo(-.36,.265); outline.lineTo(-.22,.265);
  outline.bezierCurveTo(-.2,.4,.1,.36,.15,.27);
  outline.quadraticCurveTo(.2,.18,.12,0);
  return new ExtrudeGeometry(outline, { depth: .14, bevelSegments: 3, bevelSize: .018, bevelThickness: .022 });
}

function machine(root, props, palette) {
  const { gold, steel, enamel, wood } = palette, frame = new Group();
  root.add(frame);
  const deck = .74;
  add(frame, block(1.27,.095,.6), wood, 0,.622,0).castShadow = true;
  add(frame, block(1.24,.016,.585), gold, 0,.58,0);
  add(frame, block(1.13,.067,.48), enamel, 0,.705,0);
  add(frame, block(1.14,.01,.49), gold, 0,.72,0);
  for (const x of [-.505,.505]) for (const z of [-.21,.21]) {
    add(frame, new CylinderGeometry(.043,.027,.58,12), gold, x,.29,z);
    add(frame, disk(.054,.045), enamel, x,.023,z);
  }
  add(frame, block(1.045,.058,.048), enamel, 0,.16,-.21);
  add(frame, block(1.045,.012,.051), gold, 0,.17,-.21);
  add(frame, casing(), enamel, 0,deck,-.07).castShadow = true;
  add(frame, block(.72,.012,.006), gold, -.04,1.205,.093);
  add(frame, disk(.063,.014).rotateX(PI/2), gold, .268,1.044,.099);
  add(frame, disk(.046,.017).rotateX(PI/2), enamel, .268,1.044,.11);
  add(frame, disk(.023,.018).rotateX(PI/2), gold, .268,1.044,.12);
  add(frame, block(.17,.018,.18), gold, -.29,1.023,0);
  add(frame, block(.044,.022,.104), steel, -.29,.769,-.01);
  add(frame, disk(.009,.245), steel, -.29,.889,-.044);
  add(frame, disk(.018,.20), gold, .179,1.33,0);
  add(frame, cable([[.14,1.368,.046],[-.214,1.343,.043],[-.33,1.31,.047],[-.347,1.056,.11],[-.29,.806,.042]], .004), material('#ffb64d'));
  const reel = props.spool('#e3613f', .126);
  reel.position.set(.18,1.257,0); frame.add(reel);
  batch(frame);

  const wheel = new Group();
  add(wheel, ring(.167,.021), gold);
  add(wheel, disk(.047,.105).rotateX(PI/2), gold);
  for (let i = 0; i < 3; i++) add(wheel, block(.322,.014,.014).rotateZ(i*PI/3), gold);
  batch(wheel);
  add(frame, disk(.04,.18).rotateZ(PI/2), gold, .4,1.126,0);
  wheel.position.set(.463,1.126,0); wheel.rotation.y = PI / 2;
  root.add(wheel);
  const needle = new Group();
  add(needle, disk(.019,.178), steel, 0,.144,0);
  add(needle, disk(.005,.085), steel, 0,.027,0);
  needle.position.set(-.29,deck,.018); root.add(needle);
  const glow = workLight(root);
  const cloth = silk(root);
  return (time) => {
    const angle = time * 12 + .8 * Math.sin(2.8*time);
    wheel.rotation.x = angle; reel.rotation.y = angle * .18;
    needle.position.y = deck + .046 * (1 - Math.cos(angle));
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
  add(root, disk(.049,.018), new MeshBasicMaterial({ color: '#fff2b7' }), -.29,1.007,.035);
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

export function createHaberdashery(scene, props) {
  const left = new Group(), right = new Group(), room = new Group();
  const palette = {
    gold: material('#e6ac5d', .66, .28), steel: material('#e9f0f8', .77, .23),
    enamel: material('#102b34', .28, .21), wood: material('#975338'),
  };
  const { spools, wind } = notions(left, props, palette), sew = machine(right, props, palette);
  const fibres = floatingFibres(scene);
  left.name = 'Mercerie'; right.name = 'Machine à coudre';
  contact(left); contact(right);
  room.add(left, right); scene.add(room);

  // Les accessoires restent au fond de chaque poste. La piste se dégage au déroulé du ruban.
  function layout(step, open, camera, aspect) {
    const hoop = step === 'accueil' || step === 'logo', rack = step === 'exemples';
    const center = hoop ? HOOP : rack ? RACK : null;
    room.position.set(center?.x ?? 0, 0, center?.z ?? 0);
    const yaw = hoop ? HOOP.turn + (step === 'accueil' ? .1 : -.1) : rack ? -.16 : lerp(PI / 8, 0, open);
    room.rotation.y = yaw;
    const wide = smoothstep(.53, 1.55, aspect);
    const offset = hoop ? 1.51 : rack ? 2.59 : lerp(lerp(1.13, 1.42, wide), 2.26, open);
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
    animate(time) {
      if (left.visible) wind(time);
      if (right.visible) sew(time);
      fibres.value = time;
    },
    setColors(design) {
      for (const { part, g } of spools) g.setColor(hexOf(design[part]));
    },
  };
}
