# Fiches de coupe. Une fiche contient tout ce qu'il faut pour retrouver le vêtement : longueurs réelles, en mètres.
# Hauteurs sur le repère du patron (`y`), longueurs de manche depuis l'articulation de l'épaule (`t`).
# Matières : kilos par mètre carré, raideur dans le droit-fil, dans le biais et à la pliure.
import numpy as np

COTON = dict(masse=.130, tension=20, biais=2, flexion=2.5)
MAILLE = dict(masse=.180, tension=10, biais=1.5, flexion=2)

HAUTS = {
    'tee': dict(
        buste=dict(haut=1.500, encolure=.094, creux=.098, nuque=.028, epaule=(.188, 1.450), aisselle=(.2385, 1.264), carrure=.166, taille=(.233, 1.09), ourlet=(.248, .815)),
        manche=dict(bras=.166, tete=-.030, manche=.224, poignet=.152), tissu=MAILLE, col='cote'),
    'maillot': dict(
        buste=dict(haut=1.500, encolure=.097, creux=.106, nuque=.029, epaule=(.198, 1.446), aisselle=(.250, 1.250), carrure=.174, taille=(.246, 1.09), ourlet=(.258, .800)),
        manche=dict(bras=.180, tete=-.026, manche=.230, poignet=.170), tissu=MAILLE, col='cote'),
    'polo': dict(
        buste=dict(haut=1.496, encolure=.086, creux=.072, nuque=.027, fente=(.016, 1.385), epaule=(.180, 1.450), aisselle=(.240, 1.268), carrure=.162, taille=(.233, 1.09), ourlet=(.249, .810)),
        manche=dict(bras=.160, tete=-.034, manche=.214, poignet=.138), tissu=MAILLE, col='rabattu', boutons=[(0, 1.371), (0, 1.314)], raide=dict(patte=(0, 1.275), bas=.026)),
    'chemise': dict(
        buste=dict(haut=1.496, encolure=.086, creux=.072, nuque=.027, fente=(.016, 1.378), epaule=(.180, 1.450), aisselle=(.244, 1.262), carrure=.164, taille=(.234, 1.09), ourlet=(.254, .828), arrondi=.045, dos=.020),
        manche=dict(bras=.162, tete=-.034, manche=.574, poignet=.108, coude=[(.140, .30), (.125, .455), (.110, .512)]), tissu=COTON, col='rabattu',
        boutons=[(0, y) for y in (1.36, 1.285, 1.21, 1.135, 1.06, .985, .91)], raide=dict(patte=(0, .70), bas=.068)),
    'tunique': dict(
        buste=dict(haut=1.496, encolure=.083, creux=.066, nuque=.026, epaule=(.180, 1.450), aisselle=(.2425, 1.264), carrure=.164, taille=(.233, 1.09), ourlet=(.268, .745), arrondi=.015),
        manche=dict(bras=.162, tete=-.034, manche=.412, poignet=.122, coude=[(.140, .28), (.130, .362)]), tissu=COTON, col='officier',
        boutons=[(-.067, y) for y in (1.391, 1.31, 1.229, 1.148, 1.067, .986, .905)], raide=dict(patte=(-.067, .70), bas=.050)),
}

# Robe bustier. Hauteurs réelles ; `haut` : bord du bustier selon la part du tour ; `princesse` : (largeur, hauteur) des coutures, qui passent
# par la pointe de poitrine ; `jupe` : ouverture du patron pour chaque coupe (π = demi-cercle) ; `feuille` : place des pièces sur la feuille de
# patron, la même que dans src/garment/atlas.js (pour une jupe, la pointe du cercle).
ROBE = dict(
    taille=1.195, aisance=.0035, longueur=.66, tissu=dict(masse=.190, tension=20, biais=1.5, flexion=1.2),
    haut=np.array([(0, 1.362), (.035, 1.372), (.07, 1.386), (.11, 1.383), (.17, 1.370), (.25, 1.360), (.34, 1.350), (.5, 1.345)]),
    princesse=[(.044, 1.195), (.049, 1.28), (.057, 1.35), (.062, 1.39)], princesseDos=[(.040, 1.195), (.052, 1.28), (.066, 1.35), (.070, 1.39)],
    jupe=dict(droite=np.pi, ample=np.pi * 1.35, cintree=np.pi * .55),
    feuille=dict(jupe=(1, .895), devantD=(.35, 1.12), devant=(.50, 1.12), devantG=(.65, 1.12), coteG=(1.3605, 1.12), dosG=(1.4665, 1.12), dosD=(1.5335, 1.12), coteD=(1.6395, 1.12)))

