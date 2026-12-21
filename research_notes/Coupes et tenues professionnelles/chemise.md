# Chemise simple et chemise habillée

## Quelles dimensions et quelles finitions retenir ?

### Takeaway
Partir d'une mesure de vêtement fini à chaque niveau, puis la confronter au corps à ce même niveau. Le modèle de présentation de 180,7 cm permet de contrôler visuellement le poignet, le cou et le tombé, mais sa stature ne prescrit aucune taille de confection. [Seamwork](https://www.seamwork.com/sewing-tutorials/understanding-ease) et [mesures du studio](../../reports/Proportions%20du%20mannequin%20de%20mode.md).

### Cited Findings
- **Chemise de bureau ajustée**. Seidensticker 60.645941-0001, popeline de coton, manches longues, sans poche, annonce 97 cm de poitrine et 66 cm de dos en taille 38. La variante 60.080612-0001 en 96 % coton et 4 % élasthanne, avec pinces, col Kent et poignets larges, annonce 95 et 66 cm. Il s'agit de deux produits précis. [Popeline classique](https://www.seidensticker.com/eu/en/classic-blouse-uni-weiss-12549-2650) et [popeline extensible](https://www.seidensticker.com/eu/en/shirt-blouse-uni-white-108-2650?refUid=damen---basic-essentails-uni).
- **Chemise droite et ample**. ASKET The Poplin Shirt en coton biologique de 130 g/m², modèle de 178 cm portant S Long. À plat en S Long, 44,8 cm d'une épaule à l'autre, 60,5 cm de largeur de poitrine à 1 cm sous les aisselles, 59,5 cm de largeur du bas, 72,5 cm de longueur et 61,5 cm d'épaule au bout de manche. La taille S Regular conserve les largeurs et mesure 69,5 cm de longueur et 60 cm de manche. Tolérance annoncée ±1,5 cm. Les valeurs de largeur à plat ne sont pas des tours. [ASKET](https://www.asket.com/en-ww/womens-poplin-shirt-white).
- **Patron de comparaison**. The Assembly Line Classic Shirt, M femme prévu pour 92–96 cm de poitrine et 79–83 cm de taille, stature de référence 168 cm. Vêtement fini M de 105 cm de poitrine, taille 102 cm avec pinces ou 106 cm sans pinces, 116 cm de bas et 72 cm de longueur devant. Le calcul donne 9–13 cm d'aisance poitrine et une différence de 4 cm à la taille selon les pinces. C'est l'aisance totale de ce patron. [Guide des mensurations](https://theassemblylineshop.com/pages/size-guide) et [mesures du patron](https://theassemblylineshop.com/collections/all-patterns-tops/products/classic-shirt-sewing-pattern).
- **Col**. Le modèle English Spread de Proper Cloth, conçu pour la tenue professionnelle, indique des pointes de 6,99 cm, un écart de 12,40 cm et une hauteur de pied de col de 2,54 cm devant et 3,51 cm derrière, après conversion des pouces. [Proper Cloth, English Spread](https://propercloth.com/shirt-styles/collars/english-spread-ii).
- **Patte et poignets**. Proper Cloth distingue une patte structurée thermocollée, une patte souple non thermocollée et un devant français épuré. Le fabricant propose pour ses poignets un tour fermé supérieur d'environ 4,45 cm au tour du poignet pris à même la peau. La manche doit laisser le bras se plier et présenter un peu de souplesse au-dessus du poignet. [Pattes](https://propercloth.com/reference/dress-shirt-front-placket-types/), [poignets](https://propercloth.com/reference/tight-dress-shirt-cuffs-fit/) et [essai du vêtement](https://propercloth.com/reference/how-to-evaluate-your-shirt-size/).

### Inferences
- Pour une tenue professionnelle, commencer par une popeline claire, une patte discrète, un col structuré et une taille légèrement reprise. S'inspirer de la variation de 4 cm du patron pour comparer deux cintrages à poitrine constante. Pour une tenue décontractée, essayer une coupe presque droite avec le bas à peu près aussi large que la poitrine, une patte souple et une poche facultative. Ces choix sont des pistes artistiques fondées sur les exemples ci-dessus.
- Contrôler l'alignement de la rangée de boutons, la continuité du col, la position des revers aux poignets et la liberté du coude en pose naturelle puis bras en avant. Un repère au niveau de la manche ne peut pas être transféré directement entre deux marques qui prennent leurs mesures depuis des points différents.

### Gaps
- Aucune de ces tailles n'est un ajustement validé sur le mannequin. Les longueurs dos, devant, épaule et encolure ne sont interchangeables qu'avec un protocole commun. La masse d'un tissu et son nom commercial ne suffisent pas pour calculer sa rigidité ou sa friction.

## Comment distinguer la chemise portée dehors de la chemise rentrée ?

### Takeaway
La chemise sortie doit montrer son ourlet à une hauteur crédible. La version rentrée a besoin d'un pan sous la ceinture, de réserve au-dessus et d'un pantalon visible jusqu'à la taille. [Conseils d'essayage Proper Cloth](https://propercloth.com/reference/how-to-evaluate-your-shirt-size/).

### Cited Findings
- Proper Cloth situe l'ourlet sorti vers la moitié de la braguette devant et la moitié du siège derrière. La version sortie est généralement plus courte de 3,8 à 6,4 cm au dos et sa demi-largeur de taille gagne au moins 1,27 cm par rapport à une version ajustée rentrée. La version à rentrer doit couvrir le siège une fois lâchée et rester en place quand les bras se lèvent. Le guide concerne les chemises de cette maison. [Proper Cloth](https://propercloth.com/reference/how-to-evaluate-your-shirt-size/).
- Dans la version du studio mesurée juste avant cette série de modifications, l'ourlet central au repos était à 83,6 cm du sol devant et 81,8 cm derrière. À 114,5 cm du sol, la section horizontale du torse était de 73,1 cm de périmètre et celle des chemises cintrée, droite et ample de 84,9, 97,7 et 115,0 cm. À 107 cm du sol, les valeurs respectives étaient de 82,7, 88,6, 101,5 et 119,3 cm. Calcul local sur les [maillages](../../src/assets/geometrie.bin) lus par le [parseur](../../src/core/geometry.js), avec les [transformations de coupe](../../src/garment/tailoring.js). Méthode au repos, avant simulation, en additionnant les segments d'intersection du plan horizontal avec chaque triangle du torse ou du vêtement, hors manches au-delà de 23,5 cm de l'axe. Pour les ourlets, minimum vertical dans la bande centrale de 10 cm en séparant devant et dos. Ces nombres décrivent l'état avant correction et peuvent évoluer.

### Inferences
- Si le bord supérieur du pantalon est à 105,5 cm et sa jonction d'entrejambe à 82,6 cm, le milieu vertical de cette zone est à 94,1 cm. C'est un premier repère visuel pour une chemise courte. Affiner en fonction du vrai bas de braguette et de la courbure du dos. Garder l'ancien patron long comme base à rentrer et raccourcir séparément la version sortie.
- À l'intérieur de la ceinture, resserrer uniquement le bas du vêtement en coordonnées du bassin. Maintenir le haut de la ceinture et les passants devant le tissu, répartir l'ampleur sur quelques plis latéraux et dans le dos. Masquer les boutons et motifs sous la ceinture, préserver la patte au milieu et contrôler le dos en marche. La chemise ample nécessite plus de réserve répartie que la coupe cintrée.

### Gaps
- Ces sources ne fixent ni le nombre de plis ni une hauteur universelle du blousant. Pour la confection, il faudra vérifier les repères sur le pantalon réel et tester un prototype assis, debout et bras levés.
