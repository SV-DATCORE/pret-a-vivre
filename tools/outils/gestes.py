# Les gestes de la table lumineuse, posés en images clés dans Blender puis relevés à cadence fixe : le site n'a plus qu'à les jouer.
import bpy

RATE = 60  # images par seconde
LINEAR, SMOOTH = 'LINEAR', 'BEZIER'


def curve(name, keys, kind=SMOOTH, loop=False):
    """Courbe d'animation passant par des clés (instant en secondes, valeur). `loop` : la fin s'enchaîne avec le début."""
    action = bpy.data.actions.new(name)
    slot = action.slots.new(id_type='OBJECT', name=name)
    bag = action.layers.new('geste').strips.new(type='KEYFRAME').channelbag(slot, ensure=True)
    line = bag.fcurves.new('location', index=0)
    # Une boucle se prolonge d'un tour de chaque côté : ses tangentes se raccordent.
    period = keys[-1][0]
    every = [(t + lap * period, v) for lap in (-1, 0, 1) for t, v in (keys[:-1] if lap < 1 else keys)] if loop else keys
    for t, v in every:
        point = line.keyframe_points.insert(t * RATE, v, options={'FAST'})
        point.interpolation = kind
        point.handle_left_type = point.handle_right_type = 'AUTO' if loop else 'AUTO_CLAMPED'
    line.keyframe_points.sort()
    line.keyframe_points.handles_recalc()
    return line, period


def sampled(name, keys, **how):
    line, period = curve(name, keys, **how)
    count = round(period * RATE)
    return [round(line.evaluate(i), 5) for i in range(count + 1)]


def gestures():
    """Un canal par geste. Longueurs en mètres, angles en degrés, parts entre 0 et 1."""
    return {
        # La table monte du plancher, dépasse un peu, se pose ; puis son plateau bascule vers le visiteur.
        'table_monte': sampled('table_monte', [(0, 0), (.12, .015), (.62, .9), (.84, 1.018), (1.05, .996), (1.2, 1)]),
        'table_penche': sampled('table_penche', [(0, 0), (.72, 0), (1.18, 15.4), (1.42, 13.4), (1.6, 14)]),
        # Le tube s'allume en deux hésitations.
        'lampe': sampled('lampe', [(0, 0), (.04, .55), (.08, .1), (.2, .06), (.24, .7), (.29, .22), (.4, .3), (.62, .93), (.8, 1)]),
        # Le dessin descend, se cabre sur l'air, touche par son bord proche et s'étale.
        'feuille_haut': sampled('feuille_haut', [(0, 1.15), (.35, .56), (.7, .16), (.95, .018), (1.05, 0), (1.3, 0)]),
        'feuille_pente': sampled('feuille_pente', [(0, 34), (.35, 17), (.7, 6.5), (.95, 1.2), (1.1, 0), (1.3, 0)]),
        'feuille_courbe': sampled('feuille_courbe', [(0, .55), (.3, 1), (.62, .5), (.92, .34), (1.14, -.05), (1.3, 0)]),
        # Un coup de ciseaux : les lames s'ouvrent en avançant, se ferment en mordant, les anneaux se soulèvent, le poignet roule un peu.
        'ciseaux_ouvre': sampled('ciseaux_ouvre', [(0, 4), (.09, 13), (.17, 19), (.25, 16), (.36, 4)], loop=True),
        'ciseaux_avance': sampled('ciseaux_avance', [(0, 0), (.09, .2), (.19, .1), (.28, -.13), (.36, 0)], loop=True),
        'ciseaux_leve': sampled('ciseaux_leve', [(0, 8), (.12, 11.5), (.24, 9.5), (.36, 8)], loop=True),
        'ciseaux_roule': sampled('ciseaux_roule', [(0, 0), (.1, 2.2), (.26, -1.8), (.36, 0)], loop=True),
        # Une pièce coupée frémit, se décolle par le haut, puis prend son envol.
        'piece_vole': sampled('piece_vole', [(0, 0), (.12, .012), (.2, .004), (.5, .16), (.95, .74), (1.25, 1.012), (1.4, 1)]),
        # Le fil tire : deux petites secousses, puis les bords se joignent.
        'fil_serre': sampled('fil_serre', [(0, 0), (.22, .34), (.32, .28), (.52, .72), (.6, .68), (.8, 1.0), (.9, 1)]),
    }
