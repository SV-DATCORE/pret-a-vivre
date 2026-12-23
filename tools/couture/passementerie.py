# La passementerie : ce qu'on coud sur une tenue finie. Volant froncé et nœuds simulés comme du tissu, perles, paillettes, fermeture et boutons sculptés à leur taille.
# Un volant se pose le long d'un bord : (le long, vers le bord libre, vers l'extérieur), en mètres. Les autres : (droite, haut, vers l'extérieur).
import bpy
import numpy as np

from couture import cloth, collider, fallen, settled
from objets import joined, lofted, shaded, tube

FINE = 1e-6  # pas des places d'une pièce rigide, en mètres : même valeur dans src/garment/passementerie.js
FROU = dict(masse=.12, tension=24, biais=5, flexion=.7, qualite=16)
RIBBON = dict(masse=.13, tension=30, biais=10, flexion=.9, qualite=14)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def strip(cols, rows, pairs=()):
    """Une bande de tissu : `cols` carrés de long, `rows` de large. Points rangés colonne par colonne."""
    i, j = np.meshgrid(np.arange(cols), np.arange(rows), indexing='ij')
    a, n = (i * (rows + 1) + j).ravel(), rows + 1
    quads = np.stack([a, a + 1, a + n + 1, a + n], 1)
    tris = np.concatenate([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]])
    return dict(faces=quads.tolist(), tris=tris, pairs=np.array(pairs, int).reshape(-1, 2))


def support(name, volume, inside, thickness, friction):
    """Forme où le tissu s'appuie. Blender ne retient le tissu que du côté où regardent les faces : elles tournent toutes le dos à `inside`."""
    points, tris = volume
    corner = points[tris]
    away = (np.cross(corner[:, 1] - corner[:, 0], corner[:, 2] - corner[:, 0]) * (corner.mean(1) - inside)).sum(1) > 0
    return collider(name, points, np.where(away[:, None], tris, tris[:, ::-1]), thickness, friction)


def normals(points, tris):
    n = np.zeros_like(points)
    face = np.cross(points[tris[:, 1]] - points[tris[:, 0]], points[tris[:, 2]] - points[tris[:, 0]])
    for k in range(3):
        np.add.at(n, tris[:, k], face)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def soft(points, normal, uv, tris, **more):
    """Pièce de tissu prête pour l'application. `uv` : place sur le tissu à plat, en mètres."""
    return dict(position=points.astype('<f4').ravel(), normal=np.round(normal * 127).astype('i1').ravel(), uv=uv.astype('<f4').ravel(), index=tris.astype('<u2').ravel(), **more)


def flounce():
    """Volant : une bande deux fois plus longue que le bord, froncée sur un fil et tombée autour d'un cylindre. Déroulé, il se raccorde à lui-même."""
    radius, high, full, step, gathers = .05, .055, 1.72, .0043, 14
    long = 2 * np.pi * radius
    cols, rows = round(full * long / step), round(high / step)
    a = strip(cols, rows, [(j, cols * (rows + 1) + j) for j in range(rows + 1)])
    i, j = np.meshgrid(np.arange(cols + 1), np.arange(rows + 1), indexing='ij')
    turn, down = 2 * np.pi * i.ravel() / cols, j.ravel() / rows
    rest = np.c_[full * long * i.ravel() / cols, -high * down]
    # Les fronces ne sont jamais régulières : le fil a été tiré à la main.
    wave = gathers * turn + .9 * np.sin(3 * turn + 1) + .5 * np.sin(5 * turn + 2.3)
    deep = .0062 * (1 + .22 * np.sin(4 * turn + .6) + .14 * np.sin(9 * turn)) * (1 + .5 * down)
    out = radius + deep * (1 + np.sin(wave + .5 * down * np.sin(6 * turn)))
    # Le tissu se compte le long de l'onde : chaque pli reçoit la longueur qu'il lui faut, et le tour garde son compte.
    top = down == 0
    run = np.r_[0, np.cumsum(np.hypot(np.diff(out[top]), radius * np.diff(turn[top])))]
    rest[:, 0] = np.repeat(run / run[-1], rows + 1) * full * long
    start = np.c_[out * np.sin(turn), -high * down, out * np.cos(turn)]
    around = np.linspace(0, 2 * np.pi, 72, endpoint=False)
    support('forme', lofted([np.c_[(radius - .001) * np.sin(around), np.full(72, y), (radius - .001) * np.cos(around)] for y in (.05, -.06, -.17)]), (0, -.06, 0), .001, .2)
    o = cloth('volant', start, rest, a, FROU, pins=(down == 0).astype(float))
    fell, frame, pace, calm = fallen(o, 45, 80)
    print(f'volant calme : {calm}, image {frame}, {pace * 1000:.2f} mm', flush=True)
    p, weld = settled(a['tris'], a['pairs'], fell, rounds=2)
    n = normals(p, a['tris'] if weld is None else weld[a['tris']])
    p, n = p[weld], n[weld]
    r, at = np.hypot(p[:, 0], p[:, 2]), np.arctan2(p[:, 0], p[:, 2])
    at = turn + (at - turn + np.pi) % (2 * np.pi) - np.pi  # chaque point reste près de sa place : l'anneau s'ouvre sans se croiser
    s, c = np.sin(at), np.cos(at)
    flat = np.c_[at * radius, -p[:, 1], r - radius]
    # Sous le fil, les fronces sont prises dans la couture : elles s'aplatissent.
    flat[:, 2] = np.maximum(flat[:, 2], .0006) * (.22 + .78 * smooth(0, .34, down))
    turned = np.c_[n[:, 0] * c - n[:, 2] * s, -n[:, 1], n[:, 0] * s + n[:, 2] * c]
    print(f'volant : {len(flat)} points, épais de {flat[:, 2].max() * 1000:.0f} mm, haut de {flat[:, 1].max() * 1000:.0f} mm', flush=True)
    return soft(flat, turned, np.c_[rest[:, 0], rest[:, 1]], a['tris'], long=round(long, 5), high=round(float(flat[:, 1].max()), 5), full=full)


