# Machine à coudre à pédale : tête émaillée, filets d'or, plateau de noyer, piètement de fonte. Volant et aiguille restent séparés pour tourner et piquer.
import math
from mathutils import Matrix, Vector
from forme import TAU, block, cut, fused, joined, lathe, moved, oval, plate, rounded, spin, spline, sweep, words

DECK = .74
NEEDLE = -.29
FRONT, RIGHT = spin('X', 90), spin('Y', 90)
disc = lambda r, h, e=.003: rounded([(0, 0), (r, 0), (r, h), (0, h)], min(e, h * .4), 3)


def head(m):
    """La tête, coulée d'une pièce : socle, montant galbé, bras, nez."""
    enamel = m['email']
    pillar = sweep('montant', spline([(.3, 0, DECK + .015), (.3, 0, .83), (.285, 0, .95), (.275, 0, 1.06), (.27, 0, 1.13)], 6), lambda t: (.088 - .02 * math.sin(math.pi * min(1, t * 1.15)) + .012 * t, .108 - .035 * math.sin(math.pi * min(1, t * 1.1))), enamel, oval(28, 3), up=(1, 0, 0))
    arm = sweep('bras', spline([(.372, 0, 1.125), (.3, 0, 1.13), (.18, 0, 1.142), (0, 0, 1.146), (-.18, 0, 1.14), (-.3, 0, 1.13), (-.345, 0, 1.128)], 6), lambda t: (.07 - .012 * math.sin(math.pi * t), .078 - .02 * math.sin(math.pi * t) ** .8), enamel, oval(28, 2.7), up=(0, 0, 1))
    nose = sweep('nez', [(NEEDLE, 0, 1.17), (NEEDLE, 0, 1.12), (NEEDLE, 0, 1.03), (NEEDLE, 0, .985)], lambda t: (.062 - .008 * t, .066 - .012 * t), enamel, oval(28, 3.4), up=(1, 0, 0))
    boss = moved(lathe('moyeu', rounded([(0, 0), (.07, 0), (.062, .05), (.05, .062), (0, .062)], .012), enamel, 36), (.355, 0, 1.126), RIGHT)
    flare = block('embase', (.24, .25, .05), enamel, (.3, 0, DECK + .02), .02)
    return fused('tete', enamel, pillar, arm, nose, boss, flare, voxel=.0055, smooth=14, ratio=.24, tile=.4)


def trim(m):
    """Filets dorés, médaillon et nom, posés au ras de l'émail."""
    gold = m['laiton']
    line = lambda pts, r=.0016, closed=True: sweep('filet', pts, lambda t: (r, r), gold, oval(6), up=(.1, .2, 1), closed=closed, tile=(.05, .1))
    parts = []
    for inset, r in ((.018, .0019), (.03, .0011)):
        w, d = .475 - inset, .15 - inset
        corner = rounded([(-w, -d), (w, -d), (w, d), (-w, d)], .03, 5, closed=True)
        parts.append(line([(x, y, DECK + .0165) for x, y in corner], r))
    medal = [(.268 + .044 * math.cos(TAU * i / 48), -.0795, 1.05 + .056 * math.sin(TAU * i / 48)) for i in range(48)]
    parts.append(line(medal, .0022))
    parts.append(moved(lathe('medaillon', disc(.038, .008), gold, 40, (.1, .1)), (.268, -.071, 1.05), FRONT @ spin('Z', 0)))
    for k in range(8):
        a = TAU * k / 8
        parts.append(moved(lathe('perle', disc(.0042, .006, .002), gold, 10), (.268 + .041 * math.cos(a) * .72, -.078, 1.05 + .041 * math.sin(a) * .72), FRONT))
    return parts


