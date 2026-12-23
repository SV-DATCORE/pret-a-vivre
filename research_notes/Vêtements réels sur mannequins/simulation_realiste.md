# Vêtements simulés réalistes : méthode des professionnels, pantalon à pli repassé, réglages Blender et rendu temps réel

Comment lire ces notes. Recherche faite le 22/12/2026.
- **[doc]** : page ou code source lu directement.
- **[extrait]** : page des centres d'aide CLO / Marvelous Designer (MD) ou du suivi de bogues Blender, connue seulement par les extraits du moteur de recherche. Ces sites refusent la lecture automatique (erreur 403). À relire à la main avant de s'y fier au chiffre près.
- **[inférence]** : raisonnement ou calcul de l'auteur de ces notes, jamais essayé dans Blender.
- Les remèdes sont numérotés **R1 à R24** à travers tout le document.
- Le code de Blender a été lu sur la branche `main`, pas sur l'étiquette 5.3 exacte.

Les quatre découvertes les plus utiles, avant le détail :
1. La « masse » de Blender est une masse **par point**, pas par surface. Avec 0,2 et des triangles de 12,5 mm, le tissu pèse environ 1,5 kg/m², soit 5 à 8 fois un lainage (R9).
2. Sur un maillage en triangles, le réglage de **cisaillement ne fait rien** : le tissu ne peut pas se déformer en biais et plisse au lieu d'épouser la fesse et la hanche (R10).
3. Le pli repassé peut **naître de la simulation** : il suffit de plier le patron de repos le long de la ligne de pli, car Blender lit aussi les angles de repos dans cette forme (R5).
4. `rest_shape_key` sans effet est un **bogue connu**, avec un contournement simple (R14).

## 1. Ordre des opérations chez les professionnels

### Takeaway
On règle le vêtement en maille grossière (20 mm), on fige ce qui est bon, puis on affine (5 mm) en réduisant l'écart à la peau, et on laisse le tissu s'arrêter vraiment. Le simulateur de GarmentCode donne la version automatique : 10 pas sans gravité, taille tenue pendant 400 pas, arrêt quand le tissu est immobile, 2 400 pas au plus.

