# Blender : la table lumineuse de l'atelier, les plombs qui tiennent le dessin, et les gestes de la scène, animés ici puis relevés image par image.
# Lancé par `node scripts/outils.mjs table`. Arguments : sortie.glb, dossier de travail, police (inutile ici), dossier de vues facultatif.
import math, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from fabrique import exported, graphics, shaded, trimmed
from forme import TAU, block, joined, lathe, moved, oval, plate, rounded, spin, spline, sweep
from gestes import gestures
from matieres import FINISH, library
from revue import portraits

# Cotes en mètres. L'origine de la table est au sol, sous l'axe du plateau ; le visiteur se tient du côté des y négatifs.
GLASS, RAIL, AXLE = (1.5, 1.8), .11, .8
WIDE, DEEP = GLASS[0] + 2 * RAIL, GLASS[1] + 2 * RAIL
TOP = .03  # dessus du cadre, au-dessus de l'axe
SIDE = .69  # écart des tréteaux


def plain(names):
    """Matières nommées sans leurs images : le site reprend celles des autres outils."""
    made = {}
    for n in names:
        if n in bpy.data.materials:
            bpy.data.materials[n].name = f'{n}_cuit'
        made[n] = bpy.data.materials.new(n)
    return made


def screw(m, r=.0085):
    head = lathe('vis', rounded([(0, .0042), (r * .6, .004), (r, .0018), (r, 0)], .001, 2), m['laiton'], 18, (.05, .05))
    return head


def scale_bar(m, length, turn, at):
    """Mètre incrusté dans le cadre : un trait par centimètre."""
    band = sweep('regle', [(-length / 2, 0, 0), (0, 0, 0), (length / 2, 0, 0)], lambda t: (.019, .0012), m['metre'], [(-1, -1), (1, -1), (1, 1), (-1, 1)], up=(0, 0, 1), tile=(1, .1))
    uv = band.data.uv_layers.active.data
    for f in band.data.polygons:
        for i in f.loop_indices:
            uv[i].uv.y = band.data.vertices[band.data.loops[i].vertex_index].co.y / .038 + .5
    return moved(band, at, spin('Z', turn))


