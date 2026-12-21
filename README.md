# Prêt-à-Vivre

Un atelier en 3D où une entreprise voit son logo prendre vie sur une tenue. Le logo se brode fil par fil, se pose sur l’un des cinq hauts, puis un mannequin défile avec.

Tout se passe dans le navigateur : ni serveur, ni compte, et aucun fichier ne quitte l'appareil.

## Ce que l'on peut faire

- **Logo** : importer un SVG, PNG, JPG ou WebP (8 Mo maximum), ou écrire un nom dans l'une des quatre polices. Il se brode point par point ou s'imprime à la raclette, avec une estimation du nombre de points machine.
- **Tenue** propose une chemise, un T-shirt à col rond, un polo, un maillot de sport et une tunique à col officier. Le mode « Rentré » ajuste le haut sous une ceinture de 32 mm. En mode « Sorti », choisissez un pantalon ou un short dans Style. Le maillot accepte aussi un nom et un numéro. Le logo se pose au cœur, sur le torse, dans le dos, sur chaque manche et sur les deux pointes du col de la chemise ou du polo, ou n'importe où d'un clic. On règle sa taille en centimètres, son inclinaison et sa position, jusqu'à six logos par tenue.
- **Style** permet de comparer trois coupes, trois matières par modèle et trois finitions. La pose d’essayage écarte les bras à 20° pour dégager les manches et la taille. Le [rapport sur les proportions](reports/Proportions%20du%20mannequin%20de%20mode.md) explique les choix du studio. Le [comparatif des coupes](reports/Coupes%20et%20tenues%20professionnelles.md) rassemble les références de confection et les conseils d’essayage.
- **Défilé** propose quatre mouvements dont la pose Catalogue, trois décors, cinq teints, quatre coiffures et des boucles d’oreilles facultatives. L'effet fenêtre déplace la perspective avec la souris, l'inclinaison du téléphone ou la tête, suivie par la caméra.
- **Exemples** : cinq tenues prêtes à essayer sur un portant.
- **Téléchargements** propose une fiche designer (PNG de 2000 × 2500 pixels), une image PNG (2160 × 2700), un clip MP4 vertical, un modèle 3D animé GLB et un logo PNG transparent. La fiche regroupe les vues orthographiques, deux détails, la palette et les marquages. Les dimensions restent indicatives.

## Lancer le projet

Il faut Node.js 22.12 ou plus récent.

```bash
npm install
npm run dev
```

L'atelier s'ouvre sur <http://localhost:5199>.

| Commande | Rôle |
| --- | --- |
| `npm run build` | Construit la version à mettre en ligne dans `dist/` |
| `npm run preview` | Sert cette version sur le port 5198 |
| `npm test` | Lance les tests et mesure la couverture |
| `npm run bake` | Recalcule le corps et les vêtements (`src/assets/geometrie.bin`) |

`dist/` est un site statique : n'importe quel hébergeur convient. La caméra et l'inclinaison du téléphone demandent une adresse en HTTPS.

## Se repérer dans le code

| Dossier | Contenu |
| --- | --- |
| `src/config.js` | Nom de l'application, fils, décors, polices et exemples |
| `src/state.js` | État immuable et actions |
| `src/body/` | Squelette, proportions, visage, formes du corps et mouvements |
| `src/garment/` | Patron, emplacements des logos, matière et simulation du tissu |
| `src/logo/` | Lecture du fichier, réduction des couleurs, programme de broderie |
| `src/scene/` | Caméra, tambour, portant, podium et accessoires |
| `src/studio/` | Pose du logo à la souris ou au doigt, garde-robe, défilé |
| `src/export/` | Image, vidéo et modèle 3D |
| `src/ui/` | Panneaux, sons et effet fenêtre |
| `scripts/` | Génération de la géométrie et parcours de contrôle dans Chrome |
| `tools/` | Accessoires décrits pour sculta et recalage des mouvements dans Blender |

Pour changer le nom, modifiez `NAME` dans `src/config.js`. Deux endroits le répètent : le nom du paquet npm et le titre de ce fichier.

### Parcours de contrôle

Ces scripts pilotent le Chrome installé, serveur de développement lancé. Le premier argument est le dossier des captures.

```bash
node scripts/parcours.mjs captures
node scripts/parcours.mjs captures 390 844
node scripts/placement.mjs captures
node scripts/telecharge.mjs captures
node scripts/robustesse.mjs
```

Les tests unitaires couvrent la logique (patron, logos, tissu, mouvements, broderie). Le rendu et les fichiers exportés se vérifient avec ces parcours.

## Crédits

Voir [CREDITS.md](CREDITS.md).

Powered by [SV DATCORE](https://svdatcore.com)