def ribbon(name, shape, place, length, wide, pinned):
    """Un pan de ruban : `wide(s)` largeur à la distance `s`, `place(s, t)` départ dans l'espace, `pinned(s)` tenu dans le nœud."""
    bpy.context.scene.frame_set(1)  # un ruban après l'autre : chacun part de la première image
    step = .0042
    cols, rows = round(length / step), round(max(wide(np.linspace(0, length, 40))) / step)
    a = strip(cols, rows)
    i, j = np.meshgrid(np.arange(cols + 1), np.arange(rows + 1), indexing='ij')
    s, t = length * i.ravel() / cols, j.ravel() / rows
    rest = np.c_[s + shape(s, t), (t - .5) * wide(s)]
    o = cloth(name, place(s, t), rest, a, RIBBON, pins=pinned(s).astype(float))
    fell, *_ = fallen(o, 45, 80)
    bpy.data.objects.remove(o)
    p, weld = settled(a['tris'], a['pairs'], fell, rounds=2)
    return p[weld], rest, a['tris']


def bow(tail, size=1.):
    """Nœud : deux coques qui se gonflent d'elles-mêmes, deux pans qui tombent, et le ruban qui serre le tout."""
    support('corsage', lofted([[(-.4, y, -.0025), (.4, y, -.0025), (.4, y, -.05), (-.4, y, -.05)] for y in (.3, -.7)]), (0, -.2, -.03), .001, .4)
    loop, still = .068 * size, lambda s, t: 0 * s
    held = lambda s: (s < .001) | (s > 2 * loop - .001)
    near = lambda s: np.minimum(s, 2 * loop - s) / loop
    fan = lambda s: (.036 + .030 * smooth(0, .8, near(s))) * size

    def looped(s, t):
        pinch, turn = .30 + .70 * smooth(0, .5, near(s)), np.pi * s / loop
        pleat = .0026 * np.sin(5 * np.pi * t) * (1 - smooth(0, .5, near(s)))
        return np.c_[.004 + loop / 2 * (1 - np.cos(turn)), (t - .5) * fan(s) * pinch, .013 + .0125 * size * np.sin(turn) + pleat]
    parts = []
    for side, tilt in ((1, -.10), (-1, -.17)):
        p, uv, tris = ribbon(f'coque {side}', still, looped, 2 * loop, fan, held)
        c, s = np.cos(tilt), np.sin(tilt)
        p = np.c_[(p[:, 0] * c - p[:, 1] * s) * side, p[:, 0] * s + p[:, 1] * c, p[:, 2]] * (1 if side > 0 else .95)
        parts.append((p, uv + [0, .1 * side], tris[:, ::-1] if side > 0 else tris))
    flare = lambda s: (.026 + .022 * smooth(0, .8, s / tail)) * size
    for side, more in ((1, 1.), (-1, .88)):
        long = tail * more

        def hung(s, t):
            pleat, open_ = .0022 * np.sin(4 * np.pi * t) * (1 - smooth(0, .05, s)), .4 + .6 * smooth(0, .05, s)
            lean = .30 * side
            across = (t - .5) * flare(s) * open_
            return np.c_[.003 * side + s * np.sin(lean) + across * np.cos(lean), -.004 - s * np.cos(lean) + across * np.sin(lean), .0055 + pleat + .002 * (side > 0)]
        cut = lambda s, t: (s / long) * (t - .5) * .024 * size * side  # le bout est coupé en biais : il ne s'effiloche pas
        p, uv, tris = ribbon(f'pan {side}', cut, hung, long, flare, lambda s: s < .001)
        parts.append((p, uv + [0, .3 + .1 * side], tris[:, ::-1]))
    # Le ruban serré au milieu : trois plis couchés qui en font le tour.
    x, turn = np.linspace(-1, 1, 15), np.linspace(0, 2 * np.pi, 30, endpoint=False)
    ring = [np.c_[np.full(30, v * .0095 * size), .0145 * size * np.cos(turn) * (g := .84 + .16 * np.sqrt(max(0, 1 - v * v)) + .055 * np.cos(3 * np.pi * v)), .0125 + .0115 * size * np.sin(turn) * g] for v in x]
    p, tris = lofted(ring)
    parts.append((p, np.c_[np.repeat(x * .01, 30), np.tile(turn * .012, 15)] + [.5, 0], tris))
    points, index, uv, normal, start = [], [], [], [], 0
    for p, flat, tris in parts:
        n = normals(p, tris)
        points.append(p), index.append(tris + start), uv.append(flat), normal.append(n)
        start += len(p)
    p = np.concatenate(points)
    print(f'noeud : {len(p)} points, {np.ptp(p[:, 0]) * 100:.0f} × {np.ptp(p[:, 1]) * 100:.0f} cm, épais de {p[:, 2].max() * 1000:.0f} mm', flush=True)
    return soft(p, np.concatenate(normal), np.concatenate(uv), np.concatenate(index))


