# Petits outils : bouton, bobines, aiguille, tambour, cintre, épingles, dé, mètre, raclette, ciseaux, pelote, boîte, craies, fer, découd-vite, roulette, perroquet.
import math
from mathutils import Matrix, Vector
from forme import TAU, block, cut, freeze, joined, lathe, moved, oval, painted, plate, pose, rounded, spin, spline, sweep
from matieres import rgb

ring = lambda n: [(math.cos(TAU * i / n), math.sin(TAU * i / n)) for i in range(n)]
ball = lambda r, z=0, n=12: [(r * math.sin(math.pi * i / n), z - r * math.cos(math.pi * i / n)) for i in range(n + 1)]


def buttons(m):
    rim = [(0, 0), (.93, 0), (.985, .012), (1, .036), (1, .068), (.985, .092), (.95, .102), (.9, .102), (.872, .094), (.85, .08), (.82, .077), (.79, .0755), (.775, .071), (.76, .0755), (.4, .073), (0, .072)]
    b = lathe('bouton', rounded(rim, .012, 2), m['bouton'], 96, (1.6, 1.6))
    drills = [lathe('foret', [(0, -.1), (.135, -.1), (.135, .3), (0, .3)], m['bouton'], 40) for _ in range(4)]
    for d, (x, y) in zip(drills, ((.46, .46), (-.46, .46), (-.46, -.46), (.46, -.46))):
        moved(d, (x, y, 0))
    return [cut(b, *drills, r=.011)]


def spools(m):
    half = [(.24, .60), (.24, .165), (.262, .142), (.36, .11), (.372, .098), (.386, .110), (.45, .092), (.488, .078), (.5, .058), (.5, .03), (.482, .008), (.44, 0), (.13, 0), (.09, .012)]
    shape = rounded([*reversed(half), *[(r, 1.2 - z) for r, z in half[1:]], half[-1]], .007, 2)
    wood = lathe('bobine_bois', shape, m['bois'], 56, (.55, .55), upright=True)
    bulge = [(.385 + .012 * math.sin(i / 34 * 9) * (1 - abs(i / 17 - 1)) - .05 * abs(i / 17 - 1) ** 7, .152 + .896 * i / 34) for i in range(35)]
    return [wood, lathe('bobine_fil', [(.2, .15), *bulge, (.2, 1.05)], m['fil'], 56, (.4, .225))]


def needles(m):
    needle = lathe('aiguille', [(0, 0), (.0022, .012), (.0046, .045), (.0075, .1), (.0112, .23), (.0134, .43), (.014, .7), (.0138, .86), (.0128, .955), (.0098, .985), (.005, .997), (0, 1)], m['acier'], 28, (.05, .25))
    for v in needle.data.vertices:  # la tête s'aplatit et s'élargit autour du chas
        k = max(0, min(1, (v.co.z - .82) / .06))
        v.co.x, v.co.y = v.co.x * (1 + .22 * k), v.co.y * (1 - .28 * k)
    slot = [(.0052 * x, .915 + math.copysign(.036, z) + .0052 * z) for x, z in ring(20)]
    cut(needle, plate('chas', slot, .1, m['acier'], 1e-4), r=.0011)
    head = lathe('epingle_tete', ball(.05, 1, 14), m['tete'], 26)
    return [needle, head, lathe('epingle_tige', [(0, 0), (.0022, .012), (.0062, .06), (.0074, .16), (.0074, .98)], m['acier'], 10, (.05, .25))]


def hoop(m):
    inner = rounded([(.955, -.036), (.985, -.041), (.998, -.03), (.998, .03), (.985, .041), (.955, .036)], .006, closed=True)
    outer = rounded([(1.006, -.036), (1.022, -.046), (1.05, -.044), (1.064, -.028), (1.064, .028), (1.05, .044), (1.022, .046), (1.006, .036)], .006, closed=True)
    a = lathe('tambour_int', [*inner, inner[0]], m['hetre'], 112, (1.6, .5))
    b = cut(lathe('tambour_ext', [*outer, outer[0]], m['hetre_fonce'], 112, (1.6, .5)), block('trait', (.05, .4, .3), m['hetre'], (0, 1.06, 0), .001), r=.004)
    brass = m['laiton']
    parts = []
    for s in (-1, 1):  # équerres vissées sur chaque bout du cercle
        parts += [block('patte', (.018, .115, .062), brass, (s * .038, 1.112, 0), .006), block('semelle', (.12, .014, .062), brass, (s * .094, 1.067, 0), .005)]
        parts.append(moved(lathe('tete_vis', [(0, .012), (.009, .011), (.0145, .006), (.016, 0)], brass, 20), (s * .118, 1.074, 0), spin('X', -90)))
    pitch = [(.0105 + .0018 * (i % 2), -.13 + i * .0052) for i in range(52)]
    parts.append(moved(lathe('tige_filetee', [(0, -.135), *pitch, (0, .142)], brass, 18), (0, 1.135, 0), spin('Y', 90)))
    knurl = lambda a: 1 + .035 * math.cos(30 * a)
    parts.append(moved(lathe('molette', rounded([(0, 0), (.02, 0), (.022, .012), (.04, .014), (.042, .022), (.042, .042), (.038, .05), (.016, .052), (0, .05)], .003), brass, 120, (.1, .1), knurl), (.05, 1.135, 0), spin('Y', 90)))
    return [a, b, joined('tambour_vis', *parts)]


