// Le moteur de rendu, partagé par l'entrée du site et par l'atelier : une seule carte graphique sollicitée.
import { NeutralToneMapping, PCFShadowMap, WebGLRenderer } from 'three';

export function createRenderer(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  return renderer;
}
