# Fiches de coupe du vestiaire : jupes, pantalons, hauts à manches travaillées, vestes et manteaux. Mètres et hauteurs réelles.
# Elles sont à part de fiches.py : chaque pièce part dans son propre fichier, chargé quand on la choisit.
import numpy as np

from fiches import DEVANT, DOS

CREPE = dict(masse=.190, tension=20, biais=1.5, flexion=1.2)
MOUSSELINE = dict(masse=.110, tension=16, biais=1, flexion=.5)
LAINAGE = dict(masse=.280, tension=30, biais=4, flexion=14)

# Jupes. `tour` : [(hauteur, tour du patron)] ; `None` : le tour du corps, plus `aisance`. Entre deux hauteurs, le bord du panneau est une courbe douce.
# `panneaux` : nombre impair, avec une couture au milieu du dos et un panneau centré devant. `bas` : hauteur de l'ourlet selon la part du tour
# (0 devant, .25 à gauche, .5 au dos) ; `traine` : longueur posée au sol au milieu du dos ; `fente` : haut de la fente du dos.
JUPES = {
    'crayon': dict(panneaux=5, tour=[(1.017, None), (.93, .938), (.86, .938), (.70, .895), (.47, .862)], bas=.47, fente=.66, tissu=LAINAGE, maille=.0125),
    'sirene': dict(panneaux=7, tour=[(1.017, None), (.93, .945), (.86, .945), (.70, .900), (.56, .885), (.46, 1.02), (.30, 1.62), (.03, 2.75)], bas=.050, tissu=CREPE, maille=.0145),
    'godets': dict(panneaux=9, tour=[(1.017, None), (.95, .935), (.89, 1.00), (.75, 1.55), (.48, 2.95)], bas=.48, tissu=CREPE, maille=.0145),
    'asymetrique': dict(panneaux=7, tour=[(1.017, None), (.95, .935), (.88, 1.00), (.62, 1.62), (.22, 2.55)], bas=[(0, .60), (.25, .67), (.5, .44), (.75, .24), (1, .60)], tissu=MOUSSELINE, maille=.0145),
    'traine': dict(panneaux=9, tour=[(1.017, None), (.93, .945), (.86, .955), (.70, 1.06), (.03, 2.35), (-.65, 5.50)], bas=.022, traine=.62, tissu=CREPE, maille=.0165),
    # Empiècement ajusté (longueur, tour), puis volants : (longueur, tour du tissu, tour de la silhouette au bas). `fronce` : largeur de tissu d'une fronce.
    'etages': dict(empiecement=(.17, .985), volants=[(.21, 1.46, 1.24), (.23, 1.95, 1.62), (.25, 2.60, 2.10)], fronce=.075, tissu=CREPE, maille=.0125),
    # Plissé : nombre de plis, largeur d'une face, et tour de la silhouette de la hanche à l'ourlet.
    'plissee': dict(plis=36, face=.024, tour=[(.90, 1.00), (.70, 1.18), (.47, 1.42)], bas=.47, tissu=dict(CREPE, flexion=5), maille=.012),
}

# Les deux autres mains de la tissuthèque. Une soie coule en plis fins et serrés ; un cuir, un denim, un tulle tiennent debout en quelques grands plis.
# La même pièce est refaite dans chacune : mêmes points, autre tombé. Le crayon est déjà raide, l'asymétrique déjà fluide.
MAINS = {
    'fluide': dict(masse=.125, tension=16, biais=.8, flexion=.22),
    'raide': dict(masse=.300, tension=34, biais=6, flexion=26, qualite=32),
}
# Là où cette main ne tient pas : un pli couché trop raide se rouvre en battant, une pince de pantalon trop raide ne se ferme plus.
MAINS_PROPRES = {
    'plissee-raide': dict(masse=.220, tension=24, biais=3, flexion=9, qualite=32),
}