### Cited Findings
- **Finesse du maillage.** CLO : distance entre particules de 20 mm par défaut pendant la construction et le tombé, puis 5 mm ou moins une fois le vêtement fini. [extrait] — [CLO, Particle Distance Setting](https://support.clo3d.com/hc/en-us/articles/115000414447-Particle-Distance-Setting), [CLO, Particle Distance](https://support.clo3d.com/hc/en-us/articles/115012227227-Particle-Distance)
- Une réponse du support MD déconseille de descendre partout au plus bas : 10 mm pour les parties sans plis fins, 5 mm pour celles qui en ont besoin. [extrait] — [support MD](https://support.marvelousdesigner.com/hc/ja/community/posts/48272473446937/comments/48272473753753)
- Le blog SIGGRAPH (équipe MD, 2022) et un artiste sur 80.lv décrivent le même ordre : maille large tant que les grands plis ne sont pas en place, maille fine à la fin seulement (environ 5). [extrait] — [SIGGRAPH](https://blog.siggraph.org/2022/07/creating-stylized-garments-for-pixel-with-marvelous-designer.html/), [80.lv](https://80.lv/articles/005cg-realistic-character-art-face-clothes-tattoos)
- **Écart à la peau.** 3 mm par défaut dans CLO. L'outil « Hi-Res Garment » passe à 0 mm d'écart et 5 mm de maille. Réduire l'écart sans affiner la maille fait ressortir la peau. [extrait] — [CLO, Hi-Res Garment](https://support.clo3d.com/hc/en-us/articles/115012380608-Hi-Res-Garment), [MD, Avatar Skin Offset](https://support.marvelousdesigner.com/hc/en-us/articles/47358339835929-Avatar-Skin-Offset-Setting)
- **Ceinture serrée.** Une réponse CLO conseille : écart de peau 0, maille 5 mm, épaisseur de collision supplémentaire 1 mm. [extrait ; le moteur de recherche n'a pas précisé la page, lien voisin] — [CLO, forum coutures en pointe](https://support.clo3d.com/hc/en-us/community/posts/27510640754201-Seams-get-pointed-probably-due-to-tension)
- **Figer.** Figer une partie réussie puis bâtir le reste dessus est une pratique courante. [extrait] — [80.lv](https://80.lv/articles/007gai-new-orleans-embodying-victorian-era-in-clothes)
- **Gravité.** Un cours sur les ressorts de couture de Blender conseille de couper la gravité pendant l'assemblage (version 2.7, ancien). [extrait] — [Lynda / LinkedIn Learning](https://www.lynda.com/Blender-tutorials/Setting-up-sewing-springs/161811/185528-4.html)
- **Séquence automatique de GarmentCode** (réglages par défaut) : `zero_gravity_steps` 10 ; `max_sim_steps` 2400 ; tissu dit immobile sous un seuil de 0,03 avec au plus 1,5 % de points encore mobiles ; amortissement global 0,25 ; taille attachée (`lower_interface`) pendant 400 pas, raideur 1000 et amortissement 10 ; frottement sur le corps 0,5 ; épaisseur du corps 0,25 et du tissu 0,1. [doc] — [default_sim_props.yaml](https://raw.githubusercontent.com/maria-korosteleva/GarmentCode/main/assets/Sim_props/default_sim_props.yaml)
- Le même simulateur ajoute une traction qui ramène chaque pièce vers sa partie du corps, pour résoudre les croisements du départ. [doc] — [NvidiaWarp-GarmentCode](https://raw.githubusercontent.com/maria-korosteleva/NvidiaWarp-GarmentCode/main/README.md)
- Blender : le tissu ne doit traverser aucun objet de collision au départ, sinon la simulation devient instable. [doc] — [manuel, introduction](https://projects.blender.org/blender/blender-manual/raw/branch/main/manual/physics/cloth/introduction.rst)

### Inferences
- **R1. Remplacer les 40 images fixes par quatre temps.** [inférence]
  1. *Assemblage* : gravité 0, maille 20 mm, chaussures absentes, jusqu'à coutures fermées à moins de 1 mm.
  2. *Tombé* : gravité montée de 0 à 1 en 20 à 30 images, corps seul.
  3. *Finesse* : maille 8 mm (6 à 7 mm autour du pli, du genou et de l'ourlet), départ sur le résultat précédent, collisions du tissu avec lui-même actives.
  4. *Repos* : amortissement monté, jusqu'à l'immobilité.
- **R2. S'arrêter sur un critère, pas sur un compte d'images.** Mesurer le déplacement par image : arrêter quand 98,5 % des points bougent de moins de 0,1 à 0,2 mm par image, avec un plafond d'environ 250 images. Avec 40 images à 8 pas, le pantalon ne reçoit que 320 pas, contre un plafond de 2 400 chez GarmentCode ; les solveurs diffèrent, mais l'écart suggère un tissu saisi en plein mouvement.
- **R3. Coudre jambes écartées, puis les ramener.** Pose de couture avec 10 à 15 cm de plus entre les chevilles, puis retour à la pose finale en 30 à 40 images, corps animé comme objet de collision. L'entrejambe n'est plus écrasé entre les cuisses au moment où les fils tirent. Aucun texte officiel trouvé sur cet ordre précis pour un pantalon.
- Collision avec le corps : 2 à 3 mm au temps 1 et 2, 1 mm au temps 3. Le minimum accepté par Blender est 1 mm (voir section 4).

### Gaps
- Aucune source officielle lue sur la pose « jambes écartées puis serrées ».
- Nombre de pas des professionnels : dans CLO et MD on simule « jusqu'à ce que ça s'arrête », aucun chiffre trouvé.
- L'unité des épaisseurs de GarmentCode n'est pas écrite dans le fichier ; le centimètre est probable (soit 2,5 mm pour le corps, 1 mm pour le tissu).

## 2. Le pantalon : pli, ourlet, ceinture, fourche

### Takeaway
Le pli repassé des logiciels de mode est une ligne interne avec un **angle de repos** et une **force** : c'est de la physique, pas une déformation ajoutée après coup. Blender sait faire la même chose. Les plis sous la fesse viennent d'un excès de longueur au dos ; la ceinture doit être une pièce cousue et entoilée.

### Cited Findings
- **Pli.** La page « Fold Pattern » de CLO cite le pli de pantalon habillé comme usage de l'angle de pli. Angle de 0 à 360°, 180° = plat ; force de 0 à 20, plus elle est haute plus l'angle est tenu. [extrait] — [CLO, Fold Pattern](https://support.clo3d.com/hc/en-us/articles/115000414507-Fold-Pattern), [MD, Fold Pattern](https://support.marvelousdesigner.com/hc/en-us/articles/47358354961049-Fold-Pattern)
- **Désaccord entre sources.** Des réponses de forum plus anciennes parlent de force 60 ou 100, hors de l'échelle 0-20 : l'échelle a sans doute changé de version. [extrait] — [CLO, forum crease](https://support.clo3d.com/hc/en-us/community/posts/900002276166-How-to-sew-edge-stitch-to-create-a-crease)
- **Pli qui s'efface.** MD et CLO 2026.1 ajoutent un angle variable le long de la ligne : un bout garde l'angle, l'autre revient à 180°. L'exemple donné est le pli avant d'un pantalon habillé. [extrait] — [MD, Internal Line Variable Fold Angle](https://support.marvelousdesigner.com/hc/en-us/articles/59783425428121-Internal-Line-Variable-Fold-Angle)
- La même discussion de forum conseille de ne pas mener la ligne de pli jusqu'au bord de la pièce à la taille : cela rend la simulation instable. [extrait] — [CLO, forum crease](https://support.clo3d.com/hc/en-us/community/posts/900002276166-How-to-sew-edge-stitch-to-create-a-crease)
- « Fold Rendering » ne règle que l'aspect vif ou doux de l'arête, pas la physique. [extrait] — [CLO, Fold Pattern](https://support.clo3d.com/hc/en-us/articles/115000414507-Fold-Pattern)
- **Dans la réalité**, la qualité du pli se mesure par l'angle que garde un pli à 180° après pressage et repos (PressTest). Un pli porté n'est donc ni plat ni fermé. [doc] — [De Boos, AWI, notes FAST](https://www.woolwise.com/wp-content/uploads/2017/05/15.2-Innovation-solutions-for-wool-fabrics-FAST-Notes.pdf)
- **Coutures.** Une couture plate se règle à 180° avec une force élevée ; une bande de renfort (« seam taping ») stabilise la fourche molle. [extrait] — [CLO, jambes qui s'effondrent au dos](https://support.clo3d.com/hc/en-us/community/posts/4405589015833-Pattern-or-Seam-issue-Legs-collapsing-at-CB), [MD, Seam Taping](https://support.marvelousdesigner.com/hc/en-us/articles/47358218656921-Seam-Taping)
- **Ceinture.** L'outil « Bond » raidit une pièce comme un entoilage thermocollant ; préréglages : maille tricot 47 g/m², voile non tissé 40 g/m². [extrait] — [CLO, Bond](https://support.clo3d.com/hc/en-us/articles/115000574207-Bond-How-to-Add-Interlining-Fusible-Reinforcement)
- **Ourlet.** Conseil d'un forum CLO : simuler un seul retour de tissu, visible à l'intérieur ; ne pas simuler le second. [extrait] — [CLO, forum couture et pliage](https://support.clo3d.com/hc/en-us/community/posts/8739753644057-Sewing-and-folding-limitations-Simulation-and-Production-questions)
- **Plis sous la fesse.** Ils signalent une longueur en trop ou un montant dos trop profond ; on raccourcit le montant dos et on creuse moins la fourche. [extrait] — [Minerva, bloc pantalon](https://minervapatterns.com/blog/the-trouser-block-drafting-trouser-patterns-that-fit), [Minerva, fesses plates ou rondes](https://minervapatterns.com/blog/adjusting-for-a-full-or-flat-seat-in-trousers)
- **Avis contraire** : une autre source conseille d'approfondir la fourche dos. Elle parle de plis **tirés**, pas de tissu qui s'affaisse. [extrait] — [Vikisews](https://vikisews.com/blog/fitting-back-drag-lines-on-trousers/)
- Un tailleur remonte le dos vers la ceinture : la taille ne bouge pas, l'excès sous la fesse disparaît. [extrait] — [Die, Workwear!](https://dieworkwear.com/?p=38)

### Inferences
- **R4. Diagnostiquer avant de corriger.** Plis mous et horizontaux sous la fesse : trop de longueur. Raccourcir le milieu dos de 5 à 15 mm à la taille, par essais de 5 mm. Traits tendus partant de la fourche : pas assez de largeur, allonger la pointe de fourche dos. Corriger d'abord R9 et R10, qui peuvent suffire. [inférence]
- **R5. Faire naître le pli dans la simulation.** Le code de Blender calcule l'angle de repos de chaque arête à partir de la forme de repos (section 4). Donc : [inférence]
  - plier le patron à plat en V le long de la ligne de pli, sur toute sa hauteur : `x' = x·cos(θ/2)`, `z' = −s·|x|·sin(θ/2)`, avec `s` le sens de la normale de la pièce (les pièces retournées ont le sens inverse) ;
  - les longueurs restent exactes, puisque la ligne de pli est déjà une suite d'arêtes du maillage ;
  - « force du pli » : groupe de points sur la ligne, `bending_stiffness_max` à 10 ou 20 fois la flexion courante ;
  - faire fondre le pli vers la hanche en baissant le **poids du groupe**, pas l'angle : la forme de repos reste sans étirement ;
  - essayer un angle intérieur de 60, 90 puis 120° (180° = plat) ;
  - arrêter le renfort 3 à 5 cm sous la ceinture.
- **R6. Pourquoi le pli actuel est en dents de scie.** `pressed()` pousse les points selon une courbe large de 9 mm, plus étroite que la maille de 12,5 mm. La trame en quinconce place les voisins du pli à des distances inégales : chaque rangée reçoit une hauteur différente. Remède : colonnes de points symétriques, à 3, 8 puis 16 mm de part et d'autre de la ligne, et suppression de la poussée. [inférence]
- **R7. Lisser sans user le pli.** Pour les points de la ligne, le lissage ne doit prendre que leurs deux voisins **sur la ligne**. Même règle pour l'ourlet et le bord de ceinture. [inférence]
- **R8. Ceinture, ourlet, chaussures, hanche.** [inférence]
  - *Ceinture* : bande séparée de 35 à 40 mm, longueur égale au tour de taille mesuré plus 5 à 10 mm, flexion 10 fois celle du tissu, cousue au pantalon. Ne tenir que son bord haut, et seulement jusqu'au temps 3.
  - *Contrôle à faire en premier pour les plis de hanche du short* : comparer la longueur du bord de taille du patron au tour du corps au même niveau. Tout excès au-delà de 1 % se change en fronces sous la ceinture. Une aisance voulue doit être placée dans une pince ou une pliure cousue.
  - *Ourlet* : retour de 35 à 40 mm. Le plus simple est une bande raidie (flexion 3 à 4 fois), puis le retour en géométrie à l'export.
  - *Chaussures* : absentes aux temps 1 et 2, ajoutées au temps 3 avec un frottement de 0. Placer l'ourlet au départ 2 à 3 cm au-dessus de la chaussure et le laisser descendre.
  - *Coutures* : dans Blender deux bords cousus par des fils n'ont aucune flexion entre eux, ils font charnière libre. Raidir une bande de 10 à 15 mm de chaque côté imite les réserves de couture ouvertes au fer.
  - *Braguette et poches* : doublure raidie à plat plus surpiqûre en relief dans la matière, plutôt que des couches simulées.

### Gaps
- Aucun couple angle / force officiel pour un pli de pantalon.
- Construction de la braguette et des poches dans CLO : aucune page précise trouvée.

## 3. Valeurs physiques des tissus et correspondance Blender

### Takeaway
Les préréglages de Blender ne sont pas des mesures : ils dépendent de la taille des mailles. On peut toutefois passer des mesures réelles aux réglages par trois formules tirées du code, à valider par un essai de flexion simple.

### Cited Findings

Mesures réelles publiées avec ARCSim (issues de Wang et al. 2011). Poids en kg/m² ; flexion en N·m (unité supposée d'après l'usage d'ARCSim, elle n'est pas écrite dans les fichiers) ; les plages couvrent les trois directions mesurées. [doc]

| Tissu (nom du fichier) | Poids | Flexion, plage lue |
|---|---|---|
| Denim noir 11 oz | 0,324 | 6,0 à 12,1 × 10⁻⁵ (hors dernière colonne) |
| Ponte de Rome | 0,284 | 3,0 à 5,0 × 10⁻⁵ (hors dernière colonne) |
| Interlock gris (maille) | 0,187 | 0,7 à 3,9 × 10⁻⁵ |
| « tango-red-jet-set » (léger) | 0,113 | 0,8 à 3,6 × 10⁻⁵ |

- Sources du tableau : [denim](https://raw.githubusercontent.com/jslee02/arcsim/master/materials/11oz-black-denim.json), [ponte](https://raw.githubusercontent.com/jslee02/arcsim/master/materials/camel-ponte-roma.json), [interlock](https://raw.githubusercontent.com/jslee02/arcsim/master/materials/gray-interlock.json), [jet-set](https://raw.githubusercontent.com/jslee02/arcsim/master/materials/tango-red-jet-set.json)
- Étirement du denim dans le même fichier : environ 205 à 232 dans un sens, 1 014 à 1 060 dans l'autre, et 53 à 84 pour la dernière colonne. [doc] — [denim](https://raw.githubusercontent.com/jslee02/arcsim/master/materials/11oz-black-denim.json)
- Pure laine légère : 185 g/m² en moyenne, de 140 à 273. [extrait] — [Materials Science, KTU](https://matsc.ktu.lt/index.php/MatSc/article/view/26098/13286)
- Un sergé mesuré avec le kit CLO : 195 g/m², 0,65 mm d'épaisseur (attribution « sergé » probable, lue sur une figure). [doc] — [Image2Garment, 2026](https://arxiv.org/html/2601.09658)
- Rigidité de flexion = poids × (longueur de flexion)³ × constante. [doc] — [De Boos, AWI](https://www.woolwise.com/wp-content/uploads/2017/05/15.2-Innovation-solutions-for-wool-fabrics-FAST-Notes.pdf)
- La constante est 9,807 × 10⁻⁶ pour des µN·m, des mm et des g/m² ; elle découle aussi du simple calcul poids × 9,81. [extrait ; page exacte à confirmer] — [présentation FAST](https://www2.slideshare.net/kotharivr/fast-5257119)

Préréglages de Blender, branche `main`. [doc]

| Préréglage | Qualité | Masse | Tension = compression = cisaillement | Flexion | Amortissement |
|---|---|---|---|---|---|
| [Coton](https://projects.blender.org/blender/blender/raw/branch/main/scripts/presets/cloth/Cotton.py) | 5 | 0,3 | 15 | 0,5 | 5 |
| [Denim](https://projects.blender.org/blender/blender/raw/branch/main/scripts/presets/cloth/Denim.py) | 12 | 1 | 40 | 10 | 25 |
| [Soie](https://projects.blender.org/blender/blender/raw/branch/main/scripts/presets/cloth/Silk.py) | 5 | 0,15 | 5 | 0,05 | 0 |
| [Cuir](https://projects.blender.org/blender/blender/raw/branch/main/scripts/presets/cloth/Leather.py) | 15 | 0,4 | 80 | 150 | 25 |

Ce que dit le code du solveur. [doc]
- La masse est décrite comme « la masse de chaque point ». — [rna_cloth.cc](https://projects.blender.org/blender/blender/raw/branch/main/source/blender/makesrna/intern/rna_cloth.cc)
- La gravité est multipliée par 0,001 ; la raideur de tension est divisée par la longueur moyenne des arêtes ; la flexion angulaire vaut `flexion × longueur d'arête × 0,1`. — [SIM_mass_spring.cc](https://projects.blender.org/blender/blender/raw/branch/main/source/blender/simulation/intern/SIM_mass_spring.cc)
- Les ressorts de cisaillement ne sont créés que pour les faces de plus de trois côtés. — [cloth.cc](https://projects.blender.org/blender/blender/raw/branch/main/source/blender/blenkernel/intern/cloth.cc)
- Un commentaire du suivi de Blender dit que le tissu dépend encore de la densité du maillage. [extrait ; ticket exact à confirmer] — [ticket 45084](https://projects.blender.org/blender/blender/issues/45084)
- Manuel : le modèle linéaire est nommé « ancien » ; « Structural » n'existe que pour lui ; la flexion règle la taille des plis (plus haute = plis plus grands). Les ressorts internes rapprochent d'un corps mou, la pression simule un objet gonflé. — [propriétés physiques](https://projects.blender.org/blender/blender-manual/raw/branch/main/manual/physics/cloth/settings/physical_properties.rst)

### Inferences
- **R9. Corriger la masse d'abord.** Avec la gravité × 0,001, une masse de 1 pèse comme 1 gramme par point. Un triangle équilatéral de côté L donne 0,866·L² de surface par point. Donc `masse = poids (kg/m²) × 0,866 × L² × 1000`. À L = 12,5 mm : [inférence]

| Réglage | Tissu simulé | Tissu réel visé | Masse correcte à 12,5 mm | à 8 mm |
|---|---|---|---|---|
| pantalon 0,20 | 1,48 kg/m² | lainage 0,25 | **0,034** | 0,014 |
| short, chemise, maille 0,15 | 1,11 kg/m² | sergé 0,195 | **0,026** | 0,011 |
| préréglage Denim 1 | 7,4 kg/m² | denim 0,324 | **0,044** | 0,018 |

  Un tissu six fois trop lourd s'affaisse, se tasse derrière les cuisses et bute sur les chaussures. En baissant la masse, baisser aussi la force de couture maximale (12 aujourd'hui, essayer 2 à 4) et monter la qualité.
- **R10. Rendre le biais souple.** Le maillage étant tout en triangles, `biais` (8 ou 10 dans les fiches) n'a aucun effet : le tissu résiste en diagonale autant qu'en droit-fil. Un vrai denim est, d'après le fichier ARCSim, 12 à 20 fois plus souple en cisaillement que dans son sens le plus raide (lecture des colonnes : inférence). Remède : quadrillage aligné sur le droit-fil à l'intérieur des pièces, triangles seulement au bord, cisaillement autour d'un dixième de la tension. C'est le meilleur candidat, avec R9, contre les plis de la fesse et de la hanche. [inférence]
- **R11. Régler la flexion.** Pour des triangles équilatéraux, `flexion ≈ 40 × B / L²` ; pour des carrés, `flexion ≈ 20 × B / L²` (B en N·m, L en m). Exact à un facteur 2 près. [inférence]

| Tissu | B retenu | Triangles 12,5 mm | Triangles 8 mm | Carrés 12,5 mm |
|---|---|---|---|---|
| Lainage 0,25 kg/m² (B supposé) | 1,5 × 10⁻⁵ | 4 | 9 | 2 |
| Interlock, satin léger | 2 × 10⁻⁵ | 5 | 12 | 2,5 |
| Ponte, chino épais (approché) | 3,5 × 10⁻⁵ | 9 | 22 | 4,5 |
| Denim 11 oz | 6,2 × 10⁻⁵ | 16 | 39 | 8 |

  Le 9 actuel du pantalon correspond déjà à un tissu ferme ; c'est le poids excessif qui le fait paraître mou.
- **R12. Régler la tension.** `tension ≈ raideur (N/m) × L / 1,155` en triangles. À 12,5 mm, 25 équivaut à environ 2 300 N/m, plus raide que le denim mesuré. Entre 10 et 25 convient ; monter à 40 est inutile. [inférence]
- **Quand la maille est divisée par deux** : masse ÷ 4, flexion × 4, tension ÷ 2. La fonction `refined()` devra appliquer cette règle si elle sert de nouveau. [inférence]
- **R13. Étalonner par un essai.** Simuler une bande de 25 × 200 mm posée au bord d'une table et mesurer sa retombée, comme l'essai FAST. Longueur de flexion à viser, calculée par `(B / (poids × 9,81))^(1/3)` : denim 2,7 cm, ponte 2,3 cm, interlock 2,2 cm, lainage 1,8 cm environ. [inférence]
- Pression et ressorts internes : inutiles pour un pantalon, faits pour des volumes gonflés. Le rétrécissement local (`shrink`) peut servir de fronce élastique à une taille de short de sport. [inférence]

### Gaps
- Aucune mesure sourcée de flexion pour le lainage, la popeline, le piqué, le satin polyester ou le filet de sport. Le 1,5 × 10⁻⁵ du lainage est une hypothèse.
- Poids usuels du métier, **non sourcés ici** : popeline 100-130 g/m², chino 200-280, jersey 140-200, piqué 180-240, satin polyester 90-150, filet de sport 110-160.
- Le manuel ne compare pas les modèles angulaire et linéaire au-delà du mot « ancien ».
- L'article de Wang et al. n'a pas pu être ouvert (délai dépassé) ; ses valeurs viennent des fichiers d'ARCSim, dans une copie tierce.

## 4. Comportements de Blender : forme de repos, couture, collisions, maillage

### Takeaway
`rest_shape_key` est cassé depuis au moins la 3.6 ; un modificateur neutre placé avant le tissu le répare, selon les rapporteurs. La forme dynamique fonctionne, mais recalcule tout à chaque pas et entraîne les points épinglés.

### Cited Findings
- **Le bogue.** Le ticket 115321 décrit exactement le cas : la forme de repos est ignorée et la forme dynamique s'applique toujours. Signalé en 3.6.1 et 4.0.1, confirmé en 3.3.15 et 3.6.8. [extrait] — [ticket 115321](https://projects.blender.org/blender/blender/issues/115321)
- **Deux contournements** cités dans ce ticket : un modificateur Subdivision, ou un groupe Geometry Nodes vide, placé **avant** le tissu. [extrait] — [ticket 115321](https://projects.blender.org/blender/blender/issues/115321)
- Attention : un autre ticket signale un plantage en combinant subdivision et forme de repos. [extrait] — [ticket 103972](https://projects.blender.org/blender/blender/issues/103972)
- Les deux options s'excluent : la forme de repos n'est lue que si la forme dynamique est désactivée. [doc] — [manuel, Shape](https://projects.blender.org/blender/blender-manual/raw/branch/main/manual/physics/cloth/settings/shape.rst), [cloth.cc](https://projects.blender.org/blender/blender/raw/branch/main/source/blender/blenkernel/intern/cloth.cc)
- **Forme dynamique** : à chaque pas, les longueurs **et les angles** de repos sont recalculés depuis le maillage de base. Les fils de couture sont exclus de ce calcul. [doc] — [cloth.cc](https://projects.blender.org/blender/blender/raw/branch/main/source/blender/blenkernel/intern/cloth.cc)
- Les points épinglés suivent toujours le maillage de base évalué. [doc] — [cloth.cc](https://projects.blender.org/blender/blender/raw/branch/main/source/blender/blenkernel/intern/cloth.cc)
- **Couture** : longueur de repos nulle, arêtes libres seulement, et même raideur que la tension du tissu, dans la limite de la force maximale. [doc] — [SIM_mass_spring.cc](https://projects.blender.org/blender/blender/raw/branch/main/source/blender/simulation/intern/SIM_mass_spring.cc)
- Force de couture 0 = sans limite ; le manuel le déconseille, car des bords éloignés au départ rendent la simulation instable. [doc] — [manuel, Shape](https://projects.blender.org/blender/blender-manual/raw/branch/main/manual/physics/cloth/settings/shape.rst)
- **Flexion** : seulement sur les arêtes partagées par deux faces exactement ; une troisième face la supprime. Un groupe de points la module, moyenne des deux bouts. [doc] — [cloth.cc](https://projects.blender.org/blender/blender/raw/branch/main/source/blender/blenkernel/intern/cloth.cc)
- **Bornes** : distance au corps de 0,001 à 1 ; à soi-même de 0,001 à 0,1 ; frottement de 0 à 80 ; qualité (pas par image), curseur jusqu'à 80 ; qualité de collision, curseur jusqu'à 20. [doc] — [rna_cloth.cc](https://projects.blender.org/blender/blender/raw/branch/main/source/blender/makesrna/intern/rna_cloth.cc)
- Collisions manquées : augmenter d'abord la qualité, puis la qualité de collision. Collision avec soi conseillée pour un vêtement vu de près. [doc] — [manuel, Collisions](https://projects.blender.org/blender/blender-manual/raw/branch/main/manual/physics/cloth/settings/collisions.rst)
- **Triangles ou carrés** : MD recommande les triangles dans presque tous les cas (plis plus naturels) et les carrés pour les parties qui doivent s'arrondir proprement, col ou passepoil. [extrait] — [MD, Quadrangular / Triangular Mesh](https://support.marvelousdesigner.com/hc/en-us/articles/47358367597081-Quadrangular-Triangular-Mesh)

### Inferences
- **R14. Essayer d'abord le contournement** : modificateur Geometry Nodes vide avant le tissu, forme dynamique coupée, `rest_shape_key` sur le patron. S'il marche en 5.3, de vrais points épinglés redeviennent possibles, les fils vers des points fixes disparaissent, et la ceinture peut suivre un corps animé (utile à R3). Préférer ce choix à la subdivision, vu le ticket de plantage. [inférence]
- **R15. Si la forme dynamique reste** : passer au patron en 5 à 10 images plutôt qu'en une seule. Un changement brutal de toutes les longueurs à la deuxième image crée des plis de choc que le frottement garde. Les pièces retournées gênent ce passage progressif ; en faire une forme intermédiaire déjà orientée. [inférence]
- **Conseil de MD et code de Blender se contredisent en apparence.** Le solveur de MD gère le biais dans ses triangles ; celui de Blender non. Le choix du quadrillage (R10) est propre à Blender. [inférence]
- **R16. Réglages de départ au temps 3** (maille 8 mm) : qualité 20 à 30, qualité de collision 6 à 8, distance au corps 1 mm, collision avec soi active à 1 à 1,5 mm, frottement du corps 0,5 à 1 (1 aujourd'hui), chaussures 0. [inférence]
- **R17. Au temps 4** : viscosité de l'air de 1,5 à 5 ou 10, amortissement de tension 15 à 25 (la valeur du préréglage Denim est 25), flexion 1 à 2. [inférence]

### Gaps
- L'état actuel du ticket 115321 n'a pas pu être vérifié (page refusée) : rien ne prouve qu'il soit encore ouvert ou qu'il touche la 5.3. Les essais du projet vont dans ce sens.
- Aucune valeur officielle de force de couture maximale.

## 5. Donner l'aspect du vrai tissu dans un afficheur three.js

### Takeaway
Les grands plis viennent de la géométrie ; le reste (fil, couture froncée, surpiqûre, petits plis) se cuit en relief et en ombrage. Budget de référence : 100 000 triangles et moins de 5 Mo par objet, relief en 2K.

### Cited Findings
- Budget des consignes Khronos 3D Commerce 1.0 : 100 000 triangles au plus, moins de 5 Mo idéalement, couleur et rugosité en 1K ou 2K, relief en 2K. Un relief en JPG 2K vaut un PNG 1K. Occultation ambiante calculée à l'avance et rangée dans le canal rouge de la texture ORM. [doc] — [consignes, copie GitHub](https://github.com/mlimper/3DC-Asset-Creation/blob/main/asset-creation-guidelines/RealtimeAssetCreationGuidelines.md)
- Le vérificateur Khronos contrôle aussi l'absence d'arêtes vives de 90° ou plus. [extrait] — [3dc-validator](https://cdn.jsdelivr.net/npm/@mikefesta/3dc-validator@1.0.0/README.md)
- `MeshPhysicalMaterial` : `sheen` de 0 à 1 (0 par défaut) ; `sheenColor` noir par défaut, donc **aucun effet tant qu'on ne le change pas** ; `sheenRoughness` de 0 à 1 (1 par défaut) ; `anisotropy` de 0 à 1. Chaque effet coûte par pixel dès qu'il est actif. [doc] — [three.js, code source](https://raw.githubusercontent.com/mrdoob/three.js/dev/src/materials/MeshPhysicalMaterial.js)
- Le lustre glTF imite le renvoi de lumière du velours (modèle « Charlie », Conty et Kulla 2017). [extrait] — [KHR_materials_sheen](https://wallabyway.github.io/Khronos-glTF-repo-GHPages-test/extensions/2.0/Khronos/KHR_materials_sheen)
- Le lustre répond mieux à des lampes ponctuelles qu'à la seule image d'environnement (exemple d'un canapé en velours). [extrait] — [glTF, GlamVelvetSofa](https://www.github.com/cx20/gltf-test/blob/master/tutorialModels/GlamVelvetSofa)
- Dans MD, le fronçage de couture est un relief qui suit la surpiqûre, d'épaisseur réglable. [extrait] — [MD, Seamline Property 2025.0](https://support.marvelousdesigner.com/hc/en-us/articles/47358171818521-Seamline-Property-ver-2025-0)
- Les pièces du patron servent de dépliage UV, ce qui garde le fil du tissu à l'échelle et dans le bon sens. [extrait] — [80.lv](https://80.lv/articles/005cg-realistic-character-art-face-clothes-tattoos)
- L'épaisseur s'ajoute avec Solidify dans Blender ; un relief de tissu répété compense une texture trop petite. [extrait] — [80.lv, robe et veste](https://80.lv/articles/making-a-dress-and-a-leather-jacket-in-marvelous-designer), [80.lv, vêtements de personnage](https://80.lv/articles/designing-clothes-for-a-3d-character-in-marvelous-designer)

### Inferences
- **R18. Deux maillages.** Simuler à 6-8 mm, afficher 15 000 à 30 000 triangles par vêtement, et cuire la différence en relief 2K sur le dépliage du patron. [inférence]
- **R19. Épaisseur visible seulement aux bords.** Tranche de 1 mm (lainage) à 2 mm (ourlet double, ceinture), arrondie par 2 segments, plus 3 à 4 cm de retour intérieur à l'ourlet et à la taille. Inutile d'épaissir tout le vêtement. [inférence]
- **R20. Couture lisible.** Sillon de 1 à 2 mm, fronçage de 0,2 à 0,5 mm au pas de 8 à 15 mm, atténué à 10 mm de la couture ; surpiqûre à 1 ou 6 mm du bord, au pas de 2,5 à 3 mm. Le côté d'un pantalon habillé n'en porte pas. [inférence]
- **R21. Ombre dans les plis.** Occultation cuite sur le vêtement **porté**, corps compris. Dans three.js elle n'agit que sur la lumière ambiante ; y mêler légèrement la couleur (10 à 20 %) garde les plis lisibles sous une lampe directe. [inférence]
- **R22. Lustre de départ, à juger à l'œil.** [inférence]

| Tissu | Rugosité | `sheen` | `sheenRoughness` | Note |
|---|---|---|---|---|
| Lainage | 0,85-0,95 | 0,3-0,5 | 0,6-0,8 | teinte du tissu éclaircie |
| Chino, popeline | 0,75-0,9 | 0,1-0,2 | 0,7-0,9 | popeline plus lisse |
| Jersey, piqué | 0,85-0,95 | 0,2-0,3 | 0,7-0,8 | relief de maille marqué |
| Satin | 0,3-0,45 | 0-0,1 | — | `anisotropy` 0,4-0,7 dans le sens de la trame |
| Filet polyester | 0,5-0,65 | 0,1 | 0,5 | trous par découpe alpha |

- **R23. Jambes en tube.** Un tube parfait trahit l'absence de structure. Le pli avant et arrière donne une section en amande ; la jambe tombe droit depuis la fesse et le haut de cuisse sans coller au mollet ; une légère cassure se pose sur la chaussure. R5, R9 et R10 devraient produire ces trois signes sans retouche. [inférence]

### Gaps
- Aucune valeur de lustre publiée par tissu : le tableau R22 est une proposition.
- Aucun guide précis trouvé sur la cuisson du relief depuis une simulation fine.
- La page de documentation three.js n'a pas pu être ouverte ; les commentaires du code source ont servi à la place.

## 6. Autres simulateurs libres utilisables hors ligne

### Takeaway
**Newton** est le seul candidat à la fois libre pour un usage commercial, annoncé sous Windows et doté de solveurs de tissu actuels, mais il demande une carte NVIDIA pour être rapide. Le simulateur de GarmentCode et ARCSim sont à écarter pour un usage commercial.

### Cited Findings

| Outil | Licence | Windows | Matériel | Avis |
|---|---|---|---|---|
| [Newton](https://raw.githubusercontent.com/newton-physics/newton/HEAD/README.md) [doc] | Apache 2.0 | oui, x86-64 | NVIDIA Turing ou plus récent, pilote R580 ou plus ; Python 3.11 ou plus | solveurs de tissu VBD et Style3D, exemples fournis |
| [NVIDIA Warp](https://github.com/Nvidia/warp) [extrait] | Apache 2.0 | oui, pilote 528.33 ou plus ([Heise](https://heise.de/-10381872)) | CUDA 12, ou processeur | socle de calcul, pas un outil de couture |
| [Warp de GarmentCode](https://raw.githubusercontent.com/maria-korosteleva/NvidiaWarp-GarmentCode/main/README.md) [doc] | licence NVIDIA, **non commerciale** | oui, à compiler (Visual Studio 2019, CUDA 11.5 ou plus) | processeur ou carte NVIDIA | fait pour coudre des patrons, mais bâti sur Warp 1.0 bêta 6 |
| [C-IPC](https://github.com/ipc-sim/Codim-IPC) [doc] | Apache 2.0 | non mentionné (Ubuntu, macOS) | non précisé | code de recherche |
| [libuipc](https://pypi.org/project/pyuipc/) [extrait] | Apache 2.0 | dit multiplateforme | CUDA 12.4 ou plus obligatoire | en développement actif |
| [ARCSim](https://graphics.berkeley.edu/resources/ARCSim/index.html) [extrait] | usage **non lucratif** seulement | non vérifié | non vérifié | ancien ; surtout utile pour ses mesures de tissus |

- Newton : version 1.4.0 datée du 16/07/2026, avec des améliorations du solveur VBD. [extrait] — [SourceForge, miroir Newton](https://sourceforge.net/projects/newton.mirror/files/v1.4.0/)

### Inferences
- **R24. Rester sur Blender pour l'instant.** Les défauts constatés ont des causes plausibles et réparables dans la chaîne actuelle (R5, R9, R10, R14). N'envisager Newton que si, ces quatre points corrigés, le tombé reste mauvais, et seulement avec une carte NVIDIA. Il faudrait y réécrire couture, angles de repos et collisions. [inférence]
- Réutiliser les **valeurs** de réglage de GarmentCode comme repères est une chose, embarquer son simulateur en est une autre. La question de licence se pose aussi pour les fichiers de tissus d'ARCSim : s'en servir de référence, ne pas les copier dans le produit sans vérifier. [inférence]

### Gaps
- La présence d'une carte NVIDIA sur la machine n'a pas été vérifiée.
- Prise en charge réelle de Windows par C-IPC, libuipc et ARCSim non vérifiée.
- Licence du dépôt GarmentCode lui-même (hors simulateur) non lue.
