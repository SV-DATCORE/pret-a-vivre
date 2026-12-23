# Modèles de vêtements et patrons libres, réutilisables dans Blender pour un site commercial (pantalon en priorité)

Méthode : pages, fiches et fichiers sources lus en ligne le 22/12/2026. Aucun modèle ni archive n'a été téléchargé, ouvert ou vu en 3D. Les qualités de maillage citées viennent donc des fiches (nombre de faces, textures), pas d'un examen visuel. Les licences sont rapportées telles qu'affichées ; ceci n'est pas un avis juridique.

Conventions : « Calcul » = valeur que j'ai calculée à partir de formules publiées. « Non vérifié » = je n'ai pas pu lire la source.

## Quelle est la sélection classée, et quelle référence de pantalon adopter tout de suite ?

### Takeaway
Adopter la combinaison de deux codes sous licence MIT : **FreeSewing Titan/Charlie pour la forme du pantalon** (vrai chino avec genou, pli central, braguette, poches, pince, passants) et **GarmentCode `pants.py` pour la mise en 3D** (panneaux plats devant et derrière la jambe, puis couture et drapé). Pour comparer visuellement un maillage fini, prendre d'abord les pantalons MakeHuman CC0, puis les modèles Sketchfab CC-BY listés ci-dessous.

### Cited Findings

**Classement pour le pantalon**