def hanger(m):
    path = spline([(-.2, 0, -.082), (-.186, 0, -.056), (-.12, 0, -.019), (-.045, 0, .008), (0, 0, .013), (.045, 0, .008), (.12, 0, -.019), (.186, 0, -.056), (.2, 0, -.082)], 7)
    arms = sweep('cintre_bois', path, lambda t: (.0105 + .007 * abs(2 * t - 1) ** 3, .0165 - .004 * abs(2 * t - 1) ** 4), m['bois'], oval(18, 2.6), tile=(.12, .3))
    hook = sweep('crochet', spline([(0, 0, .01), (0, 0, .06), (0, 0, .09), (.026, 0, .105), (.047, 0, .138), (.028, 0, .18), (-.014, 0, .184), (-.037, 0, .156), (-.034, 0, .134)], 8), lambda t: (.0032, .0032), m['acier'], oval(10), tile=(.05, .1))
    end = moved(lathe('bout', ball(.0048, 0, 8), m['acier'], 12), (-.034, 0, .132))
    collar = lathe('virole', rounded([(.0034, .012), (.011, .024), (.0115, .028), (.006, .032), (.0055, .042), (.0034, .043)], .001, 2), m['acier'], 20)
    return [arms, joined('cintre_crochet', hook, end, collar)]


def thimble(m):
    shell = rounded([(0, .985), (.17, .978), (.275, .935), (.335, .855), (.355, .76), (.395, .5), (.43, .16), (.438, .1), (.462, .088), (.472, .055), (.462, .015), (.442, .002), (.418, .012), (.41, .1), (.37, .5), (.325, .78), (.25, .88), (0, .93)], .012)
    length = sum(math.dist(a, b) for a, b in zip(shell, shell[1:]))
    outside = 0.
    for a, b in zip(shell, shell[1:]):
        outside += math.dist(a, b)
        if b[1] < .02:
            break
    return [lathe('de', shell, m['de'], 72, (100, outside))]


def tape(m):
    case = lathe('boitier', rounded([(0, -.12), (.4, -.12), (.44, -.105), (.47, -.11), (.5, -.085), (.5, .085), (.47, .11), (.44, .105), (.4, .12), (0, .12)], .012), m['laque'], 72, (.8, .8))
    boss = lathe('bossette', rounded([(.0, .165), (.1, .163), (.135, .15), (.15, .128), (.19, .124), (.195, .115)], .006), m['laiton'], 48)
    edge = [lathe('jonc', [(.5 + .012 * math.cos(TAU * i / 10), s * .097 + .012 * math.sin(TAU * i / 10)) for i in range(11)], m['laiton'], 72) for s in (-1, 1)]
    path = spline([(.42, .27, 0), (.52, .1, 0), (.6, -.14, 0), (.72, -.33, 0), (.95, -.41, 0), (1.2, -.4, 0), (1.45, -.36, 0)], 12)
    band = sweep('boitier_ruban', path, lambda t: (.0035, .085), m['metre'], [(-1, -1), (1, -1), (1, 1), (-1, 1)], up=(0, 0, 1), tile=(1, .4))
    uv = band.data.uv_layers.active.data
    for f in band.data.polygons:  # le tissu gradué occupe toute la largeur, sur ses deux faces
        for i in f.loop_indices:
            uv[i].uv.y = band.data.vertices[band.data.loops[i].vertex_index].co.z / .17 + .5
    return [case, joined('boitier_bouton', boss, *edge), band]


def squeegee(m):
    grip = sweep('raclette_bois', [(-.85, 0, .23), (-.84, 0, .23), *[(x / 10, 0, .23) for x in range(-8, 9)], (.84, 0, .23), (.85, 0, .23)], lambda t: (.05 - .008 * (t < .04 or t > .96), .1 - .01 * (t < .04 or t > .96)), m['bois'], oval(24, 3.2), tile=(.4, .8))
    return [grip, block('raclette_lame', (1.64, .03, .18), m['gomme'], (0, 0, .09), .006, 2)]


