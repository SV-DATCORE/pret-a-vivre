# Pose et cadrage du mannequin

## Comment cadrer pour juger la silhouette ?

### Takeaway
Comparer les vêtements sur deux vues orthographiques strictement de face et de dos, au même grossissement et sur un même plan de sol. Garder la perspective et la pose libre pour évaluer le volume et le mouvement, avec une commande de retour au cadrage de contrôle.

### Cited Findings
- En projection orthographique, la taille à l'écran reste indépendante de la distance de l'objet. Cette propriété facilite les comparaisons entre deux vues. [Three.js, OrthographicCamera](https://threejs.org/docs/pages/OrthographicCamera.html)
- En perspective, la position relative de la caméra importe. Depuis un point fixe, changer la focale change le cadrage. Avancer pour retrouver le cadrage avec un champ plus large augmente l’échelle relative des parties proches. [Démonstration photographique d'Exposure Therapy](https://exposuretherapy.ca/photography-guide/perspective-and-camera-position/) et [définition du champ vertical de Three.js](https://threejs.org/docs/pages/PerspectiveCamera.html)
- Dans CLO, l’utilisateur peut s’aligner sur un axe en conservant cible et grossissement, et basculer entre projection orthographique et perspective en gardant la taille apparente de son sujet. [CLO, 3D View Navigator](https://support.clo3d.com/hc/en-us/articles/63995888338073-3D-View-Navigator)
- Au début du diagnostic, la fiche utilise deux vues orthographiques de 584 × 1 180 pixels pour un champ vertical de 2,01 m, aux azimuts 0° et 180°. La vue interactive « Tenue » est oblique à 22,5°, avec une inclinaison de 3,44°. La vue « Dos » fait environ 166° et cadre le buste. [Code initial du plateau de la fiche](../../src/export/board.js) et [cadrages du studio](../../src/scene/camera.js)

### Inferences
- Pour contrôler le rendu, neutraliser le déhanchement et le suivi du regard. Placer la caméra à mi-hauteur de la silhouette, axe horizontal et cible alignée sur le centre du corps. Aligner les pieds sur la même ligne et réserver des marges autour des chaussures, des doigts et du sommet des cheveux. Conserver les vues trois-quarts pour montrer la profondeur.
- Une main située à 30 cm devant un buste à 3 m de la caméra paraît environ 11 % plus grande que si elle était dans le plan du buste, puisque 3 / 2,70 ≈ 1,111. Cet exemple de projection rectilinéaire est calculé à partir du principe exposé dans [Exposure Therapy](https://exposuretherapy.ca/photography-guide/perspective-and-camera-position/). Il ne mesure pas la pose actuelle.
- Si une anomalie demeure dans les deux vues orthographiques avec un mannequin droit, regarder en priorité le maillage, les positions des os et les volumes de tissu. Si elle apparaît seulement en mouvement, vérifier aussi les déformations aux articulations, le croisement des membres et la distance caméra-sujet.

### Gaps
- Aucune focale universellement optimale ni marge de cadrage obligatoire ne ressort de ces sources. Les proportions visibles de face ne permettent pas de déduire les circonférences réelles ou l’aisance d’un vêtement.

## Comment disposer pieds, épaules et bras pour rendre la tenue lisible ?

### Takeaway
Pour l’essayage virtuel, privilégier une pose en A légère, pieds parallèles, épaules équilibrées et mains dégagées des hanches. Prévoir une seconde vue en mouvement pour observer la manière dont le tissu réagit.

### Cited Findings
- Le document ISO 18825-1:2016, § 2.2.3, note 1, définit une convention de posture virtuelle pour évaluer le vêtement. La tête suit le plan de Francfort, les axes longitudinaux des pieds sont parallèles et espacés de 200 mm, les bras s'écartent chacun de 20° du côté du torse, les coudes sont droits et les paumes tournées vers le corps. [Extrait du document, p. 4](https://cdn.standards.iteh.ai/samples/61643/f7e748e21945432eb3d4194a9f4231d1/ISO-18825-1-2016.pdf#page=10) et [fiche officielle de l'ISO](https://www.iso.org/standard/61643.html)
- L’article de *Fashion and Textiles* sur les corps virtuels distingue les poses de mesure et de simulation. Son passage sur les avant-bras verticaux et les paumes vers l’arrière décrit le protocole de numérisation ISO 20685:2010. Pour la fiche destinée au styliste, la référence pertinente est la posture d’essayage de l’ISO 18825-1 ci-dessus. [Standardization of the size and shape of virtual human body for apparel products](https://link.springer.com/article/10.1186/s40691-019-0187-z)
- CLO fournit une pose en A pour simplifier l’ajustement des vêtements autour des bras des avatars MetaHuman. [CLO, Open MetaHuman Body Types](https://support.clo3d.com/hc/en-us/articles/32152615561369-Open-MetaHuman-Body-Types)
- Ernst et Detering-Koll ont étudié 50 personnes, dont 32 femmes et 18 hommes. Chez les participantes, le passage entre une station relâchée et une station redressée modifiait le tour de poitrine horizontal de 1,7 cm en moyenne, avec des différences individuelles de 0,5 à 4,3 cm dans le groupe rapporté. Les résultats justifient de stabiliser la posture pour comparer deux vêtements. [Posture Dependency of 3D-Body Scanning Data, 2014](https://proc.3dbody.tech/papers/2014/14248_35ernst.pdf)

### Inferences
- Le squelette initial place ses bras à 40° du tronc et l’export les ramène de 0,49 radian, soit environ 28,1°, donnant une ouverture voisine de 12°. Tester une rotation égale à −π/9 du côté gauche et +π/9 du côté droit, sans correction du coude, pour atteindre environ 20° avec ce squelette. Réévaluer l'angle si le squelette est modifié. [Squelette](../../src/body/skeleton.js) et [pose de la fiche](../../src/export/board.js)
- Contrôle numérique effectué dans le projet avant correction, sur la boîte englobante des mains transformées du mannequin en pose droite. La largeur passe de 72,04 cm à 90,57 cm quand la rotation change de 0,49 radian à π/9. L’ouverture horizontale orthographique de 2,01 × 584 / 1 180 = 99,48 cm laissait donc environ 4,45 cm de marge par côté dans le second cas. Mesure reproductible avec [Box3.setFromObject, mode précis](https://threejs.org/docs/pages/Box3.html) sur [les mains du mannequin](../../src/body/mannequin.js), avec le [cadrage de la fiche](../../src/export/board.js). Contrôler à nouveau les marges après toute modification du corps.
- Pour faciliter la lecture des épaules et de la taille, garder le bassin de face, les épaules détendues de même hauteur, la charge répartie et les mains hors des poches. Examiner aussi le profil et le dos, puis faire quelques pas pour vérifier les ourlets, la longueur des manches et le tombé.

### Gaps
- Les résultats de cette étude ne constituent pas une correction universelle en centimètres. La convention d’essayage ne fixe pas une morphologie idéale. L’utilisation des angles proposés ne suffit pas pour revendiquer la conformité à une norme ou la validité d’un essayage pour une personne donnée.
