// Album de textures : toutes les images d'une même taille, empilées dans une seule texture que les rayons feuillettent.
import { LinearFilter, Mesh, OrthographicCamera, PlaneGeometry, RepeatWrapping, Scene, ShaderMaterial, UnsignedByteType, WebGLArrayRenderTarget } from 'three';

const copier = () => new ShaderMaterial({
  depthTest: false, depthWrite: false, toneMapped: false, uniforms: { uImage: { value: null }, uCouleur: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  // La racine carrée garde le détail des couleurs sombres sur huit bits.
  fragmentShader: 'uniform sampler2D uImage; uniform float uCouleur; varying vec2 vUv; void main(){ vec4 c = texture2D(uImage, vUv); gl_FragColor = uCouleur > 0.5 ? vec4(sqrt(max(c.rgb, 0.0)), c.a) : c; }',
});

/** @param {{ texture: object, colour: boolean }[]} pages */
export function bind(renderer, pages, size) {
  const target = new WebGLArrayRenderTarget(size, size, Math.max(1, pages.length), { type: UnsignedByteType, depthBuffer: false, generateMipmaps: false, minFilter: LinearFilter, magFilter: LinearFilter });
  target.texture.wrapS = target.texture.wrapT = RepeatWrapping;
  const material = copier(), sheet = new Mesh(new PlaneGeometry(2, 2), material), scene = new Scene().add(sheet), camera = new OrthographicCamera(), before = renderer.getRenderTarget();
  sheet.frustumCulled = false;
  pages.forEach(({ texture, colour }, i) => {
    material.uniforms.uImage.value = texture; material.uniforms.uCouleur.value = colour ? 1 : 0;
    renderer.setRenderTarget(target, i); renderer.render(scene, camera);
  });
  renderer.setRenderTarget(before);
  sheet.geometry.dispose(); material.dispose();
  return target;
}