def shears(m):
    """Ciseaux de tailleur : deux branches séparées, qui pivotent autour de la vis placée à l'origine."""
    halves = []
    for s, name in ((-1, 'ciseaux_a'), (1, 'ciseaux_b')):
        spine = spline([(.05, 0, .075), (.052, 0, .02), (.046, 0, -.12), (.034, 0, -.3), (.012, 0, -.46), (-.008, 0, -.53)], 7)
        blade = [(p.x, p.z) for p in spine] + [(-.014, -.525), (-.016, -.4), (-.02, -.15), (-.024, -.02), (-.034, .03), (-.03, .07)]
        steel = plate('lame', blade, .019, m['acier'], .003)
        for v in steel.data.vertices:  # évidée vers le tranchant, amincie vers la pointe
            edge = max(0, min(1, (v.co.x + .02) / .05)) if v.co.z < -.02 else 1
            v.co.y *= (.3 + .7 * edge) * (1 - .45 * max(0, -v.co.z) / .53)
        big = s < 0
        w, h, cx, cz = (.082, .15, .128, .345) if big else (.072, .098, .118, .32)
        bow = [(cx + w * math.cos(TAU * i / 40), -.004, cz + h * math.sin(TAU * i / 40)) for i in range(40)]
        loop = sweep('anneau', bow, lambda t: (.0165, .0135 + .004 * math.cos(TAU * t)), m['laiton'], oval(14, 2.4), closed=True, tile=(.08, .2))
        arm = sweep('branche', spline([(.006, 0, .03), (.014, 0, .09), (.03, -.002, .15), (cx - w * .75, -.004, cz - h * .72), (cx - w * .2, -.004, cz - h * .98)], 8), lambda t: (.034 - .02 * t, .0125 + .002 * t), m['laiton'], oval(14, 2.6), tile=(.1, .2))
        half = joined(name, steel, loop, arm)
        # Les deux lames se croisent face contre face : l'une devant, l'autre derrière.
        moved(half, (0, s * .0105, 0), None, (1 if big else -1, 1, 1))
        halves.append(half)
    dome = rounded([(0, .03), (.018, .029), (.03, .022), (.036, .012), (.036, 0)], .003)
    screw = moved(lathe('vis', dome, m['laiton'], 32, (.1, .1)), (0, -.018, 0), spin('X', 90))
    cut(screw, block('fente', (.08, .012, .008), m['laiton'], (0, -.05, 0), .001), r=.0012)
    nut = moved(lathe('ecrou', rounded([(0, .018), (.02, .018), (.028, .012), (.028, 0)], .002), m['laiton'], 6, sharp=.3), (0, .018, 0), spin('X', -90))
    return [*halves, joined('ciseaux_vis', screw, nut)]


def cushion(m):
    dome = [(.36 * math.sin(a), .735 - .2 * math.cos(a)) for a in (math.pi * i / 28 for i in range(29))]
    velvet = lathe('pelote_velours', dome, m['velours'], 96, (.38, .38), sharp=math.pi)
    for v in velvet.data.vertices:
        a, high = math.atan2(v.co.y, v.co.x), (v.co.z - .735) / .2
        seam = abs(math.cos(4 * a)) ** 14
        puff = 1 + .03 * math.cos(8 * a + math.pi) - .085 * seam * (1 - abs(high) ** 6) + .008 * math.sin(a * 3 + high * 4)
        v.co.x, v.co.y = v.co.x * puff, v.co.y * puff
        v.co.z -= .05 * max(0, high) ** 14 + .012 * seam * max(0, high)
    cords = []
    for i in range(8):
        a = TAU * (i / 8)
        line = [(.345 * math.sin(t) * math.cos(a) * .955, .345 * math.sin(t) * math.sin(a) * .955, .735 - .198 * math.cos(t) - .035 * max(0, -math.cos(t)) ** 10) for t in (math.pi * (.1 + .86 * k / 22) for k in range(23))]
        cords.append(sweep('cordon', line, lambda t: (.0062, .0062), m['laiton'], oval(6), tile=(.03, .06)))
    knob = lathe('capiton', rounded([(0, .925), (.02, .922), (.034, .908), (.036, .895), (.03, .885)], .003), m['laiton'], 28)
    foot = lathe('coupelle', rounded([(.2, .545), (.27, .55), (.292, .562), (.298, .585), (.285, .612), (.262, .62)], .006), m['laiton'], 72, (.4, .2))
    steel, pearls = [], []
    tints = [rgb(c) for c in ('#fff3e6', '#c4142b', '#e3e2e7', '#d3125f')]
    for i in range(13):
        a, lean = i * 2.4, .25 + .5 * ((i * 7) % 5) / 5
        d = Vector((math.cos(a) * lean, math.sin(a) * lean, 1)).normalized()
        base, tip = Vector((0, 0, .7)) + d * .1, Vector((0, 0, .7)) + d * (.36 + .08 * math.sin(i * 4))
        steel.append(sweep('tige', [base, (base + tip) / 2, tip], lambda t: (.0036, .0036), m['acier'], oval(8), up=(1, .2, .1), tile=(.03, .2)))
        pearls.append(painted(moved(lathe('perle', ball(.024, 0, 8), m['perle'], 14), tip), tints[i % 4]))
    return [velvet, joined('pelote_metal', knob, foot, *cords, *steel), joined('pelote_perles', *pearls)]