def fittings(m, font):
    """Plaque de nez, tension, pied-de-biche, plaque d'aiguille, broche, leviers."""
    steel, gold = m['acier'], m['laiton']
    face = moved(plate('plaque', [(x * .047, z * .085) for x, z in oval(36, 3.2)], .008, steel, .0025, tile=.2), (NEEDLE, -.0665, 1.085))
    scroll = [moved(sweep('volute', [(s * (.004 + .0017 * i ** .95) * math.cos(i * .42), 0, (.004 + .0017 * i ** .95) * math.sin(i * .42)) for i in range(20)], lambda t: (.0013, .0013), gold, oval(6), up=(0, 1, .1), tile=(.03, .1)), (NEEDLE + s * .003, -.0715, 1.085 + s * .036)) for s in (-1, 1)]
    dial = [moved(lathe('disque', disc(r, h), k, 40, (.1, .1)), (NEEDLE + .11, y, 1.105), FRONT) for r, h, y, k in ((.028, .012, -.05, gold), (.026, .004, -.066, steel), (.026, .004, -.0715, steel), (.008, .036, -.06, gold))]
    dial.append(moved(lathe('ecrou', rounded([(0, 0), (.0135, 0), (.0135, .014), (0, .016)], .002), gold, 60, (.05, .05), lambda a: 1 + .05 * math.cos(20 * a)), (NEEDLE + .11, -.086, 1.105), FRONT))
    throat = block('plaque_aiguille', (.15, .11, .005), steel, (NEEDLE, -.01, DECK + .0175), .0018, 2, .2)
    slide = block('glissiere', (.1, .105, .004), steel, (NEEDLE - .1285, -.01, DECK + .017), .0015, 2, .2)
    shank = moved(lathe('tige_pied', disc(.0068, .235), steel, 18, (.05, .2)), (NEEDLE, .03, DECK + .028))
    foot = [block('pied', (.03, .085, .007), steel, (NEEDLE, -.022, DECK + .026), .003, 3, .1), block('talon', (.02, .02, .05), steel, (NEEDLE, .03, DECK + .045), .004, 3, .1)]
    for s in (-1, 1):
        foot.append(sweep('semelle', spline([(NEEDLE + s * .009, .0, DECK + .025), (NEEDLE + s * .0095, -.05, DECK + .025), (NEEDLE + s * .0085, -.078, DECK + .036)], 5), lambda t: (.0055, .003), steel, oval(8, 3), up=(0, 0, 1), tile=(.05, .1)))
    pin = [moved(lathe('broche', rounded([(0, 0), (.024, 0), (.024, .007), (.0055, .011), (.0055, .19), (0, .195)], .002), steel, 24, (.05, .2)), (.18, 0, 1.206))]
    guide = [moved(lathe('passe_fil', rounded([(0, 0), (.011, 0), (.009, .009), (.003, .014), (.003, .034), (.0065, .038), (.0065, .046), (0, .048)], .0015), steel, 18), (x, 0, z)) for x, z in ((.03, 1.2), (-.2, 1.198))]
    lever = [sweep('releveur', spline([(NEEDLE - .035, -.066, 1.08), (NEEDLE - .05, -.09, 1.1), (NEEDLE - .04, -.1, 1.15)], 6), lambda t: (.0042, .0055 - .002 * t), steel, oval(10), tile=(.05, .1)),
             sweep('point', spline([(.268, -.098, .885), (.268, -.125, .88), (.268, -.142, .862)], 6), lambda t: (.0052, .0052 + .002 * t), steel, oval(10), up=(1, 0, 0), tile=(.05, .1)),
             moved(block('fente_point', (.034, .006, .12), gold, (0, 0, 0), .003, 3, .1), (.268, -.097, .885))]
    name = moved(words('nom', 'Prêt-à-Vivre', font, .1, gold, .0024, .30), (-.03, -.0725, 1.146))
    return [face, *scroll, *dial, throat, slide, shank, *foot, *pin, *guide, *lever, name]


