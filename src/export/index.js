// Point d'entrée des téléchargements : une tenue (la création ou un exemple) et un format.
import { exportBoard } from './board.js';
import { exportImage, exportLogo, IMAGE } from './image.js';
import { exportModel } from './model.js';
import { saveBlob, slug } from './files.js';
import { exportRender, photoSize } from './rendu.js';
import { exportVideo } from './video.js';

export const FORMATS = {
  fiche: { label: 'Fiche designer', detail: 'Face, dos, détails et palette · PNG', busy: 'Préparation de la fiche designer', run: exportBoard, suffix: 'fiche-designer' },
  image: { label: 'Image', detail: `PNG, ${IMAGE.w} × ${IMAGE.h}`, busy: 'Séance photo en cours', run: exportImage, suffix: 'photo' },
  rendu: { label: 'Photo réaliste', get detail() { const { w, h } = photoSize(); return `PNG, ${w} × ${h}`; }, busy: 'La lumière se calcule', run: exportRender, suffix: 'photo-realiste', cancelable: true },
  video: { label: 'Vidéo', detail: 'MP4 vertical, environ 10 s', busy: 'Tournage de la vidéo', run: exportVideo, suffix: 'defile', cancelable: true },
  modele: { label: 'Modèle 3D', detail: 'GLB animé', busy: 'Assemblage du modèle 3D', run: exportModel, suffix: 'modele-3d' },
  logo: { label: 'Griffe', detail: 'PNG transparent', busy: 'Découpe de la griffe', run: exportLogo, suffix: 'logo' },
};

export async function download({ studio, store, format, look = null, title, options, onProgress, recorder, signal }) {
  const { run, suffix } = FORMATS[format], wanted = { ...store.get(), ...look };
  const { blob, ext } = await studio.borrow(look ?? {}, () => run({ studio, look: wanted, options, onProgress, recorder, signal }));
  const name = `${slug(title)}-${suffix}.${ext}`;
  saveBlob(blob, name);
  return { name, size: blob.size };
}
