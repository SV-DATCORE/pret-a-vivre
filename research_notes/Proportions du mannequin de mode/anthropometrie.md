# Anthropométrie adulte pour le mannequin du studio

## Quels rapports employer pour une silhouette de 1,80 m ?

### Takeaway

Pour juger la coupe du même vêtement de face et de profil, je propose un personnage de référence proche de huit hauteurs de tête, avec des proportions articulaires plausibles. La stature seule ne permet pas de déduire toutes les autres mesures d'une personne. [Cornell, Alan Hedge, Anthropometry and Workspace Design, p. 4](https://ergo.human.cornell.edu/studentdownloads/DEA3250pdfs/AnthroDesign.pdf#page=4)

### Cited Findings

Les chiffres ci-dessous sont des **calculs sur les données brutes** du [relevé ANSUR II diffusé par le laboratoire OPEN de Penn State](https://www.openlab.psu.edu/datasets/ansur2/). La page de présentation a été repérée par recherche web, puis les deux CSV publics lus directement depuis le serveur de l'université. La tranche est définie avant analyse par une stature debout entre 1 775 et 1 825 mm inclus, champ `stature`, sans recourir à `Heightin`. Parmi 1 986 lignes du [fichier femmes](https://tools.openlab.psu.edu/publicData/ANSUR_II_FEMALE_Public.csv), 21 entrent dans cette tranche. Parmi 4 082 lignes du [fichier hommes](https://tools.openlab.psu.edu/publicData/ANSUR_II_MALE_Public.csv), 965 y entrent. La faible taille du premier sous-groupe impose la prudence, et les deux cohortes concernent des militaires des États-Unis.

Toutes les valeurs du tableau sont en centimètres. Chaque case donne la médiane, puis entre parenthèses les seuils empiriques 10 % et 90 %. Pour reproduire le calcul sur les deux fichiers liés dans les en-têtes, trier séparément les valeurs de chaque variable de chaque sous-groupe et prendre les rangs d'indice entier inférieur à p × (n − 1) ou égal, en commençant à 0. Diviser les millimètres par dix. Les fourchettes décrivent la dispersion observée, sans valeur de prescription.

| Mesure et champ | [Femmes, 21](https://tools.openlab.psu.edu/publicData/ANSUR_II_FEMALE_Public.csv) | [Hommes, 965](https://tools.openlab.psu.edu/publicData/ANSUR_II_MALE_Public.csv) |
|---|---:|---:|
| Stature, stature | 178,9 (177,7–181,9) | 179,7 (177,9–181,9) |
| Sol à l'acromion, acromialheight | 147,8 (145,3–150,8) | 147,7 (145,0–150,5) |
| Largeur entre acromions, biacromialbreadth | 39,1 (37,2–41,6) | 42,2 (40,1–44,3) |
| Largeur extérieure des épaules, bideltoidbreadth | 47,9 (45,8–50,3) | 51,6 (47,8–55,9) |
| Largeur du crâne, headbreadth | 15,0 (14,4–15,5) | 15,4 (14,8–16,1) |
| Profondeur du crâne, headlength | 19,5 (18,9–20,5) | 20,1 (19,3–20,9) |
| Tour du cou, neckcircumference | 35,0 (32,7–37,0) | 39,9 (37,0–43,7) |
| Hauteur cervicale, cervicaleheight | 154,3 (152,9–157,2) | 155,5 (153,3–157,7) |
| Hauteur de l'ombilic, waistheightomphalion | 109,8 (105,3–112,8) | 108,5 (105,4–111,4) |
| Largeur à la taille, waistbreadth | 33,3 (30,3–35,6) | 33,1 (28,9–37,8) |
| Largeur aux hanches debout, hipbreadth | 39,3 (36,9–41,2) | 35,2 (32,4–38,2) |
| Hauteur du grand trochanter, trochanterionheight | 94,1 (91,6–98,5) | 92,4 (89,3–96,1) |
| Sol à l'entrejambe, crotchheight | 88,0 (84,3–91,0) | 86,9 (83,7–90,4) |
| Sol au milieu de la rotule, kneeheightmidpatella | 51,1 (48,5–52,6) | 50,2 (48,2–52,4) |
| Acromion au point radial, acromionradialelength | 34,7 (33,0–36,1) | 34,3 (32,9–35,9) |
| Point radial à la styloïde, radialestylionlength | 26,6 (24,5–28,6) | 27,4 (26,1–29,0) |
| Hauteur du poignet, wristheight | 87,7 (83,5–90,8) | 86,8 (84,0–89,9) |
| Main, handlength | 19,8 (19,1–21,0) | 19,7 (18,8–20,7) |
| Largeur de main, handbreadth | 8,4 (7,9–8,7) | 9,0 (8,5–9,4) |
| Envergure, span | 185,7 (175,5–192,8) | 185,3 (179,2–192,6) |
| Pied nu, footlength | 26,9 (25,8–27,9) | 27,7 (26,5–28,9) |

Le [manuel de mesure ANSUR II](https://tools.openlab.psu.edu/publicData/ANSURII-TR11-017.pdf) et le [rapport complet de l'enquête](https://tools.openlab.psu.edu/publicData/ANSURII-TR15-007.pdf) sont référencés par Penn State. Une vérification indépendante donne des ordres de grandeur proches pour l'épaule, le bassin et le pied. La [NASA, STD-3000, figure 3.3.1.3-1](https://standards.nasa.gov/system/files/tmp/MSIS%20NASA-STD-3000-V1_0.pdf#page=45) publie, dans une série masculine terrestre distincte, 147,6 cm pour la hauteur acromiale, 48,9 cm pour la largeur aux deltoïdes et 27,3 cm pour le pied au 50e percentile.

La [NHTSA, guide de biomécanique, p. 50](https://static.nhtsa.gov/nhtsa/downloads/NRD/Research/pre-2026/Volume%20II%20-%20Biomechanics%20-%20Version%205%20%28Revision%29.pdf#page=61) mesure la largeur crânienne au-dessus des oreilles et la hauteur entre sommet du crâne et menton. La [synthèse USAARL, p. 7](https://usaarl.health.mil/assets/docs/hmds/Section-15-Chapter-8-Ear-Anatomy.pdf#page=7) présente pour cette hauteur 218 mm chez les femmes et 232 mm chez les hommes dans les données DoD de 2000. Les nombres de têtes calculés en divisant 180 par 23,2 et 21,8 sont respectivement 7,76 et 8,26. Ces données sur la tête n'ont pas été filtrées à 180 cm.

### Inferences

- Un compromis de rendu peut prendre 22,5 cm de hauteur menton–sommet, soit huit têtes sans cheveux, et environ 15,3 cm de largeur crânienne. Ce paramétrage artistique est cohérent avec les chiffres de la [synthèse USAARL](https://usaarl.health.mil/assets/docs/hmds/Section-15-Chapter-8-Ear-Anatomy.pdf#page=7) et les [mesures ANSUR II](https://www.openlab.psu.edu/datasets/ansur2/).
- Pour un premier contrôle visuel, je retiendrais environ 82 % de la stature à l'acromion, 60–61 % à l'ombilic, 48–49 % à l'entrejambe anatomique et 28 % à mi-rotule, par division des médianes [ANSUR II](https://www.openlab.psu.edu/datasets/ansur2/) par les statures médianes des groupes. Je comparerais une main ouverte à 11 % et un pied nu à 15 %.

### Gaps

La représentativité pour la clientèle du studio est inconnue. Aucun de ces relevés ne quantifie la préférence esthétique du public ou les marges d'aisance à appliquer aux vêtements.

## Comment vérifier la transposition sur un mannequin animé ?

### Takeaway

Je recommande un contrôle de la géométrie au repos, puis une inspection de la silhouette habillée en mouvement. Les mesures doivent porter sur les mêmes points anatomiques que ceux des références. [Repères NHTSA](https://www.nhtsa.gov/sites/nhtsa.gov/files/biodb-v4.pdf#page=54)

### Cited Findings

- La distinction entre largeur du crâne, profondeur et hauteur est explicite dans les tables de [l'USAARL](https://usaarl.health.mil/assets/docs/hmds/Section-15-Chapter-8-Ear-Anatomy.pdf#page=7).
- Les catégories de largeur biacromiale et bideltoïdienne, de hauteur du trochanter et d'entrejambe sont relevées séparément dans [ANSUR II](https://www.openlab.psu.edu/datasets/ansur2/). Les écarts visibles dans le tableau doivent être pris en compte pour distinguer repères du squelette et contours extérieurs.
- [Cornell](https://ergo.human.cornell.edu/studentdownloads/DEA3250pdfs/AnthroDesign.pdf#page=4) avertit que combiner des mesures au même percentile ne reconstitue pas nécessairement un individu réel.

### Inferences

- Mesurer la tête sans cheveux, sans cou et sans chignon, puis examiner séparément la masse visible de la coiffure. La même transformation du crâne doit entraîner yeux, paupières, bouche, sourcils et attaches des accessoires. Conserver le même point d'attache au cou.
- Comparer les surfaces corporelles nues du maillage aux repères des [tables ANSUR II](https://www.openlab.psu.edu/datasets/ansur2/). L'axe de rotation d'épaule ou de hanche se situe à l'intérieur du volume, donc seul un rapprochement approximatif avec les repères osseux de surface est défendable. Contrôler ensuite la coupe en ajoutant explicitement les volumes du tissu.
- Pour un modèle utilisable par un designer, conserver une vue orthographique de face, de profil et de dos à échelle identique, puis contrôler doigts, poignets, plis aux genoux, entrejambe et appuis au cours de la marche. Ajuster les vêtements et leurs collisions avec le même repère que le squelette.

### Gaps

Le contrôle numérique reste insuffisant pour prédire la fidélité du tombé d'un textile précis ou l'adaptation du vêtement aux mensurations réelles d'une personne. Un essayage et des mesures de patron sont nécessaires pour valider une fabrication.
