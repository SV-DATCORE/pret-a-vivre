# Plan de l'atelier haute couture

Une personne importe un dessin ou la photo d'une tenue. L'atelier en tire un patron, le coud sous ses yeux et l'habille sur un mannequin de vitrine sans visage. Elle ajuste ensuite la tenue à la main, la fait défiler et repart avec ses fichiers.

État au 23 décembre 2026 : étapes 0, 1, 3, 4 et 6 faites, étape 2 commencée avec une première robe, étape 7 commencée avec la table lumineuse. Les vêtements, la ceinture et les chaussures sont maintenant fabriqués dans Blender, d'après les mesures du [rapport sur les vêtements réels](Vêtements%20réels%20sur%20mannequins.md).

## Ce que l'atelier sait déjà faire, et ce qui manque

| Sujet | Aujourd'hui | Ce qu'il faut |
|---|---|---|
| Vêtements | 5 hauts, un pantalon, un short et une robe bustier, coupés à plat et cousus dans Blender, puis livrés dans `geometrie.bin` | Jupes, autres robes, vestes, manteaux, combinaisons, fabriqués à la demande |
| Import | Logos, dessins et photos de robes, de hauts et d'ensembles avec pantalon ou short | Jupes seules, vestes, combinaisons, drapés asymétriques |
| Mannequin | Tête lisse, finitions de vitrine, socle | Autres tailles et mensurations |
| Corps | Complet, masqué selon la tenue : la robe montre épaules, bras et jambes | Rien de plus pour l'instant |
| Tissu | Tombé calculé dans Blender, mouvement calculé dans le navigateur, jupe comprise | Tissu qui se heurte à lui-même, couches superposées |

Deux mesures faites sur ce projet orientent le plan :

- **Avant le passage à Blender, le calcul des vêtements était assez rapide pour se faire à la demande.** Tout le corps et les cinq hauts se régénèrent en 8,4 s sur ce PC, à l'octet près. Le calcul est du JavaScript pur, mais le script qui le lance dépend de Node : il faut l'en séparer, et l'essai dans un navigateur reste à faire.
- **Le simulateur actuel sait faire tomber une jupe.** Essai hors de l'application, sur une jupe droite, un demi-cercle et un cercle complet : 12 à 17 plis, 5 à 8 ms par image sur ce PC, aucun point dans le corps. Le corps était immobile et simplifié, et le rappel qui retient le tissu était coupé. Défaut visible : sur le cercle complet, les plis se pincent et semblent se traverser, car le tissu ne se heurte pas encore à lui-même.

## Le principe : un patron, pas une statue

Les générateurs « image vers 3D » (TRELLIS, TripoSR, Hunyuan3D) produisent un bloc figé : ni coutures, ni tombé, ni taille modifiable. Pour un atelier de couture, le dessin doit devenir une **fiche de coupe**, puis un patron, puis un tissu simulé.

```
dessin ou photo → silhouette, repères, couleurs → fiche de coupe → patron → couture → essayage
```

La fiche de coupe est le cœur du système. Elle reste lisible et modifiable :

```json
{
  "piece": "robe",
  "corsage": { "encolure": "coeur", "bretelles": "sans", "ajustement": 0.9 },
  "taille": { "hauteur": "naturelle", "ceinture": false },
  "jupe": { "forme": "demi-cercle", "longueur": "midi", "volants": 0 },
  "manches": null,
  "tissu": { "matiere": "satin", "couleur": "#b3202c", "motif": null },
  "sources": { "encolure": "lu sur l'image", "dos": "supposé" }
}
```

Le champ `sources` compte beaucoup : un dessin de face ne montre pas le dos. L'atelier affiche ce qu'il a supposé et demande une vue de dos si elle existe.

**Les croquis de mode mentent sur les proportions.** Une figurine compte souvent neuf têtes, le mannequin 7,9. Les longueurs sont donc lues par rapport aux repères du corps (épaules, taille, hanches, genoux, sol), jamais en pixels.

## Les étapes

Chaque étape finit par un résultat visible dans l'atelier, testé, avant de passer à la suivante.

### 0. Préparer l'atelier (taille : moyenne) : fait

Rien de visible, mais tout le reste en dépend. L'atelier actuel est construit pour cinq hauts connus d'avance ; une robe y serait aujourd'hui prise pour une manche.