def wheel(m):
    """Volant cerclé de laiton, six rayons galbés, axe le long de X et pivot au centre."""
    rim = [(.150 + .017 * x + .003, .0165 * y) for x, y in oval(20, 2.6)]
    parts = [lathe('jante', [*rim, rim[0]], m['email'], 72, (.4, .1)), lathe('jonc', rounded([(.169, -.007), (.1735, -.005), (.1735, .005), (.169, .007)], .0015, 2), m['laiton'], 72, (.4, .1)),
             lathe('moyeu', rounded([(0, -.03), (.03, -.03), (.036, -.02), (.036, .02), (.03, .036), (.02, .04), (.018, .055), (0, .057)], .004), m['laiton'], 36, (.1, .1))]
    for k in range(6):
        a = TAU * k / 6
        points = [(r * math.cos(a + w), r * math.sin(a + w), 0) for r, w in ((.03, 0), (.065, .1), (.105, .1), (.142, 0))]
        parts.append(sweep('rayon', spline(points, 5), lambda t: (.0065 + .005 * abs(2 * t - 1) ** 2, .0075), m['email'], oval(10), up=(0, 0, 1), tile=(.05, .1)))
    return moved(joined('machine_volant', *parts), (0, 0, 0), RIGHT)


def needle_bar(m):
    """Barre et aiguille : l'origine est la pointe."""
    steel = m['acier']
    return joined('machine_aiguille',
                  lathe('barre', rounded([(0, .078), (.0105, .078), (.0105, .3), (0, .3)], .002), steel, 20, (.05, .2)),
                  lathe('pince', rounded([(.0105, .078), (.0165, .08), (.0165, .108), (.0105, .11)], .002), m['laiton'], 24, (.05, .1)),
                  moved(lathe('vis', disc(.0062, .018), m['laiton'], 16), (.014, 0, .094), RIGHT),
                  lathe('aiguille_machine', [(0, 0), (.0014, .006), (.0026, .018), (.003, .04), (.0046, .048), (.0046, .08), (0, .08)], steel, 12, (.05, .1)))


def table(m):
    wood, gold = m['noyer'], m['laiton']
    top = [block('plateau', (1.27, .6, .046), wood, (0, 0, DECK - .031), .014, 5, .8), block('ceinture', (1.13, .47, .07), wood, (0, 0, DECK - .088), .008, 3, .8)]
    for s in (-1, 1):  # deux tiroirs de façade, moulurés
        top.append(block('tiroir', (.33, .022, .052), wood, (s * .35, -.24, DECK - .088), .006, 3, .5))
    knobs = [moved(lathe('bouton_tiroir', rounded([(0, 0), (.011, 0), (.006, .008), (.0065, .016), (.0145, .024), (.0145, .031), (0, .036)], .003), gold, 24, (.05, .05)), (s * .35, -.25, DECK - .088), FRONT) for s in (-1, 1)]
    inlay = sweep('incrustation', [(x, y, DECK - .0075) for x, y in rounded([(-.6, -.265), (.6, -.265), (.6, .265), (-.6, .265)], .03, 5, closed=True)], lambda t: (.0022, .0012), gold, oval(6), up=(0, 0, 1), closed=True, tile=(.05, .1))
    bed = block('socle', (.95, .30, .03), m['email'], (0, 0, DECK + .0005), .012, 5, .4)
    return [*top, *knobs, inlay, bed]


