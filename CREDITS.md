# Crédits et licences

## Dans l'application

| Élément | Licence |
| --- | --- |
| [three.js](https://threejs.org) | MIT |
| [Mediabunny](https://mediabunny.dev), encodage vidéo | MPL-2.0 |
| [MediaPipe Face Detection](https://www.npmjs.com/package/@mediapipe/face_detection), copié dans `public/visage/` | Apache-2.0 |
| Polices Bagel Fat One, Graduate et Archivo, via [Fontsource](https://fontsource.org) | OFL-1.1 |
| Police Yellowtail, via Fontsource | Apache-2.0 |

## Mouvements

La marche, le repos et le demi-tour viennent de captures réelles (`tools/mocap/`), recalées dans Blender par `tools/retarget.py`.

> The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

Les fichiers BVH proviennent de [una-dinosauria/cmu-mocap](https://github.com/una-dinosauria/cmu-mocap).

## Outil de fabrication

Les accessoires géants (aiguille, dé, bobines, épingles…) sont modélisés avec [sculta](https://github.com/wrong-nebula/sculta), sous licence GPL-3.0. Il sert seulement à produire `src/assets/accessoires.glb` et n'est pas livré avec l'application.

Le corps, le visage, les coiffures et les vêtements sont modélisés par le code de ce dépôt.