- Sortir la fabrication des formes de `scripts/bake.mjs` vers `src/`, et la faire tourner dans le navigateur, hors du fil principal.
- Patron à plat de taille variable : chaque pièce déclare son nom, sa place et ce qu'elle doit heurter. Aujourd'hui, tout ce qui descend sous 0,81 m environ tombe dans la zone des manches (`src/garment/atlas.js`, `src/garment/garment.js`).
- Un registre de vêtements où le col, le bas et les manches deviennent facultatifs (`src/garment/models.js`, `src/garment/tailoring.js`).
- Le corps se masque selon la tenue portée, au lieu de hauteurs fixes (`src/body/mannequin.js`).

**Fini quand** : les cinq hauts sont identiques à aujourd'hui, captures à l'appui, et l'un d'eux est fabriqué dans le navigateur.

### 1. Le mannequin de vitrine (taille : moyenne) : fait

- Tête ovoïde lisse, sans yeux, bouche, oreilles ni cheveux. Le cou garde sa ligne pour les cols.
- Corps complet et continu, mains calmes et élégantes, lignes de jointure fines aux poignets et à la taille.
- Finitions au choix : blanc mat, noir laqué, ivoire, lin tendu façon buste d'atelier, chrome doux. Elles remplacent « Teint », « Coiffure » et « Boucles d'oreilles ».
- Socle rond en métal avec tige, plusieurs poses de vitrine. Le regard qui suit la caméra disparaît.
- Le défilé reste possible : le même mannequin marche. Le bassin et les cuisses doivent être liés en douceur, sinon le corps se casse à la hanche (`src/body/weights.js`).
- Le corps vient d'un modèle humain libre de droits (MakeHuman), façonné dans Blender (`tools/mannequin/`). Les vêtements et les volumes que le tissu heurte ont été repris dessus.
- Fichiers touchés : `src/body/`, `scripts/bake.mjs`, `src/ui/panels/show.js`, `src/config.js`, `src/state.js`, `src/studio.js`, `src/studio/show.js`, `src/export/model.js`, `src/export/board.js`, `tests/corps.test.js`.

**Fini quand** : aucun trait de visage dans la scène, la fiche designer, la vidéo et le GLB ; les cinq hauts tombent aussi bien qu'avant ; stature et hauteur de tête restent dans les valeurs du [rapport sur les proportions](Proportions%20du%20mannequin%20de%20mode.md).

### 2. La première robe (taille : grande) : commencée

Fait : une robe bustier à coutures princesse et jupe en cercle partiel, dans trois ampleurs (droite, ample, cintrée), cousue dans Blender depuis sa fiche (`tools/couture/robe.py`). Elle se porte à l'arrêt et en marche, avec les motifs, les finitions, les logos, la fiche designer et le GLB.

Reste : la longueur réglable, la jupe droite et le cercle complet, le tissu qui se heurte à lui-même.


Une robe cousue depuis une fiche de coupe écrite à la main, sans image. Si le tombé déçoit, on saura que le problème vient du tissu et non de la lecture du dessin.

- Corsage ajusté et jupe droite, trapèze, demi-cercle ou cercle. Les longueurs du tissu viennent du patron à plat, donc les plis naissent seuls.
- Collision du tissu avec tout le corps, jambes comprises, et avec lui-même.
- Changer la longueur ou l'ampleur recoupe la robe aussitôt.
- Fiche designer, vidéo et GLB acceptent la robe, avec son vrai drapé.

**Fini quand** : quatre robes tombent proprement, à l'arrêt et en marchant, sans pli qui se traverse à l'œil.

### 3. Du dessin à la robe (taille : grande) : fait

**Décision prise** : pas de serveur. Deux robes de base sont cousues dans Blender ; le navigateur choisit la plus proche, la met aux mesures du dessin, la coupe et la teint avec l'image. Rien ne quitte l'appareil.

Fait :

- import par fichier, collage, glisser-déposer ou photo du téléphone, avec la question « tenue ou griffe ? » ;
- détourage automatique d'un dessin ; sur une photo, un toucher par couleur ;
- épingles déplaçables, couleurs et zones à garder ou à retirer, encolure, longueur, ampleur, dos (son dessin, comme le devant, ou uni) ;
- robes, hauts, bustiers, manches, ensembles avec pantalon ou short ;
- comparateur entre le dessin et la 3D ; fiche designer, image, vidéo, GLB et rendu réaliste acceptent la tenue importée.

Contrôlé sur nos propres images : un croquis, trois dessins à plat, un dessin au trait et cinq photos de synthèse. La silhouette cousue recouvre celle du dessin à plus de 90 % sur les quatre formes mesurées par les tests. **Aucun vrai dessin ni vraie photo n'a encore été essayé.**

Limites connues :