# --- Pièces rigides

def turned(profile, sides=36):
    """Pièce tournée : `profile` = (rayon, hauteur) du bas vers le haut ; un rayon nul ferme la pièce."""
    a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    return lofted([np.c_[r * np.cos(a), r * np.sin(a), np.full(sides, z)] for r, z in profile])


def object_of(volume, name='pièce'):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(np.asarray(volume[0]).tolist(), [], np.asarray(volume[1]).tolist())
    mesh.validate()
    o = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(o)
    return o


def volume_of(o):
    evaluated = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = evaluated.to_mesh()
    mesh.calc_loop_triangles()
    points, tris = np.empty(len(mesh.vertices) * 3), np.empty(len(mesh.loop_triangles) * 3, int)
    mesh.vertices.foreach_get('co', points)
    mesh.loop_triangles.foreach_get('vertices', tris)
    evaluated.to_mesh_clear()
    bpy.data.objects.remove(o)
    return points.reshape(-1, 3), tris.reshape(-1, 3)


def block(size, at=(0, 0, 0), bevel=0, segments=2):
    """Bloc aux arêtes adoucies."""
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.object
    o.data.transform(__import__('mathutils').Matrix.Diagonal((*size, 1)))
    if bevel:
        m = o.modifiers.new('Biseau', 'BEVEL')
        m.width, m.segments, m.limit_method = bevel, segments, 'NONE'
    points, tris = volume_of(o)
    return points + np.array(at), tris


def pierced(volume, spots, radius, depth=.02):
    """Perce une pièce de part en part."""
    o, tools = object_of(volume), []
    for x, y in spots:
        p, t = turned([(0, -depth), (radius, -depth), (radius, depth), (0, depth)], 14)
        hole = object_of((p + [x, y, 0], t), 'trou')
        m = o.modifiers.new('Trou', 'BOOLEAN')
        m.object, m.operation, m.solver = hole, 'DIFFERENCE', 'EXACT'
        tools.append(hole)
    out = volume_of(o)
    for hole in tools:
        bpy.data.objects.remove(hole)
    return out