# Toiles : deux robes de base à manches longues, sans col, coupées trop longues exprès. L'atelier les retaille dans le navigateur d'après un dessin.
# `droite` va des épaules aux chevilles d'un seul tenant ; `evasee` a une couture à la taille et une jupe en cercle.
# `coupes` : ce que la largeur gagne à l'ourlet, ou une forme moulée comme dans COUPES ; `jupe` : ouverture du patron (π = demi-cercle).
CREPE = dict(masse=.190, tension=20, biais=1.5, flexion=1.2)
MANCHE = dict(bras=.158, tete=-.034, manche=.574, poignet=.100, coude=[(.132, .30), (.118, .455), (.104, .52)])
RAS = dict(haut=1.500, encolure=.083, creux=.066, nuque=.026, epaule=(.184, 1.450), aisselle=(.2335, 1.262), carrure=.163)
TOILES = {
    'droite': dict(
        buste=dict(RAS, taille=(.234, 1.10), ourlet=(.270, .085)), manche=MANCHE, tissu=CREPE, maille=.0145,
        coupes=dict(droite=dict(evase=0), cintree=dict(moule=dict(buste=.06, taille=.34)), ample=dict(evase=.85))),
    'evasee': dict(
        buste=dict(RAS, flanc=[(.226, 1.23), (.214, 1.18)], taille=(.212, 1.17), ourlet=(.212, 1.128)), manche=MANCHE, tissu=CREPE, maille=.0145,
        taille=1.195, longueur=1.085, mailleJupe=.017, moule=dict(buste=.06, taille=.45),
        jupe=dict(droite=np.pi, etroite=np.pi * .5, ample=np.pi * 1.5, cercle=np.pi * 2)),
}

# Coupes : largeur ajoutée au buste, à la taille, à l'ourlet et aux manches, en part de la largeur de la coupe droite.
# `cambre` : tissu retiré au creux du dos, qui ferait sinon des plis en travers. `rentre` : ce qui change quand le haut est rentré,
# comme un étalagiste l'épingle ; `serre` : largeur retirée à la ceinture, `blouson` : longueur de tissu gardée au-dessus.
# `moule` : coupe prise sur le mannequin, une fois la droite portée, en part de la distance à l'axe du corps. Rétrécie à plat, elle plisserait aux reins.
COUPES = {
    'droite': dict(buste=0, taille=0, ourlet=0, manche=0, cambre=.008, rentre=dict(serre=-.11, blouson=.016)),
    'ample': dict(buste=.13, taille=.13, ourlet=.10, manche=.11, cambre=0, rentre=dict(serre=-.15, blouson=.028)),
    'cintree': dict(moule=dict(buste=.03, taille=.20), manche=-.06, rentre=dict(blouson=.008)),
}

# Bas : hauteurs réelles, `u` depuis le pli de la jambe, entrejambe du côté négatif. Tracé tailleur pour ce corps :
# bassin fini 91 cm, fourches de 5,2 et 10 cm, couture du dos penchée de 4°, pince de 1,3 cm.
# Sources et calculs : reports/Vêtements réels sur mannequins.md. `fourche`, `hanche`, `cuisse`, `entrejambe` : points des courbes.
DEVANT = dict(
    taille=((-.0910, 1.017), (.1280, 1.017)), resserre=.955,
    fourche=((-.0940, .950), (-.0940, .9130), (-.1140, .8965), (-.1460, .8930)),
    hanche=((.1283, .994), (.1285, .972), (.1285, .950)), cuisse=((.1285, .880), (.1070, .6317), (.1030, .500)))
DOS = dict(
    taille=((-.0615, 1.020), (.1648, 1.015)), resserre=.955, pince=(.0545, .013, .088),
    fourche=((-.0674, .936), (-.0691, .9080), (-.1070, .8900), (-.1674, .8880)),
    hanche=((.1652, .993), (.1652, .972), (.1650, .950)), cuisse=((.1640, .880), (.1180, .6317), (.1130, .500)))
BAS = {
    'trousers': dict(
        pli=1.2, tissu=dict(masse=.260, tension=20, biais=2, flexion=2.5),
        devant=dict(DEVANT, genou=True, entrejambe=((-.1460, .8930), (-.1265, .8272), (-.1060, .6317), (-.1030, .500)), bas=.095, ourlet=.088, cambre=.009),
        dos=dict(DOS, genou=True, entrejambe=((-.1674, .8880), (-.1370, .8210), (-.1160, .6317), (-.1130, .500)), bas=.105, ourlet=.088, cambre=-.008)),
    'shorts': dict(
        pli=0, tissu=dict(masse=.200, tension=20, biais=2, flexion=2.5, soi=True),
        devant=dict(DEVANT, bas=.1300, basDedans=.120, ourlet=.700, plonge=.004),
        dos=dict(DOS, bas=.1670, basDedans=.130, ourlet=.700, plonge=.007)),
}
