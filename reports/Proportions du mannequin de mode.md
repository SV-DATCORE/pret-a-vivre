# Une silhouette adulte pour juger la coupe

Pour Prêt-à-Vivre, je recommande de conserver **environ 7,9 hauteurs de tête**, une pose d’essayage symétrique et deux vues orthographiques à la même échelle. Le mannequin corrigé garde pratiquement sa stature d’origine. Le menton plus haut dégage le col, et la tête lisse du mannequin de vitrine laisse mieux lire la ligne des épaules. Les bras écartés permettent de comparer le cintrage et les manches. Le défilé complète cette lecture en montrant le vêtement en mouvement.

## La tête et le cou changent la silhouette

Les mesures suivantes proviennent de la géométrie du projet au repos, en centimètres. La hauteur de tête correspond à la distance verticale entre le menton et le sommet du crâne. Le rapport s’obtient en divisant la stature par cette hauteur ([corps façonné dans Blender](../tools/mannequin/fabrique.py), [proportions](../src/body/proportions.js), [maillage](../scripts/bake.mjs)).

| Repère | Première version | Visage corrigé | Vitrine, formes calculées | Vitrine, corps humain |
|---|---:|---:|---:|---:|
| Sol au sommet du crâne | 180,5 | 180,7 | 180,7 | 180,7 |
| Sol au menton | 156,2 | 157,7 | 157,9 | 157,9 |
| Hauteur de tête | 24,3 | 22,9 | 22,8 | 22,8 |
| Stature en hauteurs de tête | 7,43 | 7,88 | 7,92 | **7,94** |
| Largeur de tête (oreilles comprises quand il y en a) | 19,2 | 17,1 | 14,9 | 14,2 |
| Sol à l’axe du genou | 51,4 | 53,0 | 53,0 | 53,0 |

Les calculs utilisent les valeurs avant arrondi. Le [test géométrique](../tests/corps.test.js) repère le menton au point le plus bas de l’avant de la tête, à plus de 4 cm devant le plan vertical d’origine du modèle. Cette méthode exclut le cou, qui ne fait qu’un avec la tête.

La synthèse de l’USAARL rapporte des hauteurs de tête de **21,8 et 23,2 cm** dans deux groupes d’adultes. Ces groupes couvrent plusieurs statures. La valeur choisie pour le studio est un compromis graphique plausible. La figurine de mode à neuf têtes allonge délibérément les proportions, ce qui peut fausser l’impression de longueur d’une chemise ([USAARL, p. 7](https://usaarl.health.mil/assets/docs/hmds/Section-15-Chapter-8-Ear-Anatomy.pdf#page=7), [Parsons Paris](https://www.newschool.edu/parsons-paris/profile/arianna-padfield-seleman/)).

## Un vrai corps sous les vêtements

Les premières versions assemblaient le corps avec des cônes et des ellipsoïdes. La stature et la tête étaient justes, mais le buste restait un tube et les membres manquaient de galbe. Le mannequin actuel part d’un corps humain libre de droits, celui de MakeHuman, composé puis lissé dans Blender ([crédits](../CREDITS.md)). Mesures au repos, en centimètres, relevées sur le maillage livré :

| Repère | Valeur |
|---|---:|
| Tour de poitrine | 85,0 |
| Tour de taille | 61,9 |
| Tour de hanches | 87,6 |
| Sol à l’entrejambe | 90,7 |
| Épaule au coude | 29,7 |
| Coude au poignet | 26,1 |

Le corps est féminin, jeune adulte et élancé, comme beaucoup de mannequins de vitrine. Bras le long du corps, le poignet arrive à la hauteur de l’entrejambe. Ces mesures décrivent le mannequin et ne correspondent à aucune taille commerciale précise.

## La carrure se vérifie sur le vêtement

Dans les données ANSUR II, pour les statures de 177,5 à 182,5 cm, la largeur médiane entre les acromions atteint 39,1 cm chez les femmes et 42,2 cm chez les hommes. Mesurée à l’extérieur des épaules, elle atteint respectivement 47,9 et 51,6 cm. Ces calculs portent sur **21 femmes et 965 hommes militaires américains**. Leur portée reste limitée pour la clientèle du studio ([Penn State, ANSUR II](https://www.openlab.psu.edu/datasets/ansur2/), [méthode de calcul](../research_notes/Proportions%20du%20mannequin%20de%20mode/anthropometrie.md)).

Les pivots du squelette sont internes. Pour juger une chemise, suivre la couture sur la pente de l’épaule, puis vérifier le poignet et la hauteur de l’ourlet. Pour un maillot, examiner le dégagement sous les manches et la lisibilité du dos. La mesure de carrure sur une forme de couture suit la courbe du dos ([manuel AlvaForm](https://alvanon.com/wp-content/uploads/2023/05/Alvaform_Measurement_Manual_2023_-Women_English_01_05_2023.pdf#page=4)).

## Des bras à 20° dégagent la taille

Le studio et la fiche partagent une [pose d’essayage](../src/body/motion.js) à **20° de chaque côté**, coudes droits. Garder la tête horizontale et les pieds parallèles, espacés d’environ 20 cm entre leurs axes, reprend les repères de l’[ISO 18825-1, § 2.2.3](https://cdn.standards.iteh.ai/samples/61643/f7e748e21945432eb3d4194a9f4231d1/ISO-18825-1-2016.pdf#page=10). La conformité à cette norme n’a pas été évaluée.

La [fiche designer](../src/export/board.js) montre le devant et le dos à **0° et 180°**. La projection orthographique conserve la même échelle quelle que soit la distance à la caméra. Une vue de trois quarts révèle ensuite la profondeur du buste et les plis de la manche ([Three.js](https://threejs.org/docs/pages/OrthographicCamera.html), [CLO](https://support.clo3d.com/hc/en-us/articles/63995888338073-3D-View-Navigator)).

## Des appuis au sol pour la pose de défilé

Dans la pose initiale, une chaussure restait à environ 4,3 cm au-dessus du plateau. J’ai corrigé la bascule du bassin, la flexion de la jambe libre et l’orientation des chevilles. Les [tests d’appui](../tests/corps.test.js) contrôlent séparément les talons et les avant-pieds sur les deux poses de défilé, la pose d’essayage et douze instants de l’animation de repos. La tolérance de 5 mm est un choix de contrôle interne.

## Conclusion

Pour choisir entre deux coupes, conserver la même finition de mannequin, la même pose et le même cadrage. Si un défaut apparaît uniquement à la marche, vérifier les articulations et le contact entre tissu et corps avant de modifier la morphologie. Pour passer à la confection, le designer devra confirmer les mensurations de la personne, l’aisance souhaitée et le tombé du tissu sur un échantillon.