- le dos est supposé quand l'image ne le montre pas ;
- drapés, asymétries et jours dans le tissu sont simplifiés, et l'atelier le dit ;
- deux bras collés au corps, de la même couleur que lui, ne se séparent pas du buste ;
- un décor de la même couleur que la tenue, et qui la touche, est à retirer du doigt ;
- la tenue importée ne tient pas dans un lien ; elle se garde dans le carnet de créations, sur l'appareil.

Le texte d'origine de l'étape :


C'est l'étape qui prouve l'idée, sur la seule famille des robes.

**À décider au début de cette étape** : Blender ne tourne pas dans un navigateur, et y coudre une pièce prend plusieurs minutes. La robe importée partira donc de la base cousue la plus proche, que l'atelier ajustera sur place (longueur, ampleur, encolure). Sinon, il faudra un serveur qui coud à la demande.

- Import par fichier, glisser-déposer ou photo du téléphone. PNG, JPG, WebP, SVG, avec les contrôles déjà en place pour les logos. L'atelier demande « logo ou tenue ? », car tout fichier déposé devient aujourd'hui un logo.
- Fond retiré, silhouette extraite, couleurs relevées. Le détourage actuel n'accepte que les fonds unis : il suffit pour un dessin sur papier blanc, pas pour une photo.
- **Repères proposés, corrigés à la main** : la personne déplace des épingles sur son dessin (épaules, taille, ourlet, encolure). Précis, gratuit, et rien ne quitte l'appareil.
- Comparateur : un curseur passe du dessin à la 3D sous le même angle.

**Fini quand** : trois robes de référence (un croquis, un dessin à plat, une photo) sont reconnaissables au premier regard, et leur silhouette recouvre celle du dessin à 90 % ou plus une fois les repères alignés.

### 4. Le vestiaire complet (taille : grande) : fait

Toutes les pièces sont cousues dans Blender (`tools/couture/`), puis chargées une par une, quand on les choisit.

Fait :

- sept jupes : crayon, plissée, à godets, à étages, sirène, asymétrique, à traîne ;
- pantalons cigarette et large, combinaison ;
- quatre hauts : chemisier à col montant et manches ballon, blouse à manches évasées, raglan, bustier baleiné ;
- un blazer à col tailleur et un manteau à col châle, portés par-dessus un haut et un bas, eux-mêmes en mouvement ;
- le bas et la veste ont leur couleur et leur matière ; les pièces se gardent, se partagent par un lien et s'annulent comme le reste.

Vingt tenues de référence (`scripts/tenues.mjs`) au lieu de douze. `scripts/percees.mjs` cherche, sous huit angles, à l'arrêt et en marche, la moindre tache de corps ou de tissu de dessous qui traverse.

Contrôles passés le 23 décembre 2026 :

- les vingt tenues sur les neuf corps, chaussures comptées, à l'arrêt et en marche : rien ne perce, même avec le calcul allégé des appareils lents ;
- `scripts/essayage.mjs`, tous les gestes d'un visiteur : 29 sur 29, sur ordinateur (1440 × 900) et sur téléphone (390 × 844) ;
- image, fiche designer et fichier 3D de quatre tenues, dont deux avec veste ; les trois fichiers 3D passés au validateur glTF n'ont ni erreur ni avertissement ;
- fluidité en marche sur ordinateur, carte graphique intégrée : de 56 à 98 images par seconde quand rien d'autre n'occupe la machine ;
- 743 tests, 95 % des lignes couvertes, construction.

Pas encore vérifié : la fluidité sur un vrai téléphone. Simulé sur ordinateur avec un processeur ralenti, le résultat varie trop pour conclure ; l'atelier allège déjà le calcul du tissu quand l'image ralentit.

Limites connues :

- une veste ne se porte ni sur la blouse ni sur le chemisier, dont les manches sont trop amples, ni sur une robe ou une tenue importée ;
- le manteau ne se porte pas sur une jupe ample ;
- les logos se posent sur le haut, pas sur la veste ;
- les cinq premiers hauts gardent leur col et leurs manches : on change de modèle pour en changer.

Le texte d'origine de l'étape :

- Jupes : crayon, plissée, sirène, à étages, à godets, asymétrique, avec traîne.
- Hauts : bustier, chemisier, manches ballon, évasées, raglan ; cols châle, tailleur, montant.
- Pantalons larges, cigarette, combinaisons.
- Vestes et manteaux par-dessus une autre pièce. L'atelier n'habille aujourd'hui qu'un haut à la fois : porter deux couches est un chantier en soi.
- Les cinq hauts actuels restent et gagnent les mêmes réglages.

**Fini quand** : douze tenues de référence passent les contrôles, toutes poses comprises.