def hatbox(m):
    body = lathe('boite', rounded([(0, 0), (.435, 0), (.45, .012), (.45, .385), (.466, .388), (.468, .4), (.468, .52), (.455, .537), (.4, .54), (0, .54)], .006), m['email'], 96, (.9, .9))
    bands = [lathe('cercle', rounded([(r, z - .013), (r + .007, z - .011), (r + .007, z + .011), (r, z + .013)], .003, 2), m['laiton'], 96, (.5, .1)) for r, z in ((.449, .035), (.449, .355), (.467, .505))]
    clasp = [moved(block('plaque', (.1, .012, .13), m['laiton'], (0, 0, 0), .004), (0, -.472, .42)), moved(lathe('serrure', rounded([(0, .02), (.018, .019), (.026, .01), (.028, 0)], .003), m['laiton'], 24), (0, -.478, .425), spin('X', 90))]
    grips = [moved(sweep('anse', [(.055 * math.cos(math.pi * k / 16), 0, -.07 * math.sin(math.pi * k / 16)) for k in range(17)], lambda t: (.007, .007), m['laiton'], oval(10), tile=(.05, .1)), (s * .46, 0, .3), spin('Z', 90)) for s in (-1, 1)]
    return [body, joined('boite_laiton', *bands, *clasp, *grips)]


def chalks(m):
    corner = [(0, .13), (-.125, -.075), (.125, -.075)]
    outline = [tuple(p) for p in rounded(corner, .035, 6, closed=True)]
    out = []
    for name, tint in (('craie_blanche', '#fff8ee'), ('craie_rose', '#f2a7b5')):
        c = plate(name, outline, .034, m['craie'], .012, tile=.22, plane='XY', resolution=4)
        for v in c.data.vertices:  # arêtes affinées par l'usage
            v.co.z = v.co.z * (1 - .55 * min(1, math.hypot(v.co.x, v.co.y) / .15) ** 3) + .017
        out.append(painted(c, rgb(tint)))
    return out


def iron(m):
    """Fer de tailleur : semelle d'acier, corps de fonte, poignée de noyer sur colonnettes."""
    hull = spline([(.0, 0, .30), (.024, 0, .285), (.08, 0, .185), (.125, 0, .04), (.135, 0, -.12), (.125, 0, -.2)], 8)
    side = [(p.x, p.z) for p in hull]
    outline = [*side, *[(-x, z) for x, z in reversed(side[1:])]]
    sole = plate('semelle', outline, .03, m['acier'], .006, plane='XY', tile=.3)
    moved(sole, (0, 0, .015))
    body = plate('corps', [(x * .93, z * .93) for x, z in outline], .12, m['fonte'], .018, plane='XY', tile=.3, resolution=4)
    for v in body.data.vertices:
        k = (v.co.z + .06) / .12
        v.co.x, v.co.y = v.co.x * (1 - .16 * k), (v.co.y + .02) * (1 - .14 * k) - .02
    moved(body, (0, 0, .09))
    trim = plate('filet', [(x * .955, z * .955) for x, z in outline], .012, m['laiton'], .004, plane='XY', tile=.3)
    moved(trim, (0, 0, .036))
    posts = [moved(lathe('colonnette', rounded([(.024, 0), (.024, .01), (.013, .02), (.011, .05), (.015, .06), (.011, .07), (.012, .125), (.018, .135)], .003), m['laiton'], 24), (0, y, .148)) for y in (.1, -.12)]
    grip = sweep('poignee', spline([(0, .165, .285), (0, .1, .292), (0, -.01, .3), (0, -.12, .292), (0, -.185, .285)], 8), lambda t: (.021 + .009 * math.sin(math.pi * t), .02 + .009 * math.sin(math.pi * t)), m['noyer'], oval(20), up=(1, 0, 0), tile=(.12, .3))
    return [joined('fer', sole, body, trim, *posts, grip)]


