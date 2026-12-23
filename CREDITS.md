# Crédits et licences

Prêt-à-Vivre appartient à SV DATCORE, tous droits réservés : voir [LICENSE](LICENSE). Cette page énumère les éléments qui ne lui appartiennent pas. Chacun reste sous sa propre licence, et une licence accordée par SV DATCORE ne porte pas sur eux.

## Dans l'application

| Élément | Licence |
| --- | --- |
| [three.js](https://threejs.org) | MIT |
| [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh), arbre des triangles du rendu réaliste | MIT |
| [fflate](https://github.com/101arrowz/fflate) et [meshoptimizer](https://github.com/zeux/meshoptimizer), livrés avec three.js | MIT |
| [OpenEXR](https://openexr.com) et [TinyEXR](https://github.com/syoyo/tinyexr), repris par le lecteur EXR de three.js | BSD-3-Clause |
| [Mediabunny](https://mediabunny.dev), encodage vidéo, non modifié | MPL-2.0 |
| [MediaPipe Face Detection](https://www.npmjs.com/package/@mediapipe/face_detection), copié dans `public/visage/` | Apache-2.0 |
| Polices Bagel Fat One, Graduate et Archivo, via [Fontsource](https://fontsource.org) | OFL-1.1 |
| Police Yellowtail, via Fontsource | Apache-2.0 |
| Polices [Big Shoulders](https://github.com/xotypeco/big_shoulders) et [Playwrite France Traditionnelle](https://github.com/TypeTogether/Playwrite), copiées dans `src/assets/polices/` avec leur licence | OFL-1.1 |

## Mouvements

La marche vient d'une capture réelle (`tools/mocap/82_09.bvh`), recalée dans Blender par `tools/mouvements/` ; les demi-tours, les poses et les danses y sont animés à partir du catalogue de l'atelier. Les « Tendances » partent de cette même marche et enchaînent des poses composées pour l'atelier. Les trois « Danses » et leurs rythmes sont eux aussi des compositions de l'atelier, les sons étant synthétisés dans le navigateur ; aucune vidéo n'a été relevée ni recopiée, aucun son n'a été échantillonné.

> The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

Le fichier BVH provient de [una-dinosauria/cmu-mocap](https://github.com/una-dinosauria/cmu-mocap). Ces données peuvent entrer dans un produit vendu, mais ne se revendent pas telles quelles, même converties : elles sont exclues de toute licence payante de SV DATCORE.

## Outil de fabrication

Les outils de couture (ciseaux, aiguille, dé, bobines, épingles, machine à coudre…) et le panorama de lumière sont modélisés et calculés dans [Blender](https://www.blender.org) par `tools/outils/`. Blender (GPL) sert seulement à produire `src/assets/accessoires.glb` et `src/assets/atelier.exr` ; il n'est pas livré avec l'application.

Les robes et la soie de la visite et le socle sont modélisés par le code de ce dépôt.

## Vêtements

Les vêtements, la ceinture, les chaussures et les tissus de l'atelier sont tracés et cousus par `tools/couture/`, avec la simulation de tissu de [Blender](https://www.blender.org) (GPL, non livré avec l'application). Aucun modèle 3D ni patron n'a été repris. Les mesures et les méthodes s'appuient sur des patrons libres, en particulier [FreeSewing](https://codeberg.org/freesewing/freesewing) et [GarmentCode](https://github.com/maria-korosteleva/GarmentCode), tous deux sous licence MIT. Les sources sont citées dans le rapport [Vêtements réels sur mannequins](reports/V%C3%AAtements%20r%C3%A9els%20sur%20mannequins.md).

Les toiles qui servent à coudre une tenue importée viennent du même atelier. La lecture des dessins et des photos est écrite pour ce projet, sans modèle d'apprentissage ni service extérieur. Les images d'essai (`tests/dessins/`, `src/assets/croquis.svg`) sont tracées ou rendues ici.

## Corps du mannequin

Le corps part de celui de [MakeHuman](http://www.makehumancommunity.org), distribué avec [MPFB2](https://github.com/makehumancommunity/mpfb2) sous licence CC0 1.0. `tools/mannequin/` le compose, le lisse et remplace son visage par une tête d'œuf, dans [Blender](https://www.blender.org) (GPL, non livré avec l'application). Les huit autres silhouettes partent du même corps et d'autres morphologies MakeHuman, sous la même licence CC0 1.0. Les fichiers d'origine et leur licence sont dans `tools/mannequin/makehuman/`.
