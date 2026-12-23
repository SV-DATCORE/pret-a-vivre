// Un seul canevas, deux scènes : la visite de la maison à l'accueil, l'atelier pour toutes les étapes.
/** @param {{ renderer: object, home: () => boolean }} options `home` : la visite est-elle à l'affiche ? */
export function createTheatre({ renderer, home }) {
  let entrance = null, studio = null, size = null;
  const front = () => (home() ? entrance : studio);
  const fit = (scene) => { if (size) scene.resize(...size); return scene; };
  return {
    rig: { setInsets: (insets) => { if (insets) studio?.rig.setInsets(insets); } },
    setEntrance(next) { entrance = fit(next); },
    setStudio(next) { studio = fit(next); },
    resize(w, h, ratio) {
      size = [w, h, ratio];
      renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
      [entrance, studio].forEach((scene) => scene?.resize(w, h, ratio));
    },
    advance(dt) { front()?.advance(dt); },
    render() { front()?.render(); },
  };
}