def hand_tools(m):
    # Découd-vite : manche laqué, fourche d'acier à perle rouge.
    grip = lathe('manche', rounded([(0, 0), (.014, .002), (.021, .02), (.0225, .12), (.018, .2), (.02, .235), (.016, .26), (.01, .27)], .004), m['laque'], 28, (.2, .2), upright=True)
    collar = lathe('virole', rounded([(.0105, .262), (.0125, .268), (.0125, .285), (.007, .295)], .001, 2), m['laiton'], 24)
    shank = sweep('lame', spline([(0, 0, .28), (0, 0, .34), (.002, 0, .385), (.012, 0, .43), (.016, 0, .47)], 6), lambda t: (.0032 * (1 - .5 * t), .0052 * (1 - .75 * t)), m['acier'], oval(10), tile=(.03, .1))
    prong = sweep('crochet', spline([(.001, 0, .37), (-.008, 0, .392), (-.0125, 0, .415)], 6), lambda t: (.0028, .0035 * (1 - .4 * t)), m['acier'], oval(10), tile=(.03, .1))
    bead = painted(moved(lathe('perle', ball(.0058, 0, 8), m['perle'], 14), (-.013, 0, .419)), rgb('#c4142b'))
    ripper = joined('decoud_vite', grip, collar, shank, prong, bead)
    # Roulette à patron : manche de bois tourné, molette dentée.
    handle = lathe('manche', rounded([(0, 0), (.02, .003), (.029, .03), (.027, .09), (.019, .15), (.022, .2), (.017, .225), (.012, .235)], .005), m['noyer'], 28, (.2, .3), upright=True)
    ferrule = lathe('virole', rounded([(.0125, .225), (.0155, .23), (.0155, .262), (.009, .272)], .0015, 2), m['laiton'], 24)
    fork = [sweep('fourche', spline([(0, 0, .265), (0, s * .009, .285), (0, s * .009, .335), (0, s * .007, .352)], 5), lambda t: (.006, .0022), m['laiton'], oval(8, 4), up=(1, 0, 0), tile=(.03, .1)) for s in (-1, 1)]
    star = [((.047 if i % 2 else .040) * math.cos(TAU * i / 72), (.047 if i % 2 else .040) * math.sin(TAU * i / 72)) for i in range(72)]
    wheel = moved(plate('molette', star, .004, m['acier'], .0012, resolution=1), (0, 0, .345))
    axle = moved(lathe('axe', rounded([(0, -.013), (.006, -.013), (.006, .013), (0, .013)], .0015, 2), m['laiton'], 16), (0, 0, .345), spin('X', 90))
    return [ripper, joined('roulette', handle, ferrule, *fork, wheel, axle)]


def french_curve(m):
    """Perroquet de modéliste : une plaque de bois mince, tout en courbes, percée de deux ouvertures."""
    flat = lambda pts, n=10: [(p.x, p.z) for p in spline([(x, 0, z) for x, z in pts], n, True)]
    edge = flat([(-.10, -.42), (.02, -.45), (.10, -.36), (.075, -.2), (.03, -.04), (.045, .12), (.13, .24), (.17, .36), (.10, .46), (-.03, .45), (-.11, .34), (-.135, .16), (-.15, -.04), (-.155, -.25)])
    holes = [flat([(.03, .38), (.085, .345), (.06, .27), (-.01, .2), (-.055, .26), (-.03, .36)], 8), flat([(-.04, -.33), (.02, -.33), (.012, -.22), (-.03, -.06), (-.075, -.07), (-.085, -.22)], 8)]
    return [plate('perroquet', edge, .016, m['hetre'], .004, holes, tile=.5)]


def everything(m):
    """Un groupe par outil posé ensemble : ses pièces s'ombrent entre elles, pas celles du voisin."""
    needle, *pin = needles(m)
    ripper, tracing = hand_tools(m)
    white, pink = chalks(m)
    whole = {f.__name__: f(m) for f in (buttons, spools, hoop, hanger, thimble, tape, squeegee, shears, cushion, hatbox, iron, french_curve)}
    return {**whole, 'needle': [needle], 'pin': pin, 'ripper': [ripper], 'tracing': [tracing], 'chalk': [white], 'chalk_pink': [pink]}