def frame(m):
    """Le plateau : caisson de noyer, moulure de laiton autour du verre, équerres vissées, mètre incrusté et rebord qui retient les feuilles."""
    wood, brass = m['noyer'], m['laiton']
    gx, gy = GLASS[0] / 2, GLASS[1] / 2
    rails = [block('traverse', (WIDE, RAIL, .085), wood, (0, s * (gy + RAIL / 2), TOP - .0425), .012, 4, .55) for s in (-1, 1)]
    rails += [moved(block('montant', (DEEP - 2 * RAIL + .004, RAIL, .085), wood, (0, 0, 0), .012, 4, .55), (s * (gx + RAIL / 2), 0, TOP - .0425), spin('Z', 90)) for s in (-1, 1)]
    box = [block('caisson', (WIDE - .13, DEEP - .13, .075), wood, (0, 0, TOP - .115), .014, 3, .55), block('fond', (WIDE - .24, DEEP - .24, .02), brass, (0, 0, TOP - .16), .006, 2, .4)]
    # Jonc de laiton tiré autour du verre, coins arrondis.
    r, inner = .03, []
    for cx, cy, a in ((gx - r, gy - r, 0), (-gx + r, gy - r, 90), (-gx + r, -gy + r, 180), (gx - r, -gy + r, 270)):
        inner += [(cx + r * math.cos(math.radians(a + k * 15)), cy + r * math.sin(math.radians(a + k * 15)), TOP + .0005) for k in range(7)]
    bead = sweep('jonc', inner, lambda t: (.0085, .0055), brass, oval(12, 2.4), up=(0, 0, 1), closed=True, tile=(.05, .3))
    corners = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            out = [tuple(p) for p in rounded([(0, 0), (.17, 0), (.17, .03), (.03, .17), (0, .17)], .014, 4, closed=True)]
            piece = moved(plate('equerre', [(x * -sx, y * -sy) for x, y in out], .005, brass, .0016, plane='XY', tile=.3), (sx * (WIDE / 2 - .012), sy * (DEEP / 2 - .012), TOP + .0018))
            corners += [piece, *[moved(screw(m), (sx * (WIDE / 2 - .012 - x), sy * (DEEP / 2 - .012 - y), TOP + .0042)) for x, y in ((.03, .03), (.125, .026), (.026, .125))]]
    ruler = [scale_bar(m, 1.6, 90, (-(gx + RAIL * .52), 0, TOP + .0006)), scale_bar(m, 1.3, 0, (0, gy + RAIL * .52, TOP + .0006))]
    lip = [block('rebord', (GLASS[0] - .1, .012, .03), brass, (0, -(gy + RAIL * .72), TOP + .012), .004, 3, .3)]
    lip += [moved(lathe('bouton', rounded([(0, .012), (.008, .0115), (.0125, .007), (.013, 0)], .002, 3), brass, 24, (.1, .1)), (s * (gx - .12), -(gy + RAIL * .72) - .006, TOP + .014), spin('X', 90)) for s in (-1, 1)]
    # Interrupteur à bascule et fentes d'aération sur le chant, côté visiteur.
    switch = [moved(lathe('collerette', rounded([(0, .004), (.02, .004), (.024, 0)], .001, 2), brass, 28, (.1, .1)), (.62, -DEEP / 2 - .001, TOP - .042), spin('X', 90)), sweep('levier', [(.62, -DEEP / 2 - .002, TOP - .042), (.62, -DEEP / 2 - .02, TOP - .034), (.62, -DEEP / 2 - .032, TOP - .026)], lambda t: (.0042 + .002 * t, .0042 + .002 * t), brass, oval(12), up=(1, 0, 0), tile=(.05, .1))]
    slots = [block('ouie', (.05, .004, .008), brass, (x * .075, -DEEP / 2 - .0008, TOP - .044), .0018, 2, .2) for x in range(-3, 4)]
    return joined('table_plateau', *rails, *box, bead, *corners, *ruler, *lip, *switch, *slots)


def glass(m):
    """Le verre opalin, d'une seule plaque : le site l'allume."""
    return block('table_verre', (GLASS[0] - .004, GLASS[1] - .004, .008), m['perle'], (0, 0, TOP - .0055), .001, 1, 1.)