| Rang | Ressource | Licence, et où elle est écrite | Commercial | Attribution | Format | Usage conseillé |
|---|---|---|---|---|---|---|
| 1 | FreeSewing, dessins Titan (bloc) et Charlie (chino) | MIT, [fichier LICENSE](https://raw.githubusercontent.com/freesewing/freesewing/develop/LICENSE) ; la FAQ répond « oui » à l'usage commercial des patrons, [FAQ](https://freesewing.eu/docs/about/faq/commercial-use/) | Oui | Garder la notice MIT si du code est copié | Code JavaScript qui dessine le patron | Tracé 2D des panneaux et des détails |
| 2 | GarmentCode / pygarment, `pants.py` | MIT, [fichier LICENSE](https://raw.githubusercontent.com/maria-korosteleva/GarmentCode/main/LICENSE) | Oui | Garder la notice MIT si du code est copié | Code Python, patrons décrits en JSON | Placement 3D, ordre des coutures, drapé |
| 3 | MakeHuman pack `pants01` (`toigo_wool_pants`, `cortu_cargo_pants`, `toigo_harem_pants`, `cortu_jeans_shorts`) | CC0, affiché asset par asset sur la [page du pack](https://static.makehumancommunity.org/assets/assetpacks/pants01.html) | Oui | Non | Vêtement MakeHuman/MPFB (Blender), 20 Mo | Maillage réel réutilisable sans contrainte |
| 4 | MakeHuman pack `suits01` (costumes de Margaret Toigo, dont un homme croisé) | CC0, [page du pack](https://static.makehumancommunity.org/assets/assetpacks/suits01.html) | Oui | Non | Idem, 40 Mo | Pantalon habillé porté avec veste |
| 5 | MakeHuman pack `pants02` (`mindfront_male_trousers_1` et `_2`, `elvs_male_trouser`, `punkduck_male_classic_jeans`, `elvs_jeans_straight_leg`) | CC-BY, [page du pack](https://static.makehumancommunity.org/assets/assetpacks/pants02.html) | Oui | Oui | Idem, 125 Mo | Plus de choix de pantalons longs homme |
| 6 | Sketchfab « Real Suit For Ray II Retopo », 13 392 faces | CC Attribution, [fiche](https://sketchfab.com/3d-models/real-suit-for-ray-ii-retopo-3e543b8199f548cf99077c89929888b5) | Oui | Oui | Téléchargeable | Exemple de version légère avec textures cuites depuis une version dense (dit par l'auteur) |
| 7 | Sketchfab « pants », 76 048 faces, étiquette marvelousdesigner | CC Attribution, [fiche](https://sketchfab.com/3d-models/pants-7500ac8741ec421e873eb73373b6f5c6) | Oui | Oui | Téléchargeable, 2 textures | Référence de plis simulés |
| 8 | Sketchfab « Chinos Pants », 11 912 faces, 5 textures | CC Attribution, [fiche](https://sketchfab.com/3d-models/chinos-pants-39292adff0a546f8a2a2f029d3a306f6) | Oui | Oui | Téléchargeable | Chino déjà au budget web ; aucune description, qualité à voir |
| 9 | Sketchfab, sweat, veste et pantalon de travail Style3D, 305 786 faces | CC Attribution, [fiche](https://sketchfab.com/3d-models/sweatshirt-and-jacket-and-workwear-pants-ceabc26ccd8a48ed9dea753c6f7bcd2e) | Oui | Oui | Téléchargeable, 7 textures, 21 matériaux | Référence de tenue professionnelle dense |
| 10 | Dataset of 3D Garments with Sewing Patterns (Zenodo) | CC-BY 4.0, champ « license » de la [fiche Zenodo](https://zenodo.org/records/5267549) | Oui | Oui | Archives lourdes : `pants_straight_sides_1000.zip` 2,1 Go, `wb_pants_straight_1500.zip` 5,4 Go | Couples patron et drapé, si besoin d'exemples |

**Autres pièces, meilleurs candidats trouvés**

| Pièce | Candidat | Licence |
|---|---|---|
| Short | `cortu_jeans_shorts`, [pants01](https://static.makehumancommunity.org/assets/assetpacks/pants01.html) ; GarmentCode avec longueur 0,3 | CC0 ; MIT |
| Chemise | « Realistic Dress Shirt », 139 418 faces, 10 textures, faite sous Marvelous Designer, [fiche](https://sketchfab.com/3d-models/realistic-dress-shirt-8f4a3d4214f04faf9de3995b7ab657c0) ; « (FREE) Shirt », 52 533 faces, [fiche](https://sketchfab.com/3d-models/free-shirt-cdd67020a63d47ea886f612b8d25f39e) | CC-BY |
| T-shirt | `toigo_basic_tucked_t-shirt`, `elvs_crude_t-shirt_male`, [shirts01](https://static.makehumancommunity.org/assets/assetpacks/shirts01.html) | CC0 |
| Polo | `namuhekam_male_polo_shirt`, [shirts01](https://static.makehumancommunity.org/assets/assetpacks/shirts01.html) ; « Realistic Yellow Polo Shirt », 73 618 faces, 4 textures, [fiche](https://sketchfab.com/3d-models/realistic-yellow-polo-shirt-eafdb4b360f04e839df432bf7ed23877) | CC0 ; CC-BY |
| Tunique | `drednicolson_asymmetric_tunic_and_sash`, [shirts03](https://static.makehumancommunity.org/assets/assetpacks/shirts03.html) | CC-BY |
| Robe | pack `dress01` (`toigo_camisole_dress_with_full_skirt`, etc.), [page](https://static.makehumancommunity.org/assets/assetpacks/dress01.html) ; « High Fashion Dress », 22 144 faces, [fiche](https://sketchfab.com/3d-models/high-fashion-dress-0c15bf821a7546e7af4af3567a0efbdc) | CC0 ; CC-BY |
| Chaussures de ville | `mindfront_shoes_oxford_male`, `mindfront_shoes_monk_strap_male`, [shoes02](https://static.makehumancommunity.org/assets/assetpacks/shoes02.html). Ce sont des richelieus et des boucles, pas des derbies | CC-BY |
| Derby | « Stella Chunky Heel Derby Shoes », 359 296 faces, [fiche](https://sketchfab.com/3d-models/8e985ed04ffd4b8bb39f7aa31d79d1d6) (métadonnées de recherche Sketchfab) | CC-BY |
| Baskets | Khronos MaterialsVariantsShoe, glTF, [LICENSE.md](https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/MaterialsVariantsShoe/LICENSE.md), logos et marques exclus de la licence ; « Brown Sneakers », 9 042 faces, 4 textures, [fiche](https://sketchfab.com/3d-models/brown-sneakers-e6c51d2e77d945d1a0efbca530fb4b5b) | CC-BY 4.0 ; CC-BY |
| Ceinture cuir | « leather belt », 7 952 faces, 10 textures, [fiche](https://sketchfab.com/3d-models/leather-belt-8cba1fb2d0b6442cb0b7aa903025676c) | CC-BY |

- La fiche « Clothing_And_Character_Kit 1.0 FBX (CC0) » dit CC0 dans son titre et sa description, mais le champ de licence Sketchfab indique CC Attribution — [Sketchfab](https://sketchfab.com/3d-models/clothing-and-character-kit-10-fbx-cc0-77da31c1350343f9ae2f9ef4cb228b8a)

### Inferences
- Le choix FreeSewing + GarmentCode évite toute dépendance à un maillage tiers : on reprend une méthode, avec les mesures de notre propre mannequin.
- Pour l'asset Clothing_And_Character_Kit, le plus prudent est d'appliquer CC-BY (créditer l'auteur).
- Éviter sur le site les modèles Sketchfab qui reprennent une marque (Nike, New Balance, Coach apparaissent dans les résultats) : la licence du maillage ne donne pas de droit sur la marque.
- Pour le jersey, si le mot désigne la matière : reprendre le T-shirt et changer matière et aisance.

### Gaps
- Aucun modèle n'a été ouvert : aspect, topologie, UV et tenue réelle restent à contrôler avant adoption.
- Nombre de faces des vêtements MakeHuman : non vérifié (les fiches par asset n'ont rien renvoyé).
- Aucun pantalon CC0 n'est sorti de ma recherche Sketchfab (termes : trousers, chino pants, jeans, pants marvelous designer).
- Pas de maillot de sport ni de ceinture CC0 moderne trouvés ; les ceintures CC0 trouvées sont des pièces de musée.

## Comment le pantalon est-il construit dans GarmentCode, et avec quels chiffres ?

### Takeaway
Quatre panneaux plats (devant et derrière, droite et gauche), construits à partir d'une douzaine de mesures du corps, placés à 25 cm devant et 20 cm derrière la jambe, le point d'entrejambe calé à la hauteur réelle de l'entrejambe, puis cousus et drapés. Avec les valeurs par défaut on obtient un short droit et large ; pour un chino il faut allonger et resserrer le bas.

### Cited Findings

Source unique de cette partie, sauf mention contraire : [pants.py](https://raw.githubusercontent.com/maria-korosteleva/GarmentCode/main/assets/garment_programs/pants.py), licence MIT. Unités : centimètres.

**Mesures du corps lues**
- `waist`, `waist_back_width`, `hips`, `hip_back_width`, `hips_line` (hauteur taille-hanches), `crotch_hip_diff` (hauteur hanches-entrejambe), `leg_circ` (tour de cuisse), `hip_inclination`, `bust_points`, `bum_points`, plus deux valeurs dérivées `_waist_level` et `_leg_length` — [pants.py](https://raw.githubusercontent.com/maria-korosteleva/GarmentCode/main/assets/garment_programs/pants.py)
- `_waist_level` = taille du corps − hauteur de tête − `waist_line`. `_leg_length` = `_waist_level` − `hips_line`, donc mesurée depuis la ligne de hanches et non depuis la taille. L'inclinaison de hanche est divisée par deux — [body_params.py](https://raw.githubusercontent.com/maria-korosteleva/GarmentCode/main/assets/bodies/body_params.py)

**Logique d'un panneau, dans l'ordre du tracé**
1. Origine en bas de la couture extérieure. Cette couture monte droit jusqu'à la ligne de hanches (longueur = paramètre × `_leg_length`), puis se courbe vers la taille.
2. L'excédent de tissu à la taille (hanches − taille du panneau) est réparti : d'abord dans la pente de la couture de côté (tangente de l'inclinaison × hauteur de hanche, plafonnée à l'excédent), le reste dans une pince.
3. Le haut est horizontal. La couture centrale descend verticalement sur 55 % de la hauteur de hanche (jusqu'à 0,45 × cette hauteur au-dessus de la ligne de hanches).
4. La courbe d'entrejambe part verticale et arrive horizontale. Elle s'étend vers l'intérieur de la valeur « extension » et finit `crotch_hip_diff` sous la ligne de hanches.
5. L'entrejambe intérieur descend jusqu'au bas, 2 cm en retrait du point d'entrejambe (constante identique devant et derrière, pour que les deux courbes se correspondent).
6. L'évasement décale les deux bords du bas de la même valeur : tour de cuisse × (flare − 1) / 4. Une valeur inférieure à 1 resserre symétriquement.

**Largeur et extension d'entrejambe**
- Extension totale par jambe = (tour de cuisse − hanches/2 + 5 cm d'aisance) × paramètre `width`.
- Extension devant = un quart de la largeur de hanche du panneau devant. Extension derrière = tout le reste.

**Devant et derrière**

| | Devant | Derrière |
|---|---|---|
| Largeur de hanche | (hanches − largeur dos) / 2 | largeur dos / 2 |
| Hauteur de hanche | × 1 | × 1,1 (assise plus haute) |
| Pince | une, à `bust_points`/2 du centre | deux, chacune de la moitié de la largeur, autour de `bum_points`/2 |
| Profondeur de pince | 0,8 × hauteur de hanche | 0,8 × hauteur, et 0,9 de cette valeur pour la petite pince |
| Position en profondeur | z = +25 | z = −20 |

- La couture extérieure derrière est plus longue ; elle est résorbée au montage par un rapport de 1,1 sur la partie haute.

**Montée (rise)**
- La hauteur de hanche est multipliée par `rise` ; le tour de haut est interpolé entre tour de hanches et tour de taille — [base_classes.py](https://raw.githubusercontent.com/maria-korosteleva/GarmentCode/main/assets/garment_programs/base_classes.py)

**Placement et coutures**
- Le pivot de chaque panneau est le point d'entrejambe, placé à 0,5 cm du plan médian et à la hauteur réelle de l'entrejambe du corps. Les panneaux restent plats, ils ne sont pas enroulés autour de la jambe.
- Ordre : extérieur devant-derrière, intérieur devant-derrière pour chaque jambe ; la jambe gauche est le miroir de la droite ; puis entrejambe devant avec devant, et derrière avec derrière. Le haut est exposé en boucle pour recevoir une ceinture.
- Revers éventuel : bande cousue au bas, placée 5 cm dessous. Classes disponibles pour les finitions : `StraightWB`, `FittedWB` (ceintures), `CuffBand`, `CuffSkirt`, `CuffBandSkirt` — [bands.py](https://raw.githubusercontent.com/maria-korosteleva/GarmentCode/main/assets/garment_programs/bands.py)

**Valeurs par défaut et plages** — [default.yaml](https://raw.githubusercontent.com/maria-korosteleva/GarmentCode/main/assets/design_params/default.yaml)

| Paramètre | Défaut | Plage |
|---|---|---|
| length | 0,3 | 0,2 à 0,9 |
| width | 1,0 | 1,0 à 1,5 |
| flare | 1,0 | 0,5 à 1,2 |
| rise | 1,0 | 0,5 à 1 |
| longueur de revers | 0,1 | 0,05 à 0,9 |
| hauteur de ceinture | 0,2 | 0,1 à 1,0 |

**Corps de référence** (cm)

| Mesure | [mean_all](https://raw.githubusercontent.com/maria-korosteleva/GarmentCode/main/assets/bodies/mean_all.yaml) | [mean_male](https://raw.githubusercontent.com/maria-korosteleva/GarmentCode/main/assets/bodies/mean_male.yaml) |
|---|---|---|
| Stature | 171,99 | 178,87 |
| Taille / hanches | 84,3 / 103,5 | 89,0 / 102,9 |
| Taille-hanches (`hips_line`) | 23,5 | 24,5 |
| Hanches-entrejambe | 8,8 | 9,9 |
| Tour de cuisse | 60,2 | 60,0 |

**Réglages de drapé** (simulateur Warp, pas Blender)
- 10 pas sans gravité au départ, au plus 2 400 pas, arrêt quand le tissu est quasi immobile, friction tissu 0,5, friction corps 0,5, épaisseur de collision du corps 0,25, amortissement global 0,25 — [default_sim_props.yaml](https://raw.githubusercontent.com/maria-korosteleva/GarmentCode/main/assets/Sim_props/default_sim_props.yaml)

### Inferences

**Calcul** à partir des formules et du corps `mean_male` (rise 1, width 1, flare 1) :

| Cote | Devant | Derrière |
|---|---|---|
| Largeur hanche du panneau | 24,5 | 27,0 |
| Extension d'entrejambe | 6,1 | 7,4 |
| Largeur à la cuisse | 30,6 | 34,4 |
| Largeur en bas | 28,6 | 32,4 |
| Pinces | 0 | 5,0 au total, soit 2 × 2,5 |

- Le tour de cuisse du pantalon vaut 65,0 cm (corps 60,0 + 5) et le tour de bas 61,0 cm. L'entrejambe est à 78,8 cm du sol.
- Tour de bas selon `flare`, width 1 : 0,8 donne 49 cm ; 0,65 donne 40 cm ; 0,6 donne 37 cm ; 0,5 donne 31 cm.
- Conséquence : laisser flare à 1 donne une jambe très large et droite. Pour un chino d'environ 38 à 40 cm de bas, viser flare 0,62 à 0,65.
- La longueur par défaut (0,3) est un short : environ 27 cm sous la ligne de hanches. À 0,9, le bas est encore à environ 9 cm du sol. Un pantalon qui touche la chaussure demande donc environ 0,96 à 0,98, au-delà de la plage d'échantillonnage. À tester.
- Limites du modèle : pas de genou, pas de pli, pas de braguette, pas de poche, pas de passant. C'est la raison de le compléter par FreeSewing.
- Causes probables d'un pantalon « étrange » que cette logique évite : panneaux enroulés en tube autour de la jambe, courbe d'entrejambe absente ou identique devant et derrière, point d'entrejambe mal placé en hauteur, dos sans hauteur supplémentaire. C'est une hypothèse, je n'ai pas examiné le pantalon du projet.

### Gaps
- Le comportement de Blender avec ces réglages n'est pas testé ; les raideurs de Warp ne se transposent pas telles quelles.

## Quels autres codes de patrons sont réutilisables, et que contiennent-ils ?

### Takeaway
FreeSewing est la meilleure source de patrons : code MIT, usage commercial accepté, et le chino Charlie couvre presque tout ce qui manque à GarmentCode. Les données GarmentCodeData sont en CC-BY 4.0. Seamly2D est un logiciel GPL, utile seulement pour dessiner à la main.

### Cited Findings

**FreeSewing**
- Le dépôt GitHub est archivé ; le projet continue sur Codeberg — [GitHub](https://github.com/freesewing/freesewing), [Codeberg, licence MIT](https://codeberg.org/freesewing/freesewing)
- Charlie est décrit comme un patron de chino ; techniques listées : poche passepoilée, braguette, fermeture, bouton, pince, ourlet, poche dans la couture — [about.json](https://raw.githubusercontent.com/freesewing/freesewing/develop/designs/charlie/about.json)
- Ses pièces comprennent devant, dos, ceinture droite ou courbe, fonds et parementures de poches, passepoil, sous-patte et parementure de braguette, passants — [index.mjs](https://raw.githubusercontent.com/freesewing/freesewing/develop/designs/charlie/src/index.mjs)
- Le dossier des dessins contient notamment titan, charlie, paco, simon, simone, teagan, brian, aaron, sandy, shin, waralee, jaeger, opal, shelly — [liste des dessins](https://github.com/freesewing/freesewing/tree/develop/designs)

**Tracé Titan** (bloc dont Charlie hérite) — [dos](https://raw.githubusercontent.com/freesewing/freesewing/develop/designs/titan/src/back.mjs), [devant](https://raw.githubusercontent.com/freesewing/freesewing/develop/designs/titan/src/front.mjs)
- Le point d'entrejambe est à 1,25 fois le quart de tour de bassin (aisance comprise), devant comme derrière, avant ajustement.
- Le pli est au milieu, à hauteur de cuisse, entre la couture de côté et le point d'entrejambe. **Le genou et le bas sont centrés sur cette ligne.**
- Le genou a sa propre largeur ; en dessous, la jambe descend droit jusqu'au bas.
- La largeur de genou est partagée 57,5 % derrière et 42,5 % devant (valeur de Charlie).
- Les tangentes entre genou et entrejambe font un tiers de la hauteur genou-entrejambe.
- La couture d'entrejambe est ajustée par itérations (15 au plus) jusqu'à correspondre à la longueur mesurée sur le corps, à 1 mm près : rotation du haut du panneau et déplacement du point d'entrejambe.
- Le devant est ensuite ajusté pour que ses coutures intérieure et extérieure aient la même longueur que celles du dos.

**Réglages par défaut de Charlie** — [front.mjs](https://raw.githubusercontent.com/freesewing/freesewing/develop/designs/charlie/src/front.mjs)

| Réglage | Défaut | Plage |
|---|---|---|
| Aisance taille | 1 % | 0 à 5 |
| Aisance bassin | 5 % | 0 à 10 |
| Aisance genou | 15 % | 10 à 30 |
| Hauteur de ceinture | 3 % de la hauteur taille-sol | 1 à 6 |
| Abaissement de l'entrejambe | 2 % | 0 à 15 |
| Allongement | 2 % | −20 à 10 |
| Début de courbe, dos / devant | 85 % / 80 % de la ligne taille-bassin | |
| Angle de courbe, dos / devant | 12° / 25° | |
| Ouverture de poche devant, largeur | 25 % | 15 à 35 |
| Longueur de braguette | 45 % | 30 à 60 |

- Mesures requises : montée totale et montée devant, genou, bassin et bassin dos, taille et taille dos, hauteurs taille-hanches, taille-bassin, taille-cuisse, taille-genou, taille-sol — [front.mjs](https://raw.githubusercontent.com/freesewing/freesewing/develop/designs/charlie/src/front.mjs)
- Au dos, une pince de 2 × 8,66° part du centre de la poche ; la poche est placée sous la ceinture à une distance égale à 24 % de la largeur du haut du panneau, et sa largeur en fait 55 % — [back.mjs](https://raw.githubusercontent.com/freesewing/freesewing/develop/designs/charlie/src/back.mjs)

**Données et autres outils**

| Ressource | Licence et source | Commercial | Attribution |
|---|---|---|---|
| GarmentCodeData v1 et v2 (115 000 exemples annoncés) | CC-BY 4.0, [v1](https://www.research-collection.ethz.ch/entities/researchdata/d9df8fe3-2add-49a2-bb58-21750ca7970c), [v2](https://www.research-collection.ethz.ch/handle/20.500.11850/690432), [projet](https://igl.ethz.ch/projects/GarmentCodeData/) | Oui | Oui |
| Garment-Pattern-Generator (code du jeu de 2021) | MIT, [LICENSE](https://github.com/maria-korosteleva/Garment-Pattern-Generator/blob/master/LICENSE) | Oui | Notice MIT |
| Corps `mean_*` de GarmentCode, issus de GarmentMeasurements | Dépôt d'origine en GPL-3.0, [LICENSE](https://github.com/mbotsch/GarmentMeasurements/blob/main/LICENSE) | À clarifier | À clarifier |
| Corps contenant « smpl » dans GarmentCode | Le [Readme du dossier](https://raw.githubusercontent.com/maria-korosteleva/GarmentCode/main/assets/bodies/Readme.md) les dit CC-BY 4.0, tout en rappelant des restrictions SMPL sur les autres corps | Oui selon ce Readme | Oui |
| Seamly2D | GPL-3.0, [LICENSE](https://github.com/FashionFreedom/Seamly2D/blob/develop/LICENSE) | Usage oui ; redistribution du code sous GPL | Selon la GPL |

### Inferences
- Les deux méthodes se recoupent : extension d'entrejambe d'environ 25 % du quart de bassin devant (GarmentCode et Titan) et 25 à 28 % derrière avant ajustement (calcul).
- La règle la plus utile de Titan pour corriger un pantalon : aligner cuisse, genou et bas sur un même axe de pli, puis égaliser les longueurs de coutures devant et derrière avant le drapé.
- Ne pas importer les corps de GarmentCode : mesurer le mannequin du projet suffit, et la question de licence disparaît.
- Un tracé produit avec nos propres mesures ne devrait pas être soumis à la licence du code, mais toute portion de code reprise doit garder la notice MIT.

### Gaps
- Le texte de licence propre aux dessins et à la documentation FreeSewing (hors code) n'est pas indiqué sur les pages lues ; seule la FAQ confirme l'usage commercial.
- Bibliothèque de patrons Seamly2D ou Valentina sous licence claire : non trouvée, non vérifié.

## Quels maillages 3D ont une licence claire ?

### Takeaway
MakeHuman/MPFB est la source la plus sûre : assets fournis avec MPFB en CC0, packs communautaires séparés en CC0 et CC-BY. Sketchfab offre davantage de réalisme, presque toujours en CC-BY. Éviter CharMorph pour les personnages dérivés de MB-Lab.

### Cited Findings
- MPFB : code en GPLv3, assets fournis (y compris vêtements) en CC0 ; l'équipe ne revendique rien sur les exports et rendus — [LICENSE.md](https://github.com/makehumancommunity/mpfb2/blob/master/LICENSE.md)
- La FAQ MakeHuman résume CC0 comme sans restriction, et CC-BY comme libre à condition de créditer l'auteur — [FAQ des packs](https://static.makehumancommunity.org/assets/assetpacks/faq.html)
- Packs CC0 utiles : Pants 01, Shirts 01, Shoes 01, Suits 01, Dress 01, Skirts 01. Packs CC-BY : Pants 02 et 03, Shirts 02 et 03, Shoes 02 et 03, Dress 02 et 03, Suits 03. Aucune ceinture n'est listée — [liste des packs](https://static.makehumancommunity.org/assets/assetpacks.html)
- Khronos : Corset et SheenCloth en CC0 pour le modèle, [Corset](https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Corset/LICENSE.md), [SheenCloth](https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/SheenCloth/LICENSE.md)
- Blender Studio « Human Base Meshes » : CC0, v1.4.1, 49 Mo ; corps et parties du corps, aucun vêtement mentionné — [page Blender](https://www.blender.org/download/demo-files/), [CG Channel](https://www.cgchannel.com/2023/06/download-blender-studios-free-human-base-meshes)
- Poly Haven : tout en CC0, usage commercial permis, sans attribution — [licence](https://polyhaven.com/license)
- Quaternius « Modular Character Outfits - Fantasy » : CC0, style fantaisie stylisé, fichiers .blend et glTF — [page itch.io](https://quaternius.itch.io/modular-character-outfits-fantasy)
- CharMorph : code GPL-3, mais les personnages MB-Lab et leurs dérivés sont en AGPL-3 — [license.txt](https://github.com/Upliner/CharMorph/blob/master/license.txt)
- Smithsonian : les objets marqués CC0 ne demandent pas d'attribution ; les autres ont des conditions — [FAQ Open Access](https://dashboard.si.edu/openaccess/faq). Exemples de pièces textiles en 3D : [robe](https://3d.si.edu/object/3d/dress-1-piece:a1651b35-7019-4b92-9f98-58351f4aaf57), [dashiki](https://3d.si.edu/es/object/3d/dashiki:490b179a-bbbc-4e0e-af0f-8e3e67864be0)
- Pantalon de Thorsberg : reconstruction à partir du patron d'origine, CC Attribution, 1 610 594 faces, étiquette clo3d — [Sketchfab](https://sketchfab.com/3d-models/the-thorsberg-trousers-3d-reconstruction-ba4e5bc40d0b459fb79662c15c4e6fe7)
- À écarter : pantalon « Artemis », annoncé en CC BY-NC dans les résultats de recherche, donc non commercial — [Sketchfab](https://sketchfab.com/3d-models/pants-artemis-character-clothing-free-f2c833de23b44fcebcb8faa723fbe12d)

### Inferences
- Poly Haven peut servir pour les matières (tissus, cuir), pas pour les vêtements.
- Quaternius n'est pas adapté à une présentation réaliste.
- Sur Sketchfab, la personne qui publie peut se tromper sur ses droits. Garder une capture de la fiche et de la licence le jour de l'adoption.

### Gaps
- Licence exacte des fiches Smithsonian citées : non vérifié, à lire pièce par pièce.
- Liste des tissus Poly Haven : la requête a expiré, non vérifié.

## Les jeux de données de recherche sont-ils utilisables commercialement ?

### Takeaway
Non pour CAPE, BUFF et SIZER, dont les licences l'interdisent expressément. Pour les autres, je n'ai pas pu confirmer : les traiter comme inutilisables tant que la licence n'est pas lue. Les seuls jeux clairement utilisables sont ceux de la section précédente (GarmentCodeData et Zenodo 2021, CC-BY 4.0).

### Cited Findings

| Jeu | Commercial | Source |
|---|---|---|
| CAPE | Non, recherche, enseignement ou art non commerciaux seulement | [Licence](https://cape.is.tue.mpg.de/license.html) |
| BUFF | Non, même formulation | [Licence](https://buff.is.tue.mpg.de/license.html) |
| SIZER | Non, usage commercial interdit | [LICENSE.md](https://github.com/garvita-tiwari/sizer/blob/master/LICENSE.md) |
| CLOTH3D | Non vérifié ; inscription exigée pour télécharger | [Page ChaLearn](https://chalearnlap.cvc.uab.cat/dataset/38/description/) (lue par extrait de recherche) |
| Deep Fashion3D | Non vérifié ; formulaire exigé pour obtenir le mot de passe | [Dépôt](https://github.com/GAP-LAB-CUHK-SZ/deepFashion3D) (extrait de recherche) |
| 4D-DRESS | Non vérifié ; la mention CC BY-SA 4.0 ne porte que sur le site web | [Page projet](https://eth-ait.github.io/4d-dress/) |
| Multi-Garment-Net | Non vérifié ; aucune licence trouvée | |

### Inferences
- Ces jeux n'apportent rien d'indispensable : les vêtements y sont surtout des scans ou des simulations sur corps SMPL, pas des modèles prêts à présenter.

### Gaps
- Termes exacts de CLOTH3D, Deep Fashion3D, 4D-DRESS et Multi-Garment-Net.

## Quels outils libres pour coudre un vêtement dans Blender ?

### Takeaway
Le moteur de tissu de Blender sait déjà coudre : des arêtes sans face relient les bords des panneaux et les rapprochent. L'add-on libre « Seams to Sewing Pattern » (GPL) fait le chemin inverse, d'un maillage vers un patron. Aucun outil libre trouvé n'importe directement les patrons GarmentCode ou FreeSewing.

### Cited Findings
- Blender : les ressorts de couture sont des arêtes supplémentaires n'appartenant à aucune face, qui tirent les sommets les uns vers les autres. Une force maximale de couture règle leur puissance ; l'ancienne page prévient que zéro signifie sans limite et peut rendre la simulation instable quand les bords sont éloignés au départ — [manuel Blender, Cloth Shape](https://docs.blender.org/manual/en/4.1/physics/cloth/settings/shape.html) (lu par extrait de recherche, la page refuse la lecture automatique)
- Seams to Sewing Pattern : GPL-2.0 ou ultérieure selon les métadonnées du [dépôt GitLab](https://gitlab.com/thomaskole/blender-seams-to-sewing-pattern), activité en mai 2026
- Son déroulé : marquer les coutures, déplier, déplier en patron, remailler les pièces, simulation rapide avec couture, export SVG en millimètres — [page de l'auteur](https://thomaskole.nl/s2s/)
- PatternFlat est annoncé sous GPL et vendu sur Superhive, pour Blender 4.2 à 5.2, export PDF et SVG — [documentation](https://superhivemarket.com/products/patternflat-sewing/docs) (extrait de recherche)
- Garment Tool est un add-on tiers documenté — [documentation](https://joseconseco.github.io/GarmentToolDocs)

### Inferences
Chaîne proposée, entièrement scriptable en Python dans Blender :
1. Mesurer le mannequin aux hauteurs taille, bassin, entrejambe, cuisse, genou, cheville.
2. Tracer les panneaux avec les règles de Titan/Charlie, égaliser les longueurs de coutures.
3. Mailler chaque panneau à plat, avec le même nombre de points de part et d'autre de chaque couture. Garder le plan 2D comme UV.
4. Placer devant à +25 cm et derrière à −20 cm, point d'entrejambe à la hauteur du corps, comme GarmentCode.
5. Relier les bords par des arêtes de couture, simuler d'abord sans gravité, puis avec gravité, taille maintenue par un groupe d'épinglage.
6. Souder les bords, appliquer, puis ajouter épaisseur, ceinture, passants, braguette, poches et surpiqûres.

- La GPL d'un add-on porte sur son code, pas sur les maillages obtenus en l'utilisant (interprétation usuelle, non vérifiée pour cet outil).

### Gaps
- Licence et prix de Garment Tool : non vérifié.
- Aucun fichier .blend d'exemple de vêtement cousu avec licence claire n'a été trouvé.
- Compatibilité de Seams to Sewing Pattern avec la version de Blender du projet : non vérifié.

## Qu'ont en commun les bons modèles de vêtements de production ?

### Takeaway
Un maillage dense pour simuler, un maillage léger pour livrer, des UV calquées sur les pièces du patron, une épaisseur réelle visible aux bords, et les surpiqûres portées surtout par la normal map. Je n'ai pas trouvé de norme officielle : les chiffres ci-dessous viennent des fiches de modèles et de forums.

### Cited Findings
- Densité de simulation : sur le forum d'aide de Marvelous Designer, le support juge suffisante une distance entre points de 10 mm en quads ou 5 mm en triangles, et 3 mm trop dense — [forum Marvelous Designer](https://support.marvelousdesigner.com/hc/ko/community/posts/48268975722777/comments/48268975923225) (extrait de recherche)
- Ordres de grandeur relevés sur les fiches :

| Usage | Exemples | Faces |
|---|---|---|
| Léger, temps réel | [pantalon](https://sketchfab.com/3d-models/clothes-pants-c331e2539662492baed49e4c8d2c8190), [chino](https://sketchfab.com/3d-models/chinos-pants-39292adff0a546f8a2a2f029d3a306f6), [costume retopologisé](https://sketchfab.com/3d-models/real-suit-for-ray-ii-retopo-3e543b8199f548cf99077c89929888b5) | 4 914 ; 11 912 ; 13 392 |
| Moyen | [chemise](https://sketchfab.com/3d-models/free-shirt-cdd67020a63d47ea886f612b8d25f39e), [polo](https://sketchfab.com/3d-models/realistic-yellow-polo-shirt-eafdb4b360f04e839df432bf7ed23877), [pantalon simulé](https://sketchfab.com/3d-models/pants-7500ac8741ec421e873eb73373b6f5c6) | 52 533 ; 73 618 ; 76 048 |
| Dense | [chemise habillée](https://sketchfab.com/3d-models/realistic-dress-shirt-8f4a3d4214f04faf9de3995b7ab657c0), [pantalon Ray II](https://sketchfab.com/3d-models/pants-for-ray-ii-demo-e2a2d920d74c48b0a2f0fc850e1e4ea7) | 139 418 ; 305 664 |

- Browzwear propose à l'export l'épaisseur des pièces et les détails (coutures, motifs, garnitures) en géométrie séparée — [aide Browzwear](https://help.browzwear.com/hc/en-us/articles/4921616103577) (extrait de recherche)
- Le flux Browzwear vers Sketchfab utilise extérieur et intérieur du vêtement, textures cuites et une disposition UV par pièce, en GLB — [blog Sketchfab](https://sketchfab.com/blogs/enterprise/?p=6892) (extrait de recherche)
- Chez CLO, un utilisateur signale que la profondeur des surpiqûres disparaît à l'export glTF ; la réponse est de la rendre par une normal map — [forum CLO](https://support.clo3d.com/hc/en-us/community/posts/37882659120281-obj-exportation-issue-for-topstitch-depth) (extrait de recherche)
- Dans GarmentCode, la texture générée marque aussi les coutures, avec une largeur de 0,5 — [default_sim_props.yaml](https://raw.githubusercontent.com/maria-korosteleva/GarmentCode/main/assets/Sim_props/default_sim_props.yaml)

### Inferences
- Budget conseillé pour le site : 10 000 à 20 000 faces par pantalon livré, cuit depuis une version de 75 000 à 300 000 faces.
- Garder en vraie géométrie ce qui se voit de profil : ceinture, passants, ouverture de poche, sous-patte, ourlet replié. Laisser à la normal map le grain et les surpiqûres.
- Garder le pli central dans la forme elle-même, pas seulement dans la texture.

### Gaps
- Les pantalons d'exemple de Marvelous Designer ou CLO n'ont pas été étudiés : pas de description publique précise trouvée.
- Épaisseur de tissu recommandée en millimètres pour l'export web : pas de source fiable trouvée.