### 5. La lecture automatique du dessin (taille : moyenne, facultative)

Un modèle de vision lit l'image et remplit la fiche de coupe. La personne n'a plus qu'à vérifier.

- Il faut une petite fonction serveur pour garder la clé secrète, avec limite d'appels et contrôle des fichiers.
- **L'image quitte alors l'appareil.** L'atelier promet aujourd'hui le contraire : ce mode sera donc proposé, expliqué et accepté à chaque import, jamais imposé. L'étape 3 continue de marcher sans lui.
- Avec Claude Opus 5.6, l'image coûte au plus 0,02 $ ; compter quelques centimes par dessin avec la réponse (estimation à mesurer). Ce modèle impose une conservation des données de 30 jours, à dire aux clients dont les créations sont confidentielles.

**Fini quand** : sur les douze références, la fiche proposée demande au plus deux corrections en moyenne.

### 6. L'établi de couture (taille : grande) : fait

L'établi est un onglet de l'étape Tenue : Mesures, Versions. Les étoffes ont le leur, Tissus, et les garnitures aussi depuis l'étape 7 : Finitions, avec la griffe. Les étoffes, leur tombé et les garnitures sont faits dans Blender (`tools/couture/`), puis chargés quand on les choisit.

Fait :

- des épingles piquées dans la tenue : on tire l'ourlet, la taille, l'encolure ou la manche sur le mannequin, ou on règle la mesure au curseur et au clavier ; les jupes ont aussi leur ampleur ;
- dix étoffes : soie, satin, velours, crêpe, tulle, dentelle, denim, tweed, cuir, paillettes ; une soie tombe souple, un cuir se tient ;
- votre propre tissu : la photo d'un coupon devient une étoffe qui se répète sans couture visible, à la bonne échelle ; elle reste sur l'appareil ;
- volants, perles, paillettes, nœuds, boutons, fermeture à glissière et surpiqûres ;
- annuler, rétablir, et comparer deux versions en tirant un fil de l'une à l'autre sur le mannequin ;
- la fiche designer, l'image, la vidéo et le fichier 3D suivent les retouches, l'étoffe et les finitions.

Contrôles passés le 23 décembre 2026 :

- vingt-quatre nouvelles tenues de référence, retouchées, taillées dans d'autres étoffes ou garnies, sur les neuf corps, à l'arrêt et en marche, et deux autres sur un seul ; les vingt tenues de l'étape 4 repassées sur trois corps, et toutes les tenues à veste sur les neuf : il ne reste que les liserés et les points cités dans les limites ;
- `scripts/essayage.mjs`, tous les gestes d'un visiteur : 29 sur 29, sur ordinateur (1440 × 900) et au format téléphone (390 × 844) ; `scripts/robustesse.mjs`, les cas difficiles : tout est bon ;
- mesures, finitions, votre tissu et versions essayés à la souris et au clavier, aux deux formats ;
- image, fiche designer et fichier 3D de tenues retouchées ; les fichiers 3D n'ont ni erreur ni avertissement au validateur glTF ;
- fluidité en marche sur ordinateur, carte graphique dédiée : de 63 à 130 images par seconde selon la tenue ; processeur ralenti pour simuler un téléphone : de 20 à 31, comme avant l'établi, donc sous la cible de 30 pour les tenues les plus lourdes ;
- 1 074 tests, 95 % des lignes couvertes, construction.

Pas encore vérifié : le tir des épingles au doigt et la fluidité sur un vrai téléphone.

Limites connues :

- pour quelques tenues superposées et quelques silhouettes, en marche, un liseré du haut apparaît au bas de la veste, ou un point clair au bord d'une fente de manteau ; sous une jupe sirène, un talon peut pointer à travers l'ourlet ;
- une jupe à étages se plisse sur la jambe qui avance ;
- seul le dernier volant d'une jupe à étages change de longueur ;
- l'encolure ne se descend que sur les hauts sans col ;
- un lien partagé ne contient pas la photo de votre tissu : la personne qui l'ouvre voit une couleur proche.

Le texte d'origine de l'étape :

- **Épingles sur la tenue** : tirer l'ourlet, la taille, l'encolure ou la manche directement en 3D.
- **Tissuthèque** : soie, satin, velours, crêpe, tulle, dentelle, denim, tweed, cuir. Chaque matière change le tombé, pas seulement l'aspect.
- **Votre propre tissu** : photographier un coupon pour en faire la matière de la robe.
- **Finitions** : volants, nœuds, boutons, fermetures, surpiqûres, perles et sequins, plus la broderie et les logos existants.
- Annuler, rétablir et comparer deux versions.