def trestles(m):
    """Deux tréteaux de noyer tourné, sabots et secteurs de laiton, reliés par une entretoise."""
    wood, brass = m['noyer'], m['laiton']
    leg = rounded([(0, 0), (.019, 0), (.021, .03), (.024, .1), (.034, .3), (.036, .42), (.03, .47), (.037, .49), (.037, .505), (.029, .52), (.034, .56), (.036, .7), (0, .7)], .008, 3)
    parts = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            lean = math.degrees(math.atan2(.4, .66))
            place = lambda o: moved(o, (sx * SIDE, sy * .55, .02), spin('X', sy * lean))
            parts.append(place(lathe('pied', leg, wood, 24, (.35, .5), upright=True)))
            parts.append(place(lathe('sabot', rounded([(0, -.006), (.022, -.006), (.026, 0), (.0275, .05), (.0245, .058), (.022, .058)], .003, 2), brass, 24, (.1, .1))))
            parts.append(place(lathe('bague', rounded([(.031, .468), (.0395, .472), (.0395, .486), (.034, .49)], .002, 2), brass, 24, (.1, .1))))
        parts.append(moved(block('tete', (.075, .34, .07), wood, (0, 0, 0), .012, 3, .45), (sx * SIDE, 0, .625)))
        parts.append(moved(sweep('traverse', [(0, -.44, 0), (0, -.2, 0), (0, .2, 0), (0, .44, 0)], lambda t: (.017 + .006 * math.sin(math.pi * t), .024 + .008 * math.sin(math.pi * t)), wood, oval(18, 3), up=(1, 0, 0), tile=(.2, .4)), (sx * SIDE, 0, .2)))
        # Secteur gradué : il porte le plateau et règle sa pente.
        arc = [(.27 * math.sin(math.radians(a)), .27 * (1 - math.cos(math.radians(a))) - .27) for a in range(-52, 53, 8)]
        inside = [(.235 * math.sin(math.radians(a)), -.235 * math.cos(math.radians(a))) for a in range(52, -53, -8)]
        sector = plate('secteur', [*[(x, z) for x, z in arc], *inside], .008, brass, .002, tile=.3)
        parts.append(moved(sector, (sx * (SIDE - .052), 0, AXLE - .02), spin('Z', 90)))
        knob = lathe('molette', rounded([(0, 0), (.02, 0), (.022, .01), (.044, .012), (.046, .02), (.046, .036), (.04, .044), (.014, .047), (0, .046)], .003), brass, 72, (.1, .1), lambda a: 1 + .035 * math.cos(18 * a))
        parts.append(moved(knob, (sx * (SIDE + .037), 0, .625), spin('Y', sx * 90)))
        parts.append(block('fourche', (.03, .09, .16), brass, (sx * SIDE, 0, .715), .008, 3, .3))
    bar = sweep('entretoise', [(-SIDE, 0, .2), (-SIDE * .5, 0, .2), (0, 0, .2), (SIDE * .5, 0, .2), (SIDE, 0, .2)], lambda t: (.022, .032), wood, oval(18, 3), tile=(.2, .5))
    pegs = [moved(lathe('clavette', rounded([(0, 0), (.016, 0), (.02, .006), (.02, .018), (.012, .026), (0, .027)], .002), brass, 32, (.1, .1)), (sx * (SIDE + .022), 0, .2), spin('Y', sx * 90)) for sx in (-1, 1)]
    return joined('table_pieds', *parts, bar, *pegs)


def weight(m):
    """Plomb de coupe : un galet de laiton coiffé de velours, qui tient le papier."""
    body = lathe('plomb', rounded([(0, 0), (.036, 0), (.04, .004), (.04, .017), (.034, .024), (.029, .0255), (.028, .024)], .003, 2), m['laiton'], 36, (.1, .1))
    cap = lathe('coussin', rounded([(.029, .023), (.0285, .027), (.022, .0325), (.01, .0352), (0, .0356)], .004, 3), m['velours'], 40, (.08, .08), sharp=math.pi)
    return joined('plomb', body, cap)


def main(out, work, _font, views=None):
    start = time.time()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    print('outils : calcul sur', graphics(bpy.context.scene))
    m = library(work) if views else plain(FINISH)
    body, pane, legs, lead = frame(m), glass(m), trestles(m), weight(m)
    groups = {'table_dessus': [body, pane], 'table_pieds': [legs], 'plomb': [lead]}
    for name, group in groups.items():
        shaded(group)
        print(f"outils : {name:13} {sum(len(p.vertices) - 2 for o in group for p in o.data.polygons):6} triangles")
    # Les gestes voyagent avec la table : une liste de valeurs par canal, à cadence fixe.
    for key, channel in gestures().items():
        body[key] = channel
    objects = [o for group in groups.values() for o in group]
    trimmed(objects)
    if views:
        for o in (body, pane):
            o.location.z, o.rotation_euler.x = AXLE, math.radians(14)
        bpy.context.view_layer.update()
        portraits({'table': [body, pane, legs], 'plomb': [lead]}, views, 900, 64)
        for o in (body, pane):
            o.location.z, o.rotation_euler.x = 0, 0
        bare = {f'{n}_cuit': matter for n, matter in plain(FINISH).items()}
        for o in objects:
            for s in o.material_slots:
                s.material = bare[s.material.name]
    exported(objects, out)
    print(f'outils : {os.path.getsize(out) / 1e6:.2f} Mo exportés à {time.time() - start:.0f} s')


if __name__ == '__main__':
    main(*sys.argv[sys.argv.index('--') + 1:])
