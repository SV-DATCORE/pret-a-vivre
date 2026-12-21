// Point d'entrée des téléchargements : une tenue (la création ou un exemple) et un format.
import { exportBoard } from './board.js';
import { exportImage, exportLogo, IMAGE } from './image.js';
import { exportModel } from './model.js';
import { saveBlob, slug } from './files.js';
import { exportVideo, VIDEO } from './video.js';

export const FORMATS = {
  fiche: { label: 'Fiche designer', detail: 'Face, dos, détails et palette · PNG', busy: 'Préparation de la fiche designer', run: exportBoard, suffix: 'fiche-designer' },
  image: { label: 'Image', detail: `PNG, ${IMAGE.w} × ${IMAGE.h}`, busy: 'Séance photo en cours', run: exportImage, suffix: 'photo' },
  video: { label: 'Vidéo', detail: `MP4 vertical, ${Math.round(VIDEO.seconds)} s`, busy: 'Tournage du défilé', run: exportVideo, suffix: 'defile' },
  modele: { label: 'Modèle 3D', detail: 'GLB animé', busy: 'Assemblage du modèle 3D', run: exportModel, suffix: 'modele-3d' },
  logo: { label: 'Logo', detail: 'PNG transparent', busy: 'Découpe du logo', run: exportLogo, suffix: 'logo' },
};

export async function download({ studio, store, format, look = null, title, onProgress, recorder, signal }) {
  const { run, suffix } = FORMATS[format], wanted = { ...store.get(), ...look };
  const { blob, ext } = await studio.borrow(look ?? {}, () => run({ studio, look: wanted, onProgress, recorder, signal }));
  const name = `${slug(title)}-${suffix}.${ext}`;
  saveBlob(blob, name);
  return { name, size: blob.size };
}