def treadle(m):
    """Piètement de fonte : deux flancs en volutes, une entretoise en X, la pédale ajourée et sa roue."""
    iron, parts = m['fonte'], []
    rod = lambda pts, w=.0135, h=.009, n=4, up=(1, 0, 0): parts.append(sweep('fonte', spline(pts, n), lambda t: (w, h), iron, oval(8, 3), up=up, tile=(.1, .3)))
    for s in (-1, 1):
        x = s * .47
        for k in (-1, 1):
            rod([(x, k * .2, .655), (x, k * .19, .56), (x, k * .115, .42), (x, k * .095, .3), (x, k * .16, .17), (x, k * .225, .075), (x, k * .25, .022)], .0165, .011, 5)
            rod([(x, k * (.02 + .0155 * i ** .75 * abs(math.cos(i * .5 + .4))) * 1.6, .52 + .012 * i ** .8 * math.sin(i * .5 + .4)) for i in range(13)], .0085, .007, 3)
            parts.append(moved(lathe('patin', rounded([(0, 0), (.036, 0), (.036, .01), (.018, .022), (0, .024)], .004), iron, 28), (x, k * .25, 0)))
        rod([(x, -.198, .64), (x, 0, .628), (x, .198, .64)], .0135, .012)
        rod([(x, -.108, .36), (x, 0, .375), (x, .108, .36)], .010, .008)
        rod([(x, -.165, .165), (x, -.08, .215), (x, 0, .165), (x, .08, .215), (x, .165, .165)], .010, .008)
    for s in (-1, 1):
        rod([(-s * .47, .12, .31), (-s * .2, .14, .36), (0, .145, .41), (s * .2, .14, .47), (s * .47, .16, .56)], .0095, .012, 6, (0, 1, 0))
    parts.append(moved(lathe('rosace', rounded([(0, 0), (.05, 0), (.055, .008), (.045, .02), (.02, .026), (0, .027)], .004), iron, 40, turn=lambda a: 1 + .05 * math.cos(10 * a)), (0, .125, .41), FRONT))
    axle = [moved(lathe('axe', disc(.0085, .94), m['acier'], 16, (.05, .3)), (-.47, .03, .12), RIGHT)]
    tread = plate('pedale', [(a * .23, b * .13) for a, b in oval(40, 5)], .014, iron, .003, [[(cx + .021 * a, cz + .042 * b) for a, b in oval(10, 2.4)] for cx in (-.156, -.104, -.052, 0, .052, .104, .156) for cz in (-.054, .054)], tile=.3, plane='XY', resolution=1)
    parts.append(moved(tread, (0, -.02, .13), spin('X', 9)))
    crank = [(.147 + .013 * a, .011 * b) for a, b in oval(14, 3)]
    parts.append(moved(lathe('roue_fonte', [*crank, crank[0]], iron, 64, (.3, .1)), (.405, .09, .3), RIGHT))
    for k in range(3):
        parts.append(moved(block('bras_roue', (.29, .014, .011), iron, r=.003, tile=.2), (.405, .09, .3), RIGHT @ spin('Z', 60 * k + 12)))
    parts.append(moved(lathe('axe_roue', disc(.02, .07), iron, 24), (.4, .09, .3), RIGHT))
    parts.append(moved(lathe('axe_support', disc(.011, .09), iron, 18), (.395, .09, .3), RIGHT))
    belt = [sweep('courroie', [(.405, .09 + y0, .3 + .02), (.43, y1, .8), (.46, y1, 1.1)], lambda t: (.0045, .0045), m['gomme'], oval(8), up=(1, 0, 0), tile=(.05, .1)) for y0, y1 in ((-.147, -.12), (.147, .12))]
    return [*parts, *axle, *belt]


def machine(m, font=None):
    by = {}
    frame = joined('machine_corps', head(m), *trim(m), *fittings(m, font), *table(m), *treadle(m))
    path = spline([(.14, -.03, 1.36), (.03, -.004, 1.246), (-.2, -.004, 1.243), (NEEDLE + .1, -.075, 1.115), (NEEDLE + .085, -.09, 1.09), (NEEDLE + .02, -.082, 1.16), (NEEDLE - .038, -.103, 1.15), (NEEDLE - .012, -.085, 1.0), (NEEDLE, -.026, .86), (NEEDLE, -.022, .79)], 8)
    yarn = sweep('machine_fil', path, lambda t: (.0026, .0026), m['fil'], oval(6), up=(.2, 1, .1), tile=(.03, .05))
    return [frame, wheel(m), needle_bar(m), yarn]