### 7. La scène et ce que l'on emporte (taille : moyenne) : fait

Fait, la table lumineuse :

- au premier « Coudre la tenue » d'un dessin ou d'une photo, le dessin se pose sur le verre éclairé, un fil trace les coutures, les ciseaux suivent le trait, le papier devient étoffe, puis les pièces s'envolent, s'enroulent autour du mannequin et se cousent ;
- c'est la vraie tenue qui vole, pas une image : à la dernière seconde, elle est exactement celle que l'on ajuste ensuite ;
- la table, le papier, les plombs et les gestes des ciseaux sont faits dans Blender ;
- la scène dure treize secondes ; on la passe d'un bouton ou avec Échap, on la rejoue avec « Revoir la coupe », et elle ne se joue pas si l'appareil demande moins d'animations ;
- au passage, un défaut ancien corrigé : le bas des manches dessinées n'était pas repris sur le tissu.

Contrôles passés le 23 décembre 2026 :

- scène filmée image par image avec un dessin à plat, un dessin technique, un croquis au trait, un ensemble avec pantalon et une photo sur ordinateur ; dessin à plat et dessin technique au format téléphone, debout, et couché pour le second ;
- `scripts/lumineuse.mjs` : scène jouée en entier, passée, revue, puis dérangée (image exportée, couleur changée, étape changée, annuler et rétablir) ; il n'en reste rien ensuite et le clavier ne se perd pas ;
- les autres parcours repassés : import de dessins (vidéo, photo réaliste et changement de silhouette compris), commandes de la vue 3D, parcours général et essayage ;
- fluidité sur ordinateur : 60 images par seconde du tracé à l'envol, 56 pendant la couture ; processeur ralenti pour simuler un téléphone : 57 pendant le tracé et la coupe, 37 à l'envol, 14 pendant la seconde de couture, contre 19 dans l'atelier avec la même robe, sans la scène ;
- 1 184 tests, 95 % des lignes couvertes, construction.

Pas encore vérifié : la scène sur un vrai téléphone.

Limites connues :

- quand la tenue arrive, l'image s'arrête un instant (0,8 seconde sur ordinateur, deux à trois secondes sur le téléphone simulé) ; c'est pareil sans la table ;
- sur le téléphone simulé, la fin de la scène reste sous la cible de 30 images par seconde, comme l'atelier avec les tenues lourdes ;
- la table taille la tenue vue de face : le dos se découpe d'après la même silhouette.

Fait, le carnet de créations :

- un cahier d'atelier ouvert en plein écran, dont on tourne les pages ; il remplace le vestiaire, et les tenues déjà gardées y ont leur page ;
- chaque création a son portrait, ses tissus, ses notes, le dessin d'où elle vient et jusqu'à 12 versions ; le carnet a 40 pages ;
- on reprend une version, on la compare sur le mannequin, on la partage ; une suppression se défait ;
- les tenues nées d'un dessin ou d'une photo survivent enfin au rechargement, avec leur coupe et leurs réglages : on peut encore les retoucher ;
- Établi > Versions montre les versions de la création en cours : c'est la même page que dans le carnet ;
- le cahier, son fil, ses outils et le mouvement de la page sont faits dans Blender (`tools/outils/carnet.py`) ; rien ne se télécharge avant qu'on l'ouvre.

Contrôles passés le 25 décembre 2026 :

- `scripts/carnet.mjs` : carnet rempli, feuilleté, renommé, annoté, comparé, repris, vidé et remis, rechargé, sur ordinateur et au format téléphone ; robe dessinée retrouvée point pour point après un rechargement ;
- réseau coupé à l'ouverture, navigation privée, espace plein et deux onglets ouverts : rien ne se perd, et le visiteur sait pourquoi ;
- site construit, processeur ralenti quatre fois pour simuler un téléphone, 40 pages : carnet ouvert en 1,4 seconde, 56 images par seconde au premier tour de page, environ 120 ensuite ; mémoire stable après 6 ouvertures ;
- parcours général, essayage et robustesse repassés ;
- 1 347 tests passés, 95 % du code couvert, 100 % des lignes du calcul des pages du carnet.

Pas encore vérifié : le carnet sur un vrai téléphone.

Limites connues :

- le carnet vit dans un seul navigateur : il ne suit pas le visiteur sur un autre appareil, et le navigateur peut l'effacer après une longue absence ;
- une tenue dessinée ne se partage pas par un lien ;
- une page qu'un autre onglet modifie pendant qu'on y écrit garde le texte en cours de frappe, pas celui de l'autre onglet.

Fait, le patron PDF :