# Pantalons, tracés sur le même bassin que le droit de fiches.py. Le cigarette s'arrête à la cheville, le large frôle le sol.
FLUIDE = dict(masse=.220, tension=20, biais=1.5, flexion=1.6, soi=True)
PANTALONS = {
    'cigarette': dict(
        pli=1.2, tissu=dict(masse=.260, tension=20, biais=2, flexion=3),
        devant=dict(DEVANT, genou=True, cuisse=((.1285, .880), (.1015, .6317), (.0950, .500)), entrejambe=((-.1460, .8930), (-.1235, .8272), (-.1000, .6317), (-.0950, .500)), bas=.0790, ourlet=.150, cambre=.004),
        dos=dict(DOS, genou=True, cuisse=((.1640, .880), (.1125, .6317), (.1050, .500)), entrejambe=((-.1674, .8880), (-.1340, .8210), (-.1105, .6317), (-.1050, .500)), bas=.0890, ourlet=.150, cambre=-.004)),
    'large': dict(
        pli=1.0, tissu=FLUIDE,
        devant=dict(DEVANT, genou=True, cuisse=((.1300, .880), (.1390, .6317), (.1420, .500)), entrejambe=((-.1460, .8930), (-.1400, .8272), (-.1370, .6317), (-.1370, .500)), bas=.1470, basDedans=.1400, ourlet=.044, cambre=.007),
        dos=dict(DOS, genou=True, cuisse=((.1660, .880), (.1600, .6317), (.1580, .500)), entrejambe=((-.1674, .8880), (-.1580, .8210), (-.1520, .6317), (-.1500, .500)), bas=.1610, basDedans=.1520, ourlet=.044, cambre=-.007)),
}

# Hauts à manches travaillées. Mêmes repères que dans fiches.py. `poignetHaut`, `poignetBas`, `tourPoignet` : poignet rapporté où la manche se fronce ; `bourre` : papier de soie dans la manche (place le long du bras, demi-tour) ;
# plus l'encolure est large, plus `haut` descend : il suit la pente de l'épaule, sinon le tissu en trop se chiffonne près du cou.
# `encolureDevant`, `encolureDos`, `cran` : couture raglan ; `decale` : la manche raglan remonte jusqu'au col, on la descend d'autant sur la feuille de patron.
VOILE = dict(masse=.105, tension=18, biais=1.2, flexion=.9)
BALLON = [(.172, .24), (.200, .36), (.212, .47), (.198, .545)]
HAUTS_PLUS = {
    'chemisier': dict(
        buste=dict(haut=1.500, encolure=.083, creux=.068, nuque=.026, epaule=(.176, 1.450), aisselle=(.2425, 1.264), carrure=.162, taille=(.232, 1.09), ourlet=(.252, .835), arrondi=.020, dos=.012),
        manche=dict(bras=.164, tete=-.036, manche=.565, poignet=.186, coude=BALLON, largeurs=[(0, .164), *((t, u) for u, t in BALLON), (.565, .186)], poignetHaut=.512, poignetBas=.566, tourPoignet=.097,
                    bourre=[(.17, .070), (.24, .120), (.34, .150), (.43, .164), (.465, .140), (.490, .085)]),
        tissu=dict(VOILE, couture=14), col='montant', boutons=[(0, y) for y in (1.402, 1.327, 1.252, 1.177, 1.102, 1.027, .952, .877)], raide=dict(patte=(0, .70), bas=0)),
    'blouse': dict(
        buste=dict(haut=1.487, encolure=.104, creux=.099, nuque=.020, epaule=(.182, 1.450), aisselle=(.2415, 1.264), carrure=.163, taille=(.232, 1.09), ourlet=(.256, .835)),
        manche=dict(bras=.160, tete=-.034, manche=.520, poignet=.232, coude=[(.138, .25), (.142, .31), (.180, .41)]), tissu=VOILE, col='gansé'),
    'raglan': dict(
        buste=dict(haut=1.492, encolure=.092, creux=.084, nuque=.022, epaule=(.186, 1.450), aisselle=(.2385, 1.262), carrure=.165, taille=(.233, 1.09), ourlet=(.248, .822)),
        manche=dict(bras=.162, tete=-.032, manche=.415, poignet=.124, coude=[(.145, .26), (.134, .35)], encolureDevant=.045, encolureDos=.032, cran=.60, decale=.115),
        tissu=dict(masse=.200, tension=12, biais=1.5, flexion=2.2), col='cote'),
}

