// Le portrait d'une création : le tirage collé dans le carnet, et sa vignette partout ailleurs.
const SIZE = { w: 600, h: 800 }, SMALL = { w: 240, h: 320 }, QUALITY = 0.86, TURN = 0.28;

const sheet = ({ w, h }, source) => { const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }), ctx = canvas.getContext('2d'); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(source, 0, 0, w, h); return canvas; };
const fileOf = (canvas) => new Promise((resolve) => { canvas.toBlob(resolve, 'image/webp', QUALITY); });

/** Photographie la tenue portée en une seule fois : l'écran n'a pas le temps de le montrer. @returns {Promise<{ photo: Blob|null, vignette: Blob|null }>} */
function snap({ renderer, rig, mannequin, studio }) {
  const { w, h } = SIZE, { position, rotation } = mannequin.root, { w: width, h: height } = studio.size(), ratio = renderer.getPixelRatio();
  let print = null;
  // Toujours de face, où que le mannequin soit sur la piste.
  const shot = () => ({ at: [position.x, 0.93, position.z], h: 2.08, w: 1.2, az: rotation.y + TURN, el: 0.04 });
  try {
    rig.film({ w, h, shot }); rig.update(0, position);
    renderer.setPixelRatio(1); renderer.setSize(w, h, false);
    studio.arrange(); studio.render();
    print = sheet(SIZE, renderer.domElement);
  } finally {
    rig.film(null); studio.resize(width, height, ratio); rig.update(0, position); studio.arrange();
  }
  return Promise.all([fileOf(print), fileOf(sheet(SMALL, print))]).then(([photo, vignette]) => ({ photo, vignette }));
}

export async function takePortrait(studio) {
  // Le carnet garde la création, même si son revers est sur la piste.
  const { wardrobe } = studio, tools = { renderer: studio.renderer, rig: studio.rig, mannequin: studio.mannequin, studio }, portrait = () => studio.revers.asCreated(() => snap(tools));
  // Une tenue pas encore cousue, ou un corps qui se charge : la création est enfilée le temps de la photo.
  if (!wardrobe.dressed || studio.recasting) return studio.borrow({}, portrait);
  // Le tissage en cours se termine d'un coup : la photo ne montre pas une tenue à moitié faite.
  wardrobe.settle(); await new Promise((done) => { setTimeout(done, 0); });
  return portrait();
}
