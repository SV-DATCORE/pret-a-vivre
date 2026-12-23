# Patrons à plat et mesures de vêtements finis, appliqués au corps de 181 cm

**Conventions de lecture**
- Toutes les valeurs sont en cm, sans valeur de couture, sauf mention contraire.
- `[lu]` : page ouverte et lue. `[extrait]` : chiffre vu seulement dans un résultat de recherche, page non ouverte (fiabilité moindre).
- `INFÉRENCE` : calcul ou choix de l'auteur de ces notes, sans source directe.
- H = tour de hanches, W = tour de taille, B = tour de poitrine du corps.
- Ces notes complètent `reports/Coupes et tenues professionnelles.md` ; les fiches Stanley/Stella, KooGa, Seidensticker, Assembly Line et la ceinture de 32 mm n'y sont pas répétées.

**Trois points à retenir avant de coder**
1. Le corps a une enfourchure totale très courte : 19,0 + 20,2 = 39,2 cm. Un tracé classique, avec milieu dos incliné à 11° et rehaussé de 3 cm, donne 46,6 cm (calcul), soit 7 cm de trop. Ce surplus se loge en plis sous les fesses. C'est le premier suspect pour des pantalons « étranges ».
2. Le bassin est presque cylindrique entre 101,7 et 95 cm de hauteur (87 → 88,2). La couture de côté doit donc être presque droite à cet endroit. Une courbe de hanche standard y crée une bosse.
3. La ceinture est au contraire très conique (82 en haut, 87 en bas, sur 3,2 cm). Une bande droite bâille ou remonte : il faut une ceinture en arc.

## Pantalon : ordre de construction et formules