# Bustier baleiné, moulé comme le corsage de la robe et prolongé jusqu'aux hanches, par-dessus la taille du bas.
# `bas` : hauteur de l'ourlet selon la part du tour ; `dessus` : aisance de plus là où il recouvre le bas.
BUSTIER = dict(
    aisance=.0035, dessus=.0045, maille=.0115, tissu=dict(masse=.190, tension=20, biais=1.5, flexion=1.2),
    haut=np.array([(0, 1.356), (.035, 1.370), (.07, 1.388), (.11, 1.384), (.17, 1.368), (.25, 1.352), (.34, 1.336), (.5, 1.326)]),
    bas=np.array([(0, .958), (.05, .975), (.12, .998), (.25, 1.012), (.38, 1.004), (.5, .990)]),
    princesse=[(.066, .95), (.050, 1.10), (.046, 1.195), (.050, 1.28), (.057, 1.35), (.062, 1.39)], princesseDos=[(.074, .95), (.050, 1.10), (.042, 1.195), (.052, 1.28), (.066, 1.35), (.070, 1.39)],
    feuille=dict(devantD=(.325, 1.12), devant=(.50, 1.12), devantG=(.675, 1.12), coteG=(1.320, 1.12), dosG=(1.4600, 1.12), dosD=(1.5400, 1.12), coteD=(1.680, 1.12)))

# Vestes et manteaux, cousus par-dessus la chemise rentrée et le pantalon. Le devant est d'un seul morceau, ouvert en V jusqu'au bouton puis sous lui :
# `croise` : bas du V et haut de l'ouverture du bas ; `ecart` : demi-ouverture à l'ourlet ; `coin` : arrondi du devant.
# `revers` : largeur du col selon le chemin parcouru depuis le bas du V, de 0 à 1 (milieu de la nuque) ; `cran` : place de l'entaille d'un col tailleur ; `pied` : hauteur du col à la nuque.
DRAP = dict(masse=.300, tension=30, biais=4, flexion=12, couture=12)
VESTES = {
    'blazer': dict(
        buste=dict(haut=1.506, encolure=.090, nuque=.024, epaule=(.194, 1.460), aisselle=(.2640, 1.250), carrure=.176, taille=(.2350, 1.10), ourlet=(.2700, .800)),
        croise=(1.165, 1.045), ecart=.046, coin=.055, maille=.0140,
        manche=dict(bras=.180, tete=-.040, manche=.560, poignet=.130, coude=[(.158, .30), (.142, .45)]),
        tissu=DRAP, col='tailleur', revers=[(0, .004), (.10, .034), (.30, .072), (.46, .090)], collet=[(.46, .060), (.70, .064), (1, .062)], cran=.46, pied=.026, boutons=[(0, 1.128)]),
    'manteau': dict(
        buste=dict(haut=1.508, encolure=.092, nuque=.024, epaule=(.198, 1.462), aisselle=(.2740, 1.244), carrure=.180, taille=(.2620, 1.08), ourlet=(.3150, .480)),
        croise=(1.100, .930), ecart=.030, coin=.020, maille=.0165,
        manche=dict(bras=.188, tete=-.042, manche=.572, poignet=.146, coude=[(.168, .30), (.156, .45)]),
        tissu=dict(DRAP, masse=.380, flexion=14), col='chale', revers=[(0, .004), (.08, .036), (.25, .082), (.48, .098), (.70, .088), (1, .074)], pied=.028, boutons=[(0, 1.055)]),
}