def rigid(volume, angle=35, tone=None):
    """`tone(points)` : couleur de chaque point, de 0 à 1, pour une matière qui n'est pas d'une seule teinte."""
    made = shaded(volume, angle, np.zeros(3), FINE)
    if tone:
        points = made['position'].reshape(-1, 3) * FINE
        made['color'] = np.round(np.clip(tone(points), 0, 1) * 255).astype('u1').ravel()
    return made


HOLES = [(x * .00125, y * .00125) for x in (-1, 1) for y in (-1, 1)]


def sewn_thread(high):
    """Les deux brins qui passent par les trous d'un bouton, et leur couleur."""
    return [tube([(-.00125, y, high - .0009), (-.0010, y, high + .00012), (0, y, high + .0003), (.0010, y, high + .00012), (.00125, y, high - .0009)], .00034, sides=6) for y in (-.00125, .00125)]


def holed(profile, high, base):
    """Bouton à quatre trous, cousu. `base(points)` : couleur de la matière ; le fil reste écru."""
    body = pierced(turned(profile, 40), HOLES, .00062)
    threads = joined(*sewn_thread(high))
    tone = lambda p: np.where(((np.abs(np.abs(p[:, 1]) - .00125) < .0005) & (np.abs(p[:, 0]) < .0016) & (p[:, 2] > high - .0001))[:, None], [.93, .89, .80], base(p))
    return rigid(joined(body, threads), 32, tone)


def pearl_button():
    return holed([(0, 0), (.0050, 0), (.0056, .0006), (.0057, .0013), (.0052, .0019), (.0043, .0020), (.0034, .0016), (0, .00145)], .00148, lambda p: np.array([.86, .84, .82]) + .10 * np.sin(p[:, :1] * 700 + 2 * np.sin(p[:, 1:2] * 500) + np.array([0, 1.4, 2.8])))


def horn_button():
    """Corne : des veines sombres qui traversent la plaque."""
    def veins(p):
        x, y = p[:, 0] * 900, p[:, 1] * 900
        v = .5 + .5 * np.sin(x * .8 + 1.4 * np.sin(y * .55 + .6) + .5 * np.sin(y * 1.9))
        v = smooth(.25, .95, v)[:, None]
        return np.array([.075, .036, .017]) * (1 - v) + np.array([.42, .25, .12]) * v
    return holed([(0, 0), (.0056, 0), (.0066, .0008), (.0068, .0020), (.0062, .0029), (.0052, .0029), (.0045, .0021), (.0030, .0017), (0, .0016)], .00164, veins)


def gold_button():
    """Bouton de blazer : un dôme, un cordon tressé tout autour et une étoile frappée."""
    dome = turned([(0, 0), (.0060, 0), (.0064, .0010), (.0060, .0020), (.0052, .0021), (.0049, .0018), (.0044, .0025), (.0033, .0032), (.0018, .0036), (0, .0037)], 48)
    a = np.linspace(0, 2 * np.pi, 97)[:-1]
    rope = tube(np.c_[(.0057 + .00016 * np.cos(24 * a)) * np.cos(a), (.0057 + .00016 * np.cos(24 * a)) * np.sin(a), .0021 + .00016 * np.sin(24 * a)], .00042, sides=6, closed=True)
    b = np.arange(10) * np.pi / 5 + np.pi / 2
    r = np.where(np.arange(10) % 2 == 0, .0027, .00115)
    rim = np.c_[r * np.cos(b), r * np.sin(b), np.full(10, .0031)]
    star = np.r_[rim, [[0, 0, .0044]]], np.array([(k, (k + 1) % 10, 10) for k in range(10)])
    return rigid(joined(dome, rope, star), 28)


def crystal_button():
    """Strass : une pierre à facettes, sertie dans un anneau de griffes."""
    a, b = np.arange(8) * np.pi / 4, np.arange(8) * np.pi / 4 + np.pi / 8
    table = np.c_[.0026 * np.cos(b), .0026 * np.sin(b), np.full(8, .0040)]
    crown = np.c_[.0040 * np.cos(a), .0040 * np.sin(a), np.full(8, .0030)]
    girdle = np.c_[.0050 * np.cos(b), .0050 * np.sin(b), np.full(8, .0018)]
    k, n = np.arange(8), (np.arange(8) + 1) % 8
    tris = np.concatenate([np.c_[np.full(8, 24), k, n], np.c_[k, 8 + n, n], np.c_[k, 8 + k, 8 + n], np.c_[8 + n, 8 + k, 16 + k], np.c_[8 + n, 16 + k, 16 + n]])
    gem = np.r_[table, crown, girdle, [[0, 0, .0040]]], tris
    ring = turned([(0, 0), (.0056, 0), (.0060, .0007), (.0057, .0017), (.0051, .0019)], 40)
    claws = [tube([(.0055 * np.cos(t), .0055 * np.sin(t), .0008), (.0053 * np.cos(t), .0053 * np.sin(t), .0021), (.0045 * np.cos(t), .0045 * np.sin(t), .0028)], .00045, sides=6) for t in a[::2] + np.pi / 8]
    return rigid(joined(gem, ring, *claws), 12)