- « Patron à coudre », dans l'onglet Style et dans la Collection, donne un PDF à l'échelle 1 des vêtements portés, à la taille du mannequin choisi ;
- chaque pièce a ses marges, ses crans, son droit-fil, son nom et le nombre de fois où la couper ; les coutures qui s'assemblent ont la même longueur ;
- le PDF donne aussi le métrage en 140 et en 110 cm, un plan de coupe, les fournitures et l'ordre de montage ;
- il s'imprime en A4 ou en Lettre, pages à assembler, ou d'une pièce sur un rouleau de 90 cm ; un carré de 10 cm sert à vérifier l'échelle ;
- les tenues nées d'un dessin ont le leur ;
- tout se calcule dans le navigateur, sans bibliothèque ajoutée ; rien ne se télécharge avant qu'on l'ouvre.

Contrôles passés le 25 décembre 2026 :

- `scripts/patron.mjs` : fenêtre ouverte, papiers et vêtements changés, PDF téléchargé et relu, sur ordinateur et au format téléphone ; les six passages de la collection (21 à 45 pages en A4) et une tenue dessinée ;
- pour chaque vêtement, sur plusieurs mannequins : coutures jumelles de même longueur, marges sans croisement, aucune pièce l'une sur l'autre, aucun trait de coupe perdu entre deux pages ;
- PDF relu par un autre lecteur : pages A4 et Lettre à leur vraie taille, sans mise à l'échelle demandée à l'imprimante ;
- processeur ralenti quatre fois pour simuler un téléphone : mesures prises en 1,4 seconde, PDF prêt en 0,3 seconde ;
- 1 534 tests passés, 95 % du code couvert, 100 % des lignes du calcul du patron.

Pas encore vérifié : un patron imprimé pour de vrai et cousu, et le téléchargement sur un vrai téléphone.

Limites connues :

- le patron est indicatif, et le PDF le dit : il est tiré de la tenue en 3D, il faut coudre une toile d'essai ;
- il est à la taille du mannequin, pas aux mesures du visiteur ;
- les poches du pantalon ne sont pas tracées ;
- le dos d'une tenue dessinée est supposé, puisque le dessin ne montre que le devant.

Fait, l'accueil et les textes :

- le seuil dit « Votre création prend vie » : au lever du rideau, la robe paraît en croquis à l'encre, puis la soie la gagne depuis le corsage, en trois secondes et demie ;
- « Coudre mon dessin » est le premier bouton, au seuil, à la dernière halte et dans l'étape Tenue ; il ouvre la table de coupe ;
- « Aller à l'atelier » est visible dès le seuil ;
- la griffe n'est plus une étape : elle rejoint les garnitures et le flocage sous l'onglet Finitions. L'atelier a trois étapes : Tenue, Défilé, Collection ;
- le galon et la poche poitrine passent du Style aux Finitions ;
- sans animation si l'appareil le demande : la robe est tout de suite en soie.

Contrôles passés le 25 décembre 2026 :

- `scripts/accueil.mjs` : croquis, réveil, boutons, haltes et finitions, sur ordinateur, au format téléphone et sans animation ;
- fluidité au lever du rideau, sur ordinateur : 45 images par seconde, contre 47 avant ; processeur ralenti quatre fois pour simuler un téléphone : 44, contre 47 avant ;
- petits téléphones (320 et 360 pixels de large), téléphone couché et tablette : rien ne déborde ;
- les autres parcours repassés : import de dessins, table lumineuse, carnet, patron, essayage, téléchargements, vue 3D, rendu réaliste, robustesse et réseau coupé sur le site construit ;
- 1 551 tests passés, 95 % du code couvert.

Pas encore vérifié : le réveil du seuil sur un vrai téléphone.

### Le chargement allégé

Demandé après l'avis d'un testeur, qui attendait 20 à 30 secondes. Fait le 25 décembre 2026 :

- l'atelier ne télécharge que la tenue à porter ; chaque autre pièce arrive à son premier choix, et le mannequin garde la précédente en attendant ;
- les fichiers 3D sont pliés pour se comprimer mieux, sans rien perdre : 3,5 Mo avant d'ouvrir l'atelier au lieu de 8,4 ;
- un seul vêtement est cousu à l'ouverture, et les matières se préparent sans figer l'écran ;
- le fil du rideau et son pourcentage suivent les octets vraiment reçus ;
- la caméra ne s'allume que si l'on touche son bouton ;
- une fois en ligne chez Vercel, les fichiers déjà reçus ne seront plus redemandés à la visite suivante (`vercel.json`).

Mesuré sur ordinateur, au format téléphone, entre le clic et l'atelier ouvert :