### Takeaway
Les quatre méthodes publiées sont proches : bassin dos plus large que le devant de 1 à 2 cm par quart (sauf Bunka, qui fait l'inverse), fourche avant de 5 à 7 % de H, fourche arrière de 9 à 13 % de H, dos plus large de 2 à 5 cm au genou et de 2 à 4 cm au bas. FreeSewing ajoute l'étape utile en simulation : corriger ensuite le patron jusqu'à ce que la longueur d'enfourchure égale celle du corps.

### Cited Findings

**Comparaison Aldrich / Armstrong / Bunka / ESMOD**, essayée sur un corps H 101,9 et W 75,9 [lu] — [JTEFT, étude comparative](https://medcraveonline.com/JTEFT/a-comparative-study-of-trouser-pattern-making-methods.html)

| Méthode | Hanche devant | Hanche dos | Taille devant (pinces incluses) | Taille dos (pinces incluses) | Fourche avant | Fourche arrière | Baisse du point de fourche dos |
|---|---|---|---|---|---:|---:|---:|
| Aldrich | H/4 + 0,5 | H/4 + 1,5 | W/4 + 2,25 | W/4 + 4,25 | 6,8 | 12,8 | 0,5 |
| Armstrong | ½ arc avant + 5,71 (chiffre douteux) | ½ arc arrière + 0,63 | W/4 + 3,17 | W/4 + 5,71 | 6,4 | 13,2 | 0 |
| Bunka | H/4 + 2 | H/4 + 0,5 | (W+1)/4 + 2 | (W+1)/4 − 2 (signe douteux) | 5,3 | 11,2 | 0,6 (ou 1,2) |
| ESMOD | (H+2)/4 | devant + 1,5 | (W+2)/4 | devant + 1 | 4,8 | 9,3 | 1 |

- Les en-têtes du tableau d'enfourchure de cette étude sont ambigus. L'attribution fourche avant / fourche arrière / baisse est confirmée par le recalcul donné en Inferences.
- Aisance totale aux hanches : 2,0 cm chez Aldrich, 6,34 cm chez Armstrong — [même étude](https://medcraveonline.com/JTEFT/a-comparative-study-of-trouser-pattern-making-methods.html)
- Aisance d'enfourchure : 2 à 3 cm ajoutés pour le mouvement — [même étude](https://medcraveonline.com/JTEFT/a-comparative-study-of-trouser-pattern-making-methods.html)

| Méthode | Genou devant / dos (à plat) | Bas devant / dos (à plat) | Tour du bas (calcul) |
|---|---|---|---:|
| Aldrich | 25 / 27 | 21,7 / 23,7 | 45,4 |
| Armstrong | 25,4 / 30,5 | 20,3 / 22,8 | 43,1 |
| Bunka | 30 / 33 | 25,9 / 28,9 | 54,8 |
| ESMOD | 24 / 28 | 22 / 26 | 48,0 |

- Pinces, nombre devant/dos, puis profondeur et longueur — [même étude](https://medcraveonline.com/JTEFT/a-comparative-study-of-trouser-pattern-making-methods.html) :
  - Bunka : 1/1, 2,7 × 9 devant et 3,1 × 10 dos, pince dos au milieu de la taille dos.
  - ESMOD : 1/1, 2,4 × 9 devant et 2,4 × 10 dos, pince dos au milieu.
  - Aldrich : pince devant de 2 × 10 sur le pli, total dos de 4 avec longueurs 12 et 10, au tiers de la taille dos.
- Le jugement des experts place Aldrich premier au dos (3,86/5) et Armstrong premier devant (3,72/5). Le défaut commun relevé est un excès d'aisance sur la couture de côté, au niveau du bassin, qui fait des plis — [même étude](https://medcraveonline.com/JTEFT/a-comparative-study-of-trouser-pattern-making-methods.html)

**FreeSewing Titan, bloc de pantalon** — [back.mjs](https://codeberg.org/freesewing/freesewing/raw/branch/develop/designs/titan/src/back.mjs) et [front.mjs](https://codeberg.org/freesewing/freesewing/raw/branch/develop/designs/titan/src/front.mjs) [lus]. Ordre de construction :
1. Ligne de hanche : x = arc de hanche (avant ou arrière) × (1 + aisance de 2 %).
2. Point de fourche : x = 1,25 × cette largeur ; y = hauteur taille-cuisse × (1 + 2 %).
3. Pli (droit-fil) : à 45 % du segment couture de côté → point de fourche, puis vertical jusqu'au genou et au sol.
4. Genou total = tour de genou × (1 + 6 %) ; si la jambe n'est pas ajustée, on prend le plus grand entre cette valeur et le demi-tour de hanche avant. Répartition 57,5 % dos et 42,5 % devant. Genou et bas sont **symétriques autour du pli**.
5. Tangentes d'entrejambe et de côté : verticales au genou, longueur = 1/3 de la hauteur fourche-genou.
6. Répartition taille : 60 % de l'écart hanche-taille d'un côté, le reste de l'autre.
7. Enfourchure dos : droite sur 85 % de la distance taille → hanche, puis courbe (tension 65 %, tangente au point de fourche tournée de 12°). Devant : droite sur 80 %, tension 80 %, tangente tournée de 25°.
8. **Ajustement itératif** : tant que la longueur d'enfourchure diffère de la mesure du corps, la taille pivote autour du point de côté-hanche de delta/15 et la fourche se décale de delta/5 ; 15 passes au plus, arrêt sous 1 mm.
9. Le devant est ensuite ajusté pour que côté et entrejambe aient les mêmes longueurs que le dos, à 1 mm près.

**FreeSewing Charlie, chino coupé** — [options](https://freesewing.eu/docs/designs/charlie/options/) [lu] : aisance taille 1 %, hanches 5 %, genou 15 % (10 à 30), pli à 50 %, équilibre 57,5 % dos, baisse de fourche 2 %.

**Tracé tailleur féminin W 66 / H 94** [lu, converti de pouces] — [Ladies Clothing Technology Digest](https://sites.google.com/site/ladiesclothingtechnologydigest/11-trousers-draft)
- Échelle = H/2. Fourche avant = échelle/6 + 1,3 (couture comprise) = 9,1.
- Pli à échelle/6 (7,8) de la ligne de milieu devant.
- Genou à mi-distance fourche-bas, relevé de 5 cm.
- Dos : milieu dos rehaussé de 2,5 ; pince dos de 3,8 sur 15 de long ; largeur de hanche totale = H/2 + 5 ; supplément de fourche dos 5 ; dos plus large que le devant de 2,5 de chaque côté du bas (coutures comprises).

**Müller & Sohn, inclinaison du milieu dos** [lu] — [Fitting Errors, longueur excessive](https://www.muellerundsohn.com/en/?p=3920)
- La ligne dos part du point situé à **1/4 de la largeur dos** depuis le pli, sur la ligne de fesses, et vise un point placé 3 à 5 cm au-dessus de la taille sur la couture de côté du devant. Un point plus haut donne une couture plus droite.
- Plus la couture est inclinée, plus la zone des fesses est longue.

**Vêtements réels**
- Pantalon droit, FR 36 : bas 24 à plat, montant 26, entrejambe 80, côté 105 [extrait] — [Yoox](https://www.yoox.com/hk/30467255VM/item)
- Entrejambe EU 36 : 75,8 (fuselé) et 77,6 (laine droit) [extrait] — [COS](https://www.cos.com/en-ch/product/cotton-twill-tapered-trousers-beige-1316492001)
- Fiche industrielle pédagogique femme : ½ bassin 47,8 ; enfourchure devant 19,2 ; enfourchure dos 30,5 ; entrejambe 74,4 ; tolérances ±3 à ±5 mm [extrait, PDF non ouvert] — [Eduscol](https://sti.eduscol.education.fr/sites/eduscol.education.fr.sti/files/ressources/pedagogiques/209/209-4.4-dossier-technique-dindustrialisation-corrige.pdf)

### Inferences
- **Formules de fourche reconstituées.** Je les cite de mémoire pour Aldrich, puis je les vérifie sur les chiffres publiés :
  - Aldrich : avant = H/16 + 0,5 ; arrière = avant + ½ avant + ¼ × (H/12 + 1,5). Pour H = 101,9, le calcul donne 6,87 et 12,80, contre 6,8 et 12,8 publiés.
  - Armstrong : avant = H/16 (6,37 calculé, 6,4 publié) ; arrière ≈ H/8 (12,7 calculé, 13,2 publié).
  - Pour H = 88,2 : Aldrich 6,0 / 11,2 ; Armstrong 5,5 / 11,0 ; Bunka proportionnel 4,6 / 9,7 ; ESMOD 4,2 / 8,0.
- **Profondeur d'enfourchure de ce corps.** Avec 14,2 cm de hauteur entre le haut de ceinture et le point de fourche, et un U en demi-cercle, 39,2 = 28,4 + 0,571 × D, donc D ≈ 18,9 cm. Il faut une somme des fourches d'environ 14,5 (fuselé) à 17 cm (large), 16 pour un droit. La réduire à 11 cm donne une enfourchure de 37,8 cm, plus courte que le corps : le tissu entre dans la raie et tire.
- **Longueur cible** : 39,2 + 2 à 3 = 41,2 à 42,2 cm pour un pantalon droit, ceinture comprise. Fuselé : + 1 à 1,5. Large : + 4 à 5.
- **Place du pli.** L'axe de jambe est à 9,7 cm du plan médian, donc le pli devant doit être à 9,4–9,7 cm du milieu devant. Aldrich donnerait H/12 + 1,5 = 8,85.
- **Hanche de calcul.** Prendre H = 88,2 à 95 cm de hauteur, mais avec 5 à 6 cm d'aisance, car l'enveloppe des cuisses atteint 97,1 cm à 90 cm de hauteur. L'aisance de 2 cm d'Aldrich est trop faible ici. Les 94 cm finis retenus sont proches des 95,6 de la fiche Eduscol.
- **Entrejambe dos** : 0 à 0,5 cm plus court que le devant, à détendre au fer dans la moitié haute. En simulation, 0,3 cm d'écart réparti entre fourche et genou suffit ; genou et bas doivent rester crantés exactement.

**Largeurs finies proposées pour ce corps (INFÉRENCE, à partir des plages ci-dessus)**

| Point | Corps | Fuselé | **Droit** | Large |
|---|---:|---:|---:|---:|
| Bassin fini, à 95 cm | 88,2 | 92 (+3,8) | **94 (+5,8)** | 100 (+11,8) |
| Baisse de fourche sous 90,7 | 0 | 0,5 | **0,8** | 1,5 |
| Fourche avant / arrière | – | 5,2 / 9,4 | **5,6 / 10,4** | 6,0 / 11,0 |
| Cuisse à 87,2 cm, tour | 46,9 | 58,4 | **61,5** | 66,5 |
| Cuisse à 80 cm, tour | ≈ 43,8 | 53,7 | **57,9** | 64,4 |
| Genou à 50 cm, tour | 30,3 | 40 (19+21) | **48 (23+25)** | 60 (29+31) |
| Bas, tour | 20,7 (cheville) | 34 (16+18) | **46 (22+24)** | 62 (30+32) |
| Enfourchure totale, ceinture comprise | 39,2 | 40,5 | **42,2** | 44,1 |

- La cuisse finie paraît large par rapport au corps parce que la cuisse du mannequin ne vaut que 53 % de H. Il ne faut pas la réduire en coupant les fourches, mais en creusant l'entrejambe sous la fourche (voir le tableau final).

### Gaps
- Le livre d'Aldrich n'a pas été consulté : ses étapes complètes ne sont pas publiées en accès libre. Les formules sont une reconstitution contrôlée sur deux valeurs.
- Le tracé Mansie Wauch (Cutter and Tailor), Permanent Style et Academia ont refusé l'accès (403).
- Aucune source ouverte n'a donné le tour de cuisse fini d'un pantalon EU 34–36.

## Erreurs de patron, plis visibles et corrections

### Takeaway
Le même pli peut avoir deux causes opposées : enfourchure trop longue (tissu qui s'affaisse) ou fourche trop courte (tissu tiré). Il faut mesurer l'écart entre l'enfourchure du patron et celle du corps avant de corriger.

### Cited Findings
- **Plis mous sous les fesses, tissu qui s'accumule** — cause : milieu dos trop incliné. Correction sur patron : couper sur la ligne de fesses et superposer de **2 à 3 cm au milieu dos, 0 au côté**. Sur vêtement fini : prolonger la couture dos vers le haut de 2 à 3 cm en la redressant, baisser la ceinture de 1 à 2 cm au milieu dos [lu] — [Müller & Sohn](https://www.muellerundsohn.com/en/?p=3920)
- **Diagonales dos partant de l'entrejambe vers le côté** — correction : fente à l'entrejambe dos près du point de fourche, superposer de **1,5 cm au plus**, puis baisser le point de fourche devant d'autant [lu] — [Vikisews](https://vikisews.com/blog/fitting-back-drag-lines-and-wrinkles-on-trousers/)
- **Rayons tendus sous les fesses, à hauteur d'intérieur de cuisse** — cause : fesses fortes, dos trop étroit. Correction : élargir la jambe dos au point de fourche de 1,5 cm au plus, déplacer l'enfourchure de 0,5 et ajouter 0,5 au côté [lu] — [Vikisews](https://vikisews.com/blog/fitting-back-drag-lines-and-wrinkles-on-trousers/)
- **Plis verticaux devant** — cause : trop d'aisance en largeur. Correction : réduire la largeur du devant **et** la fourche, qui dépend de la largeur de hanche [lu] — [Vikisews](https://vikisews.com/blog/trouser-fitting-issues-horizontal-and-vertical-dr/)
- **Plis et bosse sur le côté** — cause : couture de côté trop courbe. Correction : rapprocher le haut de la couture de côté du milieu, donc la redresser [lu] — [Vikisews](https://vikisews.com/blog/trouser-fitting-issues-horizontal-and-vertical-dr/)
- **Plis horizontaux à la fourche** — cause : fourche trop courte devant, ou devant et dos. Correction : élargir l'intérieur de cuisse en redessinant la fourche [lu] — [Vikisews](https://vikisews.com/blog/trouser-fitting-issues-horizontal-and-vertical-dr/)
- **Jambe qui vrille** — causes : pièce coupée hors droit-fil, crans de genou et de hanche décalés, couture tirée, retrait du sergé [lu] — [Loomstate](https://loomstate.blogspot.com/2013/01/the-twisted-truth-leg-twist.html?m=1). Un déséquilibre entre couture de côté et entrejambe est aussi cité [extrait] — [Minerva](https://minervapatterns.com/blog/the-trouser-block-drafting-trouser-patterns-that-fit)

### Inferences
Effet chiffré sur le patron droit de ce corps, calculé avec les courbes du tableau final :

| Variante | Enfourchure totale | Écart au corps (39,2) | Effet attendu |
|---|---:|---:|---|
| Recommandée : pente dos 4°, rehausse 0,3 | 42,2 | +3,0 | Tombé net |
| Classique : pente 11,3°, rehausse 3 | 46,6 | +7,4 | Plis mous sous les fesses, fond qui pend |
| Fourches réduites à 4 + 7 | 37,8 | −1,4 | Fond qui rentre, plis en étoile |

Table de diagnostic pour la simulation :

| Symptôme | Contrôle à faire | Correction |
|---|---|---|
| Plis obliques sous les fesses, fond bas | Enfourchure patron − 39,2 > 3,5 | Baisser le milieu dos de l'excès ; à défaut, pivoter le haut du dos autour de la hanche côté |
| Fond qui rentre entre les jambes | Enfourchure − 39,2 < 1, ou somme des fourches < 14 | Allonger la fourche arrière de 1 à 1,5, puis l'avant de 0,5 |
| Vide triangulaire sous la fourche | Baisse de fourche > 1,5 | Remonter la fourche à 0,5–0,8 |
| Bosse au côté des hanches | Rentré de côté > 0,5 par pièce entre 95 et 101,7 | Réduire le côté à 0,3–0,4 et reporter dans la pince dos |
| Jambe qui part vers l'extérieur | Demi-largeurs du genou et du bas inégales autour du pli, ou longueurs de côté devant/dos différentes | Recentrer genou et bas sur le pli ; égaliser les longueurs à 0,2 près |
| Jambe vrillée | Points de couture appariés par rang et non par longueur d'arc, crans absents | Apparier par abscisse curviligne avec crans à la hanche, à la fourche, au genou et au bas |
| Tissu qui « remonte » en bas | Bas sous le cou-de-pied | Bas devant à 4 cm, dos à 2,5 cm |

- Cause propre au numérique : si l'initialisation place la couture d'entrejambe au plan médian et non au milieu de l'intérieur de chaque cuisse, la jambe vrille même avec un patron juste.
- Le pli doit rester dans le plan de l'axe de jambe (x = ±9,7 de la médiane) devant et dos. On peut le marquer par une rigidité de flexion accrue ou un angle de repos plié sur cette ligne, de 12 cm sous la ceinture jusqu'au bas.

### Gaps
- Aucune source chiffrée trouvée pour la jambe qui s'écarte vers l'extérieur. La correction donnée est une déduction géométrique.
- La valeur corporelle « dos = 20,2 » est basse à côté des 30,5 de la fiche Eduscol (pour un ½ bassin de 47,8). À remesurer sur le maillage avant de figer le patron.

## Short tailleur ou décontracté

### Takeaway
Le short reprend le bloc de pantalon jusqu'à la fourche ; seul le bas change. Il faut une jambe presque droite et un bas dos plus bas de 0,5 à 1 cm à l'entrejambe.

### Cited Findings
- Méthode : tracer une horizontale entre côté et entrejambe à la nouvelle longueur [extrait] — [By Hand London](https://byhandlondon.com/blogs/by-hand-london/how-to-draft-a-shorts-pattern) ; ourlet double de 2 cm, soit 4 cm ajoutés [lu, même page]
- Entrejambe courant en tissu : 12,7 à 30,5 cm (5 à 12 pouces), préférence d'auteur [extrait] — recherche « shorts pattern », source probable [Melly Sews](https://mellysews.com/?p=6013)
- Tracé de short H 94 : fourche avant échelle/6 + 1,3 = 9,1 (coutures comprises) ; fourche dos prolongée de 6,4 au-delà de l'avant ; largeur de hanche H/2 + 5 d'aisance + coutures ; milieu dos relevé de 3,8 [lu] — [Ladies Clothing Technology Digest](https://sites.google.com/site/ladiesclothingtechnologydigest/9-pleated-shorts-draft)

### Inferences
- **Longueurs d'entrejambe pour 181 cm** : court 8, tailleur 13, mi-cuisse 18, bermuda 25 à 28.
- **Tour du bas** : cuisse du corps à cette hauteur + 11 à 13 (ajusté), + 16 à 18 (droit), + 22 et plus (large). À 77 cm de hauteur, la cuisse mesure environ 42,4 (interpolation), d'où 54, 59,5 ou 65.
- **Pente du bas** : l'entrejambe entre de 6° devant et de 10° dos. Il faut donc arrondir le bas vers le bas à l'approche de l'entrejambe : 0,4 devant et 0,8 dos, fondu sur 6 cm, sinon la couture remonte en pointe.
- Valeur d'ourlet de 4 cm, en miroir de la ligne de bas.

### Gaps
- Pas de fiche Müller & Sohn ni de mesures de short fini EU 36 en accès libre.

## Chemise, T-shirt, polo, maillot, tunique

### Takeaway
Les aisances de référence sont de 12 % à la poitrine pour un T-shirt et de 15 % pour une chemise. Sur un buste de 83,3 cm, cela donne 93 et 96 cm de tour fini. Les vêtements « M » du rapport précédent (107 cm) sont donc très amples sur ce mannequin.

### Cited Findings
**Aisances et réglages paramétriques**
- T-shirt Teagan [lu] — [options](https://freesewing.eu/docs/designs/teagan/options/) : poitrine 12 % (5 à 25), hanches 18 % (8 à 30), taille ajustée 25 % (8 à 40), biceps 15 % (5 à 35), encolure largeur 30 %, profondeur 25 % (20 à 40), creux dos 8 % (4 à 12), aisance de tête de manche 0 %.
- Chemise Simon [lu] — [options](https://freesewing.eu/docs/designs/simon/options/) : poitrine, taille et hanches 15 % ; col 2 % ; pied de col 8 % (du tour de cou) ; patte de boutonnage 5 % ; poignet 10 % de la longueur de manche ; aisance poignet 20 % ; 4 à 12 boutons ; bas droit, « baseball » ou fendu.

**Vêtements finis**
- Maillot de football femme S : 43 à plat (86 de tour) × 63 de long [extrait] — [Classic Football Shirts](https://classicfootballshirts.com/2022-23-switzerland-home-shirt-womens765926-01.html)
- Maillot de coupe ample S : poitrine 57, longueur 71,5, épaules 46,8, manche 22,5 [extrait] — source probable [Weekend Offender](https://weekendoffender.com/pages/football-shirt-size-guide)
- Polo piqué Gildan S : poitrine 51,4 à plat, 2,5 cm sous l'emmanchure ; longueur 71,1 depuis le haut d'épaule ; manche 44,5 depuis le milieu dos [lu, converti] — [SanMar](https://www.sanmar.com/p/54876/specSheetMeasurements)
- Chemisier ample FR 34 : épaules 45, poitrine 116, longueur 70, manche 59 [extrait] — [Dior Ascot](https://dior.com/en_ch/fashion/products/441B39A3356_X0100)
- Chemise popeline droite : manche 60,5 à 65, longueur 67,5 à 72, poignet 10,3 à 12,5 à plat selon la taille [extrait] — [AllSaints Tess](https://www.allsaints.com/womenswear/tess-regular-fit-cotton-poplin-military-shirt/W141PD-3969.html)

**Col, boutons, tête de manche**
- Pied de col dos 4,0 à 4,2 ; pointe 9 ; boutons tous les 9 ; tombant légèrement plus haut que le pied, assez pour le couvrir [extrait, chemise d'homme] — [Permanent Style](https://www.permanentstyle.com/2020/08/my-shirt-collars)
- Pied de col 3,2 devant et 3,8 dos ; pointes 7,9 [extrait, homme] — [Proper Cloth](https://propercloth.com/reference/the-president-collar-series-updated/)
- Hauteur de tête : 0 à 5 pour un T-shirt avec 0 à 1,25 d'aisance ; environ 12,7 pour une manche classique [extrait] — [Sewguide](https://sewguide.com/all-the-sleeves-you-want/) (attribution probable)
- Règle courante : tête = tour d'emmanchure / 3 [extrait] — [Leena's](https://www.yumpu.com/en/document/view/25938592/drafting-patterns-for-basic-sleeve-leenascom)
- Bloc de manche : biceps + 2,5 ; poignet + 1,3 ; tête plus longue que l'emmanchure de 1,3 à 2,5 au total, face avant plus creusée [lu] — [Fashion Capital](https://www.fashioncapital.co.uk/tools/how-to-construct-a-basic-sleeve-block/)

### Inferences
**Table proposée pour ce corps (tours finis en cm).** Les poitrines viennent des pourcentages cités ; le reste est une estimation de métier à valider à l'essayage virtuel.

| Mesure | T-shirt | Polo | Maillot | Chemise | Tunique col officier |
|---|---|---|---|---|---|
| Poitrine ajusté / **classique** / ample | 87,5 / **93** / 104 | 90 / **96** / 104 | 86 / **96** / 110 | 91 / **96** / 112 | 92 / **97** / 106 |
| Taille finie, classique | 91 | 92 | 96 | 84 (pinces) ou 94 | 90 |
| Bas | 95 | 96 | 97 | 98 | 102 + fentes |
| Longueur depuis l'encolure-épaule | 63 | 64 | 66 | 68 sortie, 74 rentrée | 78 |
| Carrure couture à couture | 38 | 38 | 40 | 38 | 38 |
| Longueur d'épaule | 11,5 | 11,5 | 12,5 | 12 | 12 |
| Manche depuis l'épaule | 18 | 19 | 21 | 58 | 58 ou 42 (¾) |
| Largeur de manche au biceps (tour) | 31 | 32 | 36 | 33 | 32 |
| Profondeur d'emmanchure verticale | 19,5 | 20 | 21,5 | 21 | 20,5 |
| Hauteur de tête | 11 | 11 | 9 | 11,5 | 13 |
| Aisance de tête | 0–0,5 | 0–0,5 | 0 | 0,5–1 | 1,5–2 |
| Largeur d'encolure | 18 | 16 | 17,5 | 15 | 15 |
| Creux devant / dos | 9 / 2 | 8 / 2 | 9 / 2 (ras) ou 13 (V) | 7,5 / 1,8 | 7,5 / 1,8 |
| Fermeture | – | patte 13 × 2,8, 2–3 boutons | – | patte 3, 7 boutons tous les 8,5–9 | patte 3 ou zip caché |
| Col / bord | côte 1,8 | tombant 6,5, bord-côte | côte 1,5–2 | pied 3, tombant 4,3, pointe 7 | montant 3,5, écart devant 1 |
| Poignet | ourlet 2 | bord-côte 2 | ourlet 2 | 6 de haut, 21 de tour | fente 6 |

- **Pente d'épaule** : 20° à 22° par défaut, à remplacer par la pente mesurée du corps. Une pente trop forte ou trop faible de 3° fait des diagonales du cou vers l'emmanchure.
- **Emmanchure** : aisselle à 134 cm. Bas d'emmanchure à 132,5 pour un haut ajusté, 131,5 pour la chemise, 130,5 pour le maillot.
- **Manche longue** : 54 (épaule-poignet) + 2 de recouvrement + 2 de blousant = 58, poignet compris. Cohérent avec les 59 à 60,5 cités.
- **Bas de chemise arrondi** : côtés remontés de 5 à 6 par rapport au milieu, dos plus long que devant de 1,5 à 2. Bas droit pour les versions portées sorties courtes.
- **Boutons** : 11,4 mm (18 lignes) devant, 9 mm (14 lignes) au col. La ligne vaut 0,635 mm.
- **Tunique** : fentes de 12 à 15, bas à mi-fesses ou plus bas (vers 77 à 80 cm de hauteur).

### Gaps
- Aucune source ouverte pour la patte et le col de polo, l'encolure de maillot, la pente d'épaule ni la courbe de bas de chemise. Toutes ces lignes sont des estimations.
- La hauteur du point encolure-épaule du mannequin n'est pas fournie. Les longueurs supposent environ 154 à 156 cm.
- Différence de coupe entre maillot réplique et maillot de match : rien trouvé de chiffré.

## Robe : corsage, jupe droite, trapèze, demi-cercle, cercle

### Takeaway
Avec une taille de 62, le rayon de taille vaut 9,9 pour un cercle, 19,7 pour un demi-cercle et 39,5 pour un quart de cercle. Le corsage ajusté doit absorber environ 11,7 cm sur le demi-tour, répartis entre pinces et côtés.

### Cited Findings
- Rayons : cercle = W/2π ; demi = W/π ; quart = W/(π/2) ; angle quelconque = W × 360/(2π × angle). Ourlet étroit de 0,5 à 1 cm sur un bord courbe. Suspendre 24 h avant d'égaliser, car le biais s'allonge [lu] — [Minerva](https://minervapatterns.com/blog/drafting-a-circle-skirt-and-calculating-the-radius)
- Corsage pour B 88 : épaule 12,25 ; largeur dos 34,4 ; pince de poitrine 7 ; profondeur d'emmanchure 21 ; tour de cou 37 ; largeur devant à la ligne de poitrine = ½ B + 5 ; taille = ½ W + 3 ; pince dos 3,5 et pince devant 4,5 [extrait] — document de cours, source probable [Scribd 520099889](https://www.scribd.com/document/520099889/Lecture-S-2-adds)
- Découpe princesse : 2 à 3 cm de la pince de poitrine reportés à l'épaule ; aisance d'épaule dos 0,3 à 0,5 ; évasement du bas 2 par côté, ou 2 à 10 par découpe [lu] — [Müller & Sohn](https://www.muellerundsohn.com/en/?p=2358)
- Transfert de pince : le bloc de base se construit sur largeur d'emmanchure = 11,5 dans l'exemple, partagée en 1/3 et 2/3 [extrait] — [Müller & Sohn, pinces](https://www.muellerundsohn.com/en/topic/dart/) (attribution probable)

### Inferences
**Corsage ajusté pour 83,3 / 62** (gradation de l'exemple B 88 : environ −0,5 d'emmanchure, −1,2 de largeur dos et −0,7 de pince)

| Élément | Valeur |
|---|---:|
| Poitrine finie / taille finie | 89,3 (+6) / 66 (+4) |
| ½ poitrine − ½ taille à résorber | 11,65 |
| Pince de taille dos | 3,3, pointe 2 sous la ligne d'aisselle |
| Pince de taille devant | 4,3, pointe 2,5 sous la pointe de poitrine |
| Couture de côté | 4,0 (2,0 devant + 2,0 dos) |
| Pince de poitrine (côté ou épaule) | 6,3 d'ouverture |
| Largeur dos totale / épaule | 33,2 / 12 |
| Profondeur d'emmanchure | 20,5 |

**Jupe droite** : taille finie 63 à 120 cm, bassin fini 92 à 95 cm. À résorber : 14,5 par demi-tour.
- Dos : 2 pinces de 2,3 (13 et 12 de long). Devant : 2 pinces de 1,7 (9 de long). Côté : 3,2 dos et 3,3 devant.
- Bas = bassin − 2 à 4 cm avec fente de 18 à 20, ou aplomb droit. Ourlet 4.

**Jupes évasées, taille finie 63**

| Forme | Rayon taille | Tour du bas, longueur 45 | Longueur 50 | Longueur 70 (genou) |
|---|---:|---:|---:|---:|
| Trapèze (quart de cercle) | 40,1 | 134 | 142 | 173 |
| Demi-cercle | 20,05 | 204 | 220 | 283 |
| Cercle | 10,03 | 346 | 377 | 503 |

- La jupe trapèze passe les hanches sans pince : 102 de tour à 25 cm sous la taille, contre 88,2 pour le corps.
- Hauteurs, avec la taille à 120 : longueur 45 ou 50 = mi-cuisse (bas à 75 ou 70), 65 = au-dessus du genou (bas à 55), 70 = genou (bas à 50), 90 = midi (bas à 30).
- Ourlet : droit 4, trapèze 2, demi et cercle 0,7. En simulation, laisser le biais se stabiliser puis recouper le bas à hauteur constante.

### Gaps
- Le bloc Bunka et le bloc Müller & Sohn complets ne sont pas accessibles (page vide ou document payant). La répartition des pinces suit les proportions de l'exemple B 88.
- Hauteur et écart des pointes de poitrine du corps non fournis ; il faut les mesurer sur le maillage.

## Construction et tolérances industrielles

### Takeaway
Les tolérances d'atelier tournent autour de ±0,8 à ±1 cm sur les largeurs à plat. En simulation, une erreur de 0,5 cm sur le patron reste donc dans la norme, alors que 2 cm d'écart d'enfourchure en sortent.

### Cited Findings
- Tolérances Proper Cloth, largeurs à plat à doubler pour un tour, converties [lu] — [page des tolérances](https://propercloth.com/reference/accepted-sewing-tolerances-for-proper-cloth-garments/). Un extrait de recherche de la même page affichait ±0,6 cm pour la poitrine : la valeur a pu changer.
  - Pantalon : taille ±0,8 ; bassin ±1,0 ; cuisse ±1,0 ; genou ±0,8 ; bas ±0,8 ; montant devant ±0,8 ; montant dos ±1,0 ; entrejambe ±1,3.
  - Chemise : poitrine, taille, bas, carrure ±1,0 ; largeur de manche ±0,8 ; longueurs ±1,3 ; col et poignet ±0,8.
- Poche passepoilée dos [lu] — [Charlie, back.mjs](https://codeberg.org/freesewing/freesewing/raw/branch/develop/designs/charlie/src/back.mjs) : centre à 55 % de la taille dos depuis le milieu, descendu de 24 % de cette largeur, longueur 55 %.
- Poche devant en biais et braguette [lu] — [Charlie, front.mjs](https://codeberg.org/freesewing/freesewing/raw/branch/develop/designs/charlie/src/front.mjs) : biais entrant de 25 % de la taille devant, descendant à 85 % de la hauteur taille-fourche ; braguette large de 15 % de la taille devant, longueur réglée à 45 % ; ceinture 3 % de la hauteur taille-sol ; 6 à 12 passants.
- Fermeture à glissière 16, surpiqûre de braguette à 3,3, ourlet de 5, passants de 4 pour une ceinture de 6 (pantalon à pinces, modèle large) [lu] — [Müller & Sohn](https://www.muellerundsohn.com/en/allgemein/pattern-pleat-front-trousers/)
- Ceinture 4,2, passants de 1,2 (5 derrière et 2 devant), ourlet double de 2,8 ; autre modèle avec passants de 1,7 [extrait, page introuvable à l'ouverture] — [Blackhorse Lane W11](https://blackhorselane.com/en-at/pages/w11-construction-details)

### Inferences
Cotes retenues pour ce corps :

| Élément | Cote |
|---|---|
| Ceinture | 3,2 de haut, **en arc** : 83 au bord haut, 88 au bord bas |
| Arc de ceinture | rayon intérieur 53,1 (bord haut), rayon extérieur 56,3 (bord bas), angle 89,5° pour le tour |
| Croisure de ceinture | 3,5 |
| Passants | 1,0 × 4,5, 7 pièces : milieu dos, ±9 du milieu dos, ±2 devant la couture de côté, ±7 du milieu devant |
| Braguette | 3,3 de large, 10 sous la ceinture (13 avec elle), arrondi final sur 3 |
| Poche devant | biais de 5,6 en haut, 13,2 de descente, ouverture 14,3 |
| Poche dos | 12,5 × 1, à 5,5 sous la ceinture, centre à x ≈ −6,5 |
| Pince dos | 1,5 × 7, sous la ceinture |
| Ourlet | 4 |
| Surpiqûres | nervure 0,15 à la ceinture, 0,6 à la poche, 2,5 au bas de T-shirt (double aiguille, écart 0,6) |

- Avec le réglage Charlie à 85 %, la poche s'arrêterait à 10,2 de descente et n'ouvrirait que 11,6 : trop court pour une main, à cause de la taille basse.

### Gaps
- Aucune norme publique lue pour passants, poches ou surpiqûres. EN 13402 et ISO 8559 traitent des mesures du corps et n'ont pas été consultées.
- Les fiches QVC, qui donnent les montants et cuisses de pantalons femme, ont refusé l'accès.

## Patron pantalon pour ce corps

**Statut : INFÉRENCE.** Application des formules ci-dessus, coordonnées calculées par script, non encore cousues en simulation.

**Repère** : x = 0 sur le pli de chaque pièce, x > 0 vers l'entrejambe, y = hauteur au-dessus du sol. Les pièces sont sans couture ; ajouter 1 cm, et 4 cm au bas. La ceinture (101,7 → 104,9) est une pièce séparée.

### Jambe droite

| Point | Devant (x ; y) | Dos (x ; y) | Origine |
|---|---|---|---|
| Taille, milieu | (9,10 ; 101,7) | (6,15 ; 102,0) | rentré 0,3 devant, pente 4° dos |
| Taille, côté | (−13,20 ; 101,7) | (−17,06 ; 101,5) | rentré 0,4 / 0,3 |
| Pince dos, bords | – | (−4,7 ; 101,8) et (−6,2 ; 101,7) | milieu de la taille dos |
| Pince dos, pointe | – | (−5,45 ; 94,7) | 7 de long |
| Hanche, milieu | (9,40 ; 95,0) | (6,64 ; 95,0) | pli à 9,4 ; dos à ≈ ¼ largeur |
| Début de courbe de fourche | (9,40 ; 95,0) | (6,74 ; 93,6) | – |
| Hanche, côté | (−13,60 ; 95,0) | (−17,36 ; 95,0) | H/4 + 0,95 = 23 ; H/4 + 1,95 = 24 |
| Coin de construction de fourche | (9,40 ; 89,9) | (7,00 ; 89,4) | – |
| Passage de courbe, distance au coin | 2,1 | 2,4 | en diagonale |
| **Point de fourche** | **(15,00 ; 89,9)** | **(17,40 ; 89,4)** | fourches 5,6 et 10,4 ; dos baissé de 0,5 |
| Côté, ligne de fourche | (−13,80 ; 89,9) | (−17,56 ; 89,9) | – |
| Genou, entrejambe | (11,50 ; 50) | (12,50 ; 50) | 23 et 25 |
| Genou, côté | (−11,50 ; 50) | (−12,50 ; 50) | symétrique au pli |
| Bas, entrejambe | (11,00 ; 3,3) | (12,00 ; 3,3) | 22 et 24 |
| Bas, pli | (0 ; 4,0) | (0 ; 2,5) | bas plongeant vers le talon |
| Bas, côté | (−11,00 ; 3,3) | (−12,00 ; 3,3) | – |

**Courbes de Bézier cubiques (P0, P1, P2, P3)**

| Courbe | Devant | Dos |
|---|---|---|
| Fourche | (9,40 ; 95,0) (9,40 ; 91,84) (11,53 ; 90,15) (15,00 ; 89,9) | (6,74 ; 93,6) (6,91 ; 91,31) (10,95 ; 89,51) (17,40 ; 89,41) |
| Entrejambe haut | (15,00 ; 89,9) (13,92 ; 82,72) (11,60 ; 63,17) (11,50 ; 50) | (17,40 ; 89,41) (15,58 ; 82,63) (12,60 ; 63,17) (12,50 ; 50) |
| Côté taille-hanche | (−13,20 ; 101,7) (−13,45 ; 99,4) (−13,60 ; 97,2) (−13,60 ; 95) | droite |
| Côté hanche-genou | (−13,60 ; 95) (−13,90 ; 91,5) (−11,80 ; 63,17) (−11,50 ; 50) | (−17,36 ; 95) (−17,66 ; 91,5) (−13,00 ; 63,17) (−12,50 ; 50) |
| Genou-bas | droites | droites |

**Contrôles calculés**

| Contrôle | Devant | Dos | Total ou écart |
|---|---:|---:|---|
| Taille nette de la pièce | 22,3 | 23,2 − 1,5 = 21,7 | 44,0 × 2 = 88,0, égal au bas de ceinture |
| Bassin | 23 | 24 | 47 × 2 = 94 |
| Largeur à la ligne de fourche | 28,8 | 35,0 | pli à 0,6 près du milieu devant, 0,1 près au dos |
| Enfourchure, ceinture comprise | 18,4 | 23,8 | 42,2 ; corps 39,2 |
| Entrejambe, fourche-genou | 40,08 | 39,78 | dos plus court de 0,3 |
| Côté, taille-genou | 51,77 | 51,79 | écart 0,02 |
| Cuisse à 87,2 / 80 / 70 | 28,0 / 26,7 / 25,1 | 33,5 / 31,2 / 28,5 | 61,5 / 57,9 / 53,6 |

- Le partage devant/dos de l'enfourchure (18,4 / 23,8) ne suit pas celui du corps (19,0 / 20,2), car la couture d'entrejambe passe en avant du milieu de la cuisse. Seul le total se compare.
- Pour une cuisse plus nette (environ 59) sans toucher aux fourches, rentrer P1 de l'entrejambe de 0,8 devant et de 1,5 dos.
- Si le fond pend encore : baisser d'abord la taille milieu dos à 101,7, puis réduire la fourche arrière à 10.
- Bas devant à 4 cm : il doit effleurer une chaussure plate. Au moindre tassement en simulation, remonter tout le bas de 1,5 cm.

**Variantes, points qui changent**

| Point | Fuselé devant | Fuselé dos | Large devant | Large dos |
|---|---|---|---|---|
| Taille, milieu | (9,00 ; 101,7) | (5,97 ; 102,0) | (9,60 ; 101,7) | (6,30 ; 102,0) |
| Taille, côté | (−12,80 ; 101,7) | (−16,74 ; 101,5) | (−14,20 ; 101,7) | (−18,41 ; 101,5) |
| Hanche, milieu | (9,30 ; 95) | (6,46 ; 95) | (9,90 ; 95) | (6,79 ; 95) |
| Hanche, côté | (−13,20 ; 95) | (−17,04 ; 95) | (−14,60 ; 95) | (−18,71 ; 95) |
| Point de fourche | (14,50 ; 90,2) | (16,20 ; 89,8) | (15,90 ; 89,2) | (18,20 ; 88,8) |
| Genou | ±9,5 | ±10,5 | ±14,5 | ±15,5 |
| Bas | ±8 | ±9 | ±15 | ±16 |
| Pince ou pli à la taille | – | 0,5 | pli 1,5 sur x = 0 | pince 2,5 |

- Les pinces des variantes sont fixées pour retomber sur 44,0 par demi-tour : fuselé 21,8 + 22,7 − 0,5 ; large (23,8 − 1,5) + (24,7 − 2,5) = 44,5, à finir avec 0,5 d'embu.

## Patron short pour ce corps

**Statut : INFÉRENCE.** Tout ce qui est au-dessus de la fourche est identique au pantalon droit. Entrejambe 13,5 ; longueur de côté 24,7 sous la ceinture.

| Point | Devant (x ; y) | Dos (x ; y) |
|---|---|---|
| Point de fourche | (15,00 ; 89,9) | (17,40 ; 89,4) |
| Bas, entrejambe | (13,50 ; 76,5) | (14,90 ; 76,2) |
| Bas, pli | (0 ; 77,0) | (0 ; 77,0) |
| Bas, côté | (−13,70 ; 77,0) | (−17,40 ; 77,0) |
| Largeur du bas | 27,2 | 32,3 |

| Contrôle | Droit | Ajusté |
|---|---|---|
| Bas, entrejambe, x devant / dos | 13,5 / 14,9 | 12,4 / 13,4 |
| Bas, côté, x devant / dos | −13,7 / −17,4 | −12,8 / −15,6 |
| Tour du bas | 59,5 | 54,2 |
| Aisance sur la cuisse (42,4) | 17 | 12 |

- Entrejambe : courbe très légère, creux de 0,3 au milieu, longueurs égales devant et dos (13,5).
- Bas : arrondi fondu sur 6 cm avant l'entrejambe. Ourlet de 4 en miroir.
- Pour changer la longueur, garder les x du côté et diminuer le x du bas d'entrejambe de 0,11 par cm ajouté devant et de 0,19 par cm ajouté dos.
