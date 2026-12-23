// Studio de lumière : grandes boîtes lumineuses dont le reflet glisse sur la soie.
import { BackSide, Color, Mesh, MeshBasicMaterial, PlaneGeometry, PMREMGenerator, Scene, SphereGeometry } from 'three';

const BOXES = [
  // position, largeur, hauteur, force
  [[0, 7, 1], 7, 3, 9], [[-6, 3.4, 2.5], 1.6, 6, 13], [[6.4, 2.6, -1], 1.1, 6, 8], [[1.5, 3, -7], 6, 1.2, 7], [[3, 5, 6], 2.4, 1.2, 5],
];

export function createLight(renderer, { sky = '#ffffff', ground = '#8a8a8a', power = 1 } = {}) {
  const room = new Scene(), pmrem = new PMREMGenerator(renderer), disposable = [];
  const add = (geo, material) => { const m = new Mesh(geo, material); disposable.push(geo, material); room.add(m); return m; };
  const dome = add(new SphereGeometry(20, 32, 16), new MeshBasicMaterial({ side: BackSide, vertexColors: false, color: sky }));
  dome.material.onBeforeCompile = (s) => {
    s.uniforms.uGround = { value: new Color(ground) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp = normalize(position).y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUp; uniform vec3 uGround;').replace('#include <color_fragment>', 'diffuseColor.rgb = mix(uGround, diffuseColor.rgb, smoothstep(-.35, .5, vUp)) * .34;');
  };
  BOXES.forEach(([at, w, h, force]) => { const m = add(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color('#fff6ee').multiplyScalar(force * power), side: 2 })); m.position.set(...at); m.lookAt(0, 0, 0); });
  const { texture } = pmrem.fromScene(room, 0.025);
  disposable.forEach((d) => d.dispose()); pmrem.dispose();
  return texture;
}