| Conditions | Avant | Après |
|---|---|---|
| Réseau rapide | 3,9 s | 2,1 s |
| Réseau rapide, processeur quatre fois plus lent | 13,4 s | 4,8 s |
| 10 Mbit/s | 10,1 s | 4,4 s |
| 1,6 Mbit/s (3G faible), processeur quatre fois plus lent | 52,9 s | 19,8 s |

Contrôles : tous les parcours repassés, et sept situations de réseau lent ou coupé rejouées dans Chrome. Sur 46 tenues, deux laissent voir le corps sur quelques pixels à la première image de la marche, vues de profil (`longue-veste`, `volant-robe`) : c'était déjà le cas avant.

En ligne depuis le 25 décembre 2026. À la seconde visite, l'atelier s'ouvre en 1,4 s sans rien retélécharger.

### La reprise après coupure

Sur le site en ligne, deux premières visites sur sept n'ont pas abouti depuis une connexion lente ; pour l'une, le réseau avait coupé en plein téléchargement. Fait et publié le même jour :

- un fichier coupé reprend seul, plusieurs fois, là où il en était ou du début quand c'est moins lourd ;
- le rideau le dit (« La connexion a coupé. On renoue le fil… ») et l'atelier ouvre dès que le réseau revient ;
- une pièce choisie sans réseau arrive seule au retour ;
- le code et la mise en page de l'accueil se redemandent aussi ;
- sans réseau pendant une trentaine de secondes, la page propose de recharger.

`scripts/coupures.mjs` rejoue neuf pannes sur le site construit ; toutes passent dans Chrome.

Limites connues : un fichier repris au milieu n'est pas gardé par le navigateur, il se retélécharge à la visite suivante.

Pas encore vérifié : un vrai téléphone sur un vrai réseau faible, et Safari sur iPhone.

### L'ouverture sans le décor

Fait et publié le 25 décembre 2026. Les grands outils de couture (ciseaux, pelote, boîte, machine) pesaient un tiers de ce qu'il fallait attendre. L'atelier ouvre maintenant avec le podium, les bobines et la tenue ; les outils partent dès que la tenue est arrivée, puis se posent un par un quand rien ne se tisse, ne se brode ni ne s'exporte.

Mesuré sur ordinateur, première visite directement sur l'atelier, ligne de 125 Ko/s (1 Mbit/s) partagée par tous les fichiers :

| | En ligne | Sans attendre le décor |
|---|---|---|
| Outils à recevoir avant d'ouvrir | 1 134 Ko | 377 Ko |
| Atelier ouvert (deux mesures) | 29,2 s et 32,1 s | 23,1 s et 24,8 s |

- Les outils sont en place environ six secondes après l'ouverture sur cette ligne ; l'image finale est la même.
- À la seconde visite, ils sont là d'emblée et l'atelier s'ouvre aussi vite qu'avant (1,6 s).
- Processeur quatre fois plus lent : la pose coûte au pire une image de 146 ms.
- Un décor perdu ou abîmé n'empêche pas d'ouvrir ; il se redemande.

Limites connues : une photo exportée avant l'arrivée des outils ne les montre pas ; une sérigraphie lancée dans ces mêmes secondes se joue sans sa raclette.

### La pièce choisie avant le décor

Fait et publié le 25 décembre 2026. Le décor et les gros reliefs partageaient la ligne avec la pièce que le visiteur venait de choisir. Ils voyagent maintenant par morceaux d'une cinquantaine de Ko et s'arrêtent dès qu'une pièce est demandée. S'il ouvre la table lumineuse, qui a besoin du décor, le décor passe avec les pièces.

Mesuré sur ordinateur, ligne de 125 Ko/s (1 Mbit/s), chemise choisie après la robe (quatre fichiers, 570 Ko) :

| | En ligne | Pièce d'abord |
|---|---|---|
| Choisie 8 s après l'ouverture | 8,4 à 9,5 s d'attente | 4,1 à 4,7 s |
| Choisie 1,5 s après l'ouverture | 7,0 à 7,8 s | 5,9 à 6,3 s |
| Les mêmes, processeur quatre fois plus lent | 6,0 à 8,2 s | 6,5 à 8,3 s |
| Décor entier, sans rien choisir | 5,5 s après l'ouverture | 7,3 s |

- L'atelier s'ouvre aussi vite qu'avant, et les outils sont là d'emblée à la seconde visite.
- Sur un appareil lent, rien n'est gagné à ces deux moments-là : au premier le décor est déjà presque passé, au second les reliefs ne sont pas encore partis.
- Ce qui reste d'attente est le poids de la tenue elle-même : 216 Ko pour la chemise, 141 pour le pantalon, 122 pour la popeline, 91 pour les derbys.