def covered_button():
    """Bouton recouvert de tissu : un dôme rond, serré à sa base."""
    return rigid(turned([(0, 0), (.0050, 0), (.0058, .0007), (.0060, .0016), (.0057, .0026), (.0050, .0034), (.0038, .0041), (.0021, .0045), (0, .0046)], 36), 60)


def ball(radius, sides=12, rings=8, low=-.55):
    """Bille coupée sous le tissu : ce qu'on n'en voit jamais n'est pas modelé."""
    up = np.linspace(np.arcsin(low), np.pi / 2, rings)
    return turned([(radius * np.cos(u) if u < np.pi / 2 - 1e-6 else 0, radius * np.sin(u) - radius * low) for u in up], sides)


def sequin():
    """Paillette : une cuvette percée, cousue par son milieu, plissée en facettes qui accrochent chacune la lumière."""
    a, fold = np.linspace(0, 2 * np.pi, 12, endpoint=False), np.tile([1, -1], 6)
    return rigid(lofted([np.c_[r * np.cos(a), r * np.sin(a), z + fold * crease] for r, z, crease in ((.0004, .0004, 0), (.0030, .0009, .00022))]), 4)


def tooth():
    """Une dent de fermeture : large au bord, plus fine là où elle s'emboîte. Elle dépasse vers la gauche ; l'autre rang est retourné."""
    return rigid(joined(block((.0024, .00125, .0015), (.0014, 0, .0011), .00028, 1), block((.0014, .00085, .0011), (-.0003, 0, .0011), .00025, 1)), 40)


def pull():
    """Curseur et tirette, au bout haut d'une fermeture."""
    body = [block((.0074, .0092, .0011), (0, 0, z), .0005, 3) for z in (.0002, .0034)]
    neck = block((.0021, .0034, .0030), (0, .0026, .0018), .0004)
    arch = tube([(0, .0032, .0036), (0, .0026, .0056), (0, .0004, .0064), (0, -.0018, .0056), (0, -.0026, .0036)], .0008, .0006, sides=8, facing=np.tile([1., 0, 0], (5, 1)))
    a = np.linspace(0, 2 * np.pi, 20, endpoint=False)
    ring = tube(np.c_[.0021 * np.cos(a), -.0014 + .0024 * np.sin(a) - .0012, .0056 + .0002 * np.sin(a)], .00045, sides=6, closed=True)
    tab = pierced(block((.0046, .0195, .0009), (0, -.0140, .0050), .00044, 3), [(0, -.0058)], .0012)
    slot = pierced(tab, [(0, -.0192)], .0011)
    return rigid(joined(*body, neck, arch, ring, slot), 38)


MADE = {
    'volant': flounce, 'noeud': lambda: bow(.115), 'noeud-long': lambda: bow(.40, 1.45),
    'perle': lambda: rigid(ball(.0030), 70), 'sequin': sequin, 'dent': tooth, 'curseur': pull,
    # Les mêmes, en quelques facettes : un fichier 3D en contient des milliers.
    'perle-simple': lambda: rigid(ball(.0030, 7, 4), 70), 'sequin-simple': lambda: rigid(lofted([np.c_[r * np.cos(a), r * np.sin(a), np.full(6, z)] for a in [np.linspace(0, 2 * np.pi, 6, endpoint=False)] for r, z in ((0, .0004), (.0030, .0009))]), 60),
    'dent-simple': lambda: rigid(block((.0032, .00115, .0014), (.0010, 0, .0010)), 30),
    'bouton-nacre': pearl_button, 'bouton-dore': gold_button, 'bouton-corne': horn_button, 'bouton-strass': crystal_button,
    'bouton-perle': lambda: rigid(ball(.0052, 28, 14, -.7), 70), 'bouton-tissu': covered_button,
}


def trimming(name):
    return MADE[name]()