Pas encore vérifié : un vrai téléphone sur un vrai réseau faible, et Safari sur iPhone.

## Des idées pour l'atelier idéal

Classées par ce qu'elles apportent, à garder ou à écarter :

1. **Dessiner sur place** : un calque sur la silhouette du mannequin, au doigt ou au stylet, pour qui n'a pas de fichier.
2. **Sur mesure** : taille 34 à 52 ou mesures personnelles, et le mannequin change avec la tenue.
3. **La collection** : trois à cinq mannequins en vitrine, une planche de présentation et un défilé commun.
4. **Chez vous, en taille réelle** : la tenue en réalité augmentée depuis le téléphone.
5. **Les déclinaisons** : quatre couleurs ou matières de la même tenue côte à côte.
6. **La vitrine de saison** : décors de Noël, printemps, mariage, avec lumière et musique.
7. **Le lien de partage** : la fiche de coupe tient dans l'adresse, donc sans serveur ni compte.
8. **Le conseil du chef d'atelier** : signaler une encolure qui ne tiendra pas ou un tissu trop raide pour ce drapé.

## Les outils retenus et écartés

Licences et activité vérifiées sur GitHub et Hugging Face le 22 décembre 2026.

| Outil | Licence | Décision |
|---|---|---|
| [GarmentCode](https://github.com/maria-korosteleva/GarmentCode), patrons paramétriques | MIT | **Retenu.** Porter en JavaScript ses règles de corsage, jupes, godets, étages, manches et cols |
| MediaPipe, séparation des vêtements sur photo (16 Mo) | Apache-2.0 pour le code, modèle à confirmer | **Retenu** pour les photos portées, chargé à la demande |
| [BiRefNet lite](https://huggingface.co/onnx-community/BiRefNet_lite-ONNX), retrait de fond (115 Mo) | MIT | En réserve, trop lourd par défaut |
| [FashionCraft](https://github.com/opopina/fashioncraft), logiciel de patronage | MIT | Référence pour les couches et la couture, non intégré |
| [three-simplecloth](https://github.com/bandinopla/three-simplecloth), tissu sur carte graphique | MIT | En réserve si le téléphone peine |
| Blender 5.3, déjà installé | GPL, outil seulement | **Retenu** pour coudre les vêtements et modeler mannequin, chaussures et ceinture avant la mise en ligne |
| SegFormer « clothes », très répandu | Usage non commercial | **Écarté** |
| RMBG-1.4 | Licence propre à Bria | **Écarté** |
| background-removal-js | AGPL-3.0 | **Écarté** : obligerait à publier le code |
| Hunyuan3D-2 | Exclut l'Union européenne, le Royaume-Uni et la Corée du Sud | **Écarté** |
| Sewformer | Aucune licence | **Écarté** |

## Les risques

| Risque | Niveau | Réponse |
|---|---|---|
| Un dessin ambigu ou très stylisé est mal compris | Élevé | Repères corrigeables, comparateur, champ « supposé » |
| Drapés asymétriques, dentelles ajourées, sculptures : hors de portée d'un patron simple | Élevé | Le dire à l'import et proposer la forme la plus proche |
| Tissu qui se traverse, puis couches superposées | Élevé | Le tissu contre lui-même à l'étape 2, sur une robe seule ; les couches à l'étape 4 |
| Téléphone trop lent | Moyen | Calcul hors du fil principal, maillage allégé |
| Régression sur les cinq hauts | Moyen | Étape 0 séparée, captures avant et après, tests existants conservés |

« N'importe quelle tenue, parfaite du premier coup » n'est pas une promesse tenable. Une tenue des familles couvertes, reconnaissable tout de suite et ajustable en quelques gestes, l'est.

## Les contrôles de qualité

- Proportions mesurées par les tests, comme aujourd'hui.
- Aucun point du corps ne dépasse du tissu de plus de 2 mm, dans toutes les poses.
- Au moins 50 images par seconde sur ordinateur et 30 sur téléphone récent.
- Captures de face, de dos, de profil et de trois quarts pour chaque tenue de référence.
- Couverture de tests de 80 % ou plus sur la logique nouvelle, ajoutée à la liste mesurée dans `vite.config.js`.

Ces seuils sont des cibles : les étapes 2 et 3 diront s'il faut les ajuster.

## Ce qui aiderait dès maintenant

Deux ou trois vrais dessins ou photos de tenues, de préférence avec le dos. Ils deviendraient les premières références, à la place d'exemples inventés.
