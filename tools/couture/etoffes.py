# La tissuthèque : dix étoffes modelées fil à fil, brin à brin ou grain à grain, puis photographiées d'en haut par Cycles.
# Quatre valeurs par pixel : le relief (x et y de la normale), l'ombre au creux, et la part d'une seconde couleur
# (trame d'un denim, laine chinée d'un tweed, doublure vue par les jours d'une dentelle). Chaque tuile se raccorde sur ses quatre bords.
import os
import tempfile

import bpy
import numpy as np

from objets import joined, tube
from tissus import MEAN, twisted, woven

FLAT = np.array([0, 0, 1.])
AROUND = [(i, j) for i in (-1, 0, 1) for j in (-1, 0, 1)]  # un motif posé aussi dans les huit tuiles voisines : il se raccorde


def marked(volume, tint):
    """Un volume et sa part de seconde couleur, par point."""
    points, tris = volume
    return points, tris, np.broadcast_to(np.asarray(tint, float), len(points)).copy()


def gathered(parts):
    points, tris = joined(*[(p, t) for p, t, _ in parts])
    return points, tris, np.concatenate([w for *_, w in parts])


def everywhere(points, tris, tint):
    """Le motif et ses copies tout autour."""
    return [(points + [i, j, 0], tris, tint) for i, j in AROUND]


def threads(sheet, rng, tint):
    """Une armure à deux fils de couleurs différentes. `tint(axe, rang)` : part de seconde couleur du fil."""
    n, m, parts = sheet['chaine'], sheet['trame'], []
    pitch = np.array([1 / n, 1 / m])
    high = pitch.min() * sheet['onde']
    for axis, (count, other) in enumerate(((n, m), (m, n))):
        slub, wave = 1 + sheet.get('flammes', .06) * rng.uniform(-1, 1, count), rng.uniform(0, 2 * np.pi, count)
        for k in range(-2, count + 2):
            at = np.arange(-2 * 7, (other + 2) * 7 + 1) / 7
            up = np.array([(1 if sheet['dessus'](k % count, c % other) else -1) if axis == 0 else (-1 if sheet['dessus'](c % other, k % count) else 1) for c in range(-3, other + 4)], float)
            c = np.clip(at + 2.5, 0, len(up) - 1.001)
            i, f = c.astype(int), c % 1
            ease = f * f * (3 - 2 * f)
            z, along = (up[i] * (1 - ease) + up[i + 1] * ease) * high, at / other
            swell = 1 + sheet.get('noeuds', 0) * np.clip(np.sin(2 * np.pi * along * 2 + wave[k % count] * 3) - .55, 0, 1)
            across = (k + .5) / count + pitch[axis] * sheet.get('tremble', .07) * np.sin(2 * np.pi * along * (1 + k % 3) + wave[k % count])
            path = np.stack([across, along, z] if axis == 0 else [along, across, z], 1)
            wide = pitch[axis] * .5 * sheet['gros'][axis] * slub[k % count]
            p, t = twisted(path, wide, wide * sheet['plat'], other * 1.4, wave[k % count])
            core = np.repeat(path, 12, 0)
            p[:len(core)] = core + (p[:len(core)] - core) * np.repeat(swell, 12)[:, None]
            parts.append(marked((p, t), tint(axis, k % count)))
    return gathered(parts), pitch.max()


def silk(rng):
    """Soie : un taffetas de fils continus, si fins qu'on n'en voit que le lustre."""
    return threads(dict(chaine=34, trame=28, dessus=lambda i, j: (i + j) % 2 == 0, plat=.46, onde=.18, gros=(1.08, 1.02), flammes=.10), rng, lambda *_: 0)


def crepe(rng):
    """Crêpe : des fils très tordus, qui se rétractent en grain irrégulier."""
    grain = rng.random((22, 22)) < .5
    return threads(dict(chaine=22, trame=22, dessus=lambda i, j: bool(grain[i, j]) if (i + j) % 3 else (i + j) % 2 == 0, plat=.86, onde=.46, gros=(.92, .92), flammes=.18, tremble=.22), rng, lambda *_: 0)


def denim(rng):
    """Denim : un sergé trois un. La chaîne est teinte, la trame reste écrue."""
    return threads(dict(chaine=20, trame=16, dessus=lambda i, j: (i - j) % 4 != 0, plat=.74, onde=.40, gros=(1.02, .94), flammes=.24), rng, lambda axis, _: axis)


def tweed(rng):
    """Tweed : de grosses laines cardées et chinées, avec des boutons de laine pris dans le fil."""
    tones = rng.choice([0, .10, .35, .8], (2, 24), p=[.42, .22, .20, .16])
    volume, pitch = threads(dict(chaine=24, trame=24, dessus=lambda i, j: (i + (j if (j // 8) % 2 else -j)) % 4 < 2, plat=.86, onde=.44, gros=(1.04, 1.04), flammes=.30, noeuds=.45, tremble=.16), rng, lambda axis, k: tones[axis, k])
    parts = [volume]
    for _ in range(26):  # les boutons de laine
        spot, size = rng.random(2), rng.uniform(.010, .019)
        path = np.stack([spot[0] + size * np.cos(np.linspace(0, 9, 26)) * np.linspace(.2, 1, 26), spot[1] + size * np.sin(np.linspace(0, 9, 26)) * np.linspace(.2, 1, 26), np.full(26, .022)], 1)
        parts += everywhere(*marked(tube(path, size * .42, size * .34, 6), rng.choice([0, 1.])))
    for _ in range(620):  # le duvet
        spot, turn, long = rng.random(2), rng.uniform(0, 2 * np.pi), rng.uniform(.02, .07)
        s = np.linspace(-.5, .5, 7)
        bent = turn + s * rng.uniform(-2, 2)
        path = np.stack([spot[0] + long * s * np.cos(bent), spot[1] + long * s * np.sin(bent), .026 + .006 * np.cos(s * 3)], 1)
        parts += everywhere(*marked(tube(path, .0011, .0011, 4), rng.choice([0, .5, 1.])))
    return gathered(parts), pitch


def velvet(rng):
    """Velours : un poil court et serré, couché d'un même côté."""
    n, parts = 62, []
    at = (np.stack(np.meshgrid(np.arange(n), np.arange(n), indexing='ij'), 2).reshape(-1, 2) + rng.uniform(.0, 1., (n * n, 2))) / n
    lean = np.array([.010, -.030]) + rng.normal(0, .010, (len(at), 2)) + .010 * np.stack([np.sin(2 * np.pi * at[:, 1] * 3), np.cos(2 * np.pi * at[:, 0] * 2)], 1)
    high, turn = rng.uniform(.030, .046, len(at)), rng.uniform(0, np.pi, len(at))
    corners = np.linspace(0, 2 * np.pi, 5)[:-1]
    foot = np.stack([at[:, None, 0] + np.cos(corners + turn[:, None]) * .0095, at[:, None, 1] + np.sin(corners + turn[:, None]) * .0095, np.zeros((len(at), 4))], 2)
    tip = np.stack([at[:, None, 0] + lean[:, None, 0] + np.cos(corners + turn[:, None]) * .0060, at[:, None, 1] + lean[:, None, 1] + np.sin(corners + turn[:, None]) * .0060, np.repeat(high[:, None], 4, 1)], 2)
    end = np.stack([at[:, 0] + lean[:, 0] * 1.18, at[:, 1] + lean[:, 1] * 1.18, high * 1.10], 1)[:, None]
    points = np.concatenate([foot, tip, end], 1).reshape(-1, 3)
    side = [(k, (k + 1) % 4, 4 + (k + 1) % 4) for k in range(4)] + [(k, 4 + (k + 1) % 4, 4 + k) for k in range(4)] + [(4 + k, 4 + (k + 1) % 4, 8) for k in range(4)]
    tris = (np.array(side)[None] + np.arange(len(at))[:, None, None] * 9).reshape(-1, 3)
    return gathered(everywhere(points, tris, np.zeros(len(points)))), 1 / n


def net(nx, ny, wide, thick, sides=8):
    """Un réseau à mailles hexagonales. `ny` est pair, pour qu'il se raccorde."""
    a, b, parts = 1 / nx, 1 / ny, []
    half = b / 3  # la moitié d'un côté de la maille
    for row in range(-1, ny + 1):
        for col in range(-1, nx + 1):
            x, y = (col + .5 * (row % 2)) * a, row * b
            for start, end in (((x, y - half), (x, y + half)), ((x, y + half), (x + a / 2, y + 2 * half)), ((x, y + half), (x - a / 2, y + 2 * half))):
                path = np.linspace(start, end, 6)
                parts.append(marked(tube(np.c_[path, wide * .5 * np.sin(np.linspace(0, np.pi, 6))], wide, thick, sides, np.tile(FLAT, (6, 1))), 0))
    return parts, a


def tulle(rng):
    """Tulle : un filet à mailles hexagonales, tendu sur sa doublure."""
    parts, pitch = net(7, 8, .0095, .0080)
    return gathered(parts), pitch


def leather(rng):
    """Cuir : une peau grainée, des îlots bombés séparés par de fines rides."""
    n, count = 420, 460
    seeds = rng.random((count, 2))
    for _ in range(3):  # des îlots de tailles voisines, comme une vraie fleur
        g = rng.random((14000, 2))
        near = np.argmin(((g[:, None] - seeds + .5) % 1 - .5).__pow__(2).sum(2), 1)
        moved = np.stack([np.bincount(near, ((g[:, k] - seeds[near, k] + .5) % 1 - .5), count) / np.maximum(np.bincount(near, minlength=count), 1) for k in (0, 1)], 1)
        seeds = (seeds + moved * .7) % 1
    x = (np.arange(n + 1)) / n
    grid, high = np.stack(np.meshgrid(x, x, indexing='ij'), 2).reshape(-1, 2), []
    swell = rng.uniform(.75, 1.15, count)
    for run in np.array_split(grid, 60):
        d = np.sqrt((((run[:, None] - seeds + .5) % 1 - .5) ** 2).sum(2))
        order = np.argsort(d, 1)[:, :2]
        one, two = np.take_along_axis(d, order, 1).T
        rim = np.clip((two - one) * np.sqrt(count) / .55, 0, 1)
        high.append((1 - (1 - rim) ** 2.6) * swell[order[:, 0]])
    waves = .10 * np.sin(2 * np.pi * (grid[:, 0] * 3 + grid[:, 1])) + .08 * np.sin(2 * np.pi * (grid[:, 1] * 2 - grid[:, 0]) + 1)
    points = np.c_[grid, (np.concatenate(high) + waves) * .0105]
    i, j = (k.ravel() for k in np.meshgrid(np.arange(n), np.arange(n), indexing='ij'))
    a = i * (n + 1) + j
    tris = np.concatenate([np.stack([a, a + n + 1, a + n + 2], 1), np.stack([a, a + n + 2, a + 1], 1)])
    return (points, tris, np.zeros(len(points))), .024


def sequins(rng):
    """Paillettes : des cuvettes qui se chevauchent en écailles, chacune cousue par son trou et penchée à sa façon."""
    n, sides, parts = 8, 28, []
    for row in range(n):
        for col in range(n):
            x, y, size = (col + .5 * (row % 2) + .25) / n, (row + .5) / n, .092
            tilt = rng.normal(0, .16, 2)
            turn = np.linspace(0, 2 * np.pi, sides, endpoint=False)
            rings = [(.13, .004), (.17, .0), (.55, .003), (.86, .010), (1.0, .016), (1.0, .011)]
            rows = []
            for reach, up in rings:
                u, v = np.cos(turn) * size * reach, np.sin(turn) * size * reach
                rows.append(np.stack([x + u, y + v, .030 + up - .20 * v + tilt[0] * u + tilt[1] * v], 1))
            points = np.concatenate(rows)
            a = np.arange(sides)
            b = (a + 1) % sides
            tris = np.concatenate([np.concatenate([np.stack([k * sides + a, (k + 1) * sides + a, (k + 1) * sides + b], 1), np.stack([k * sides + a, (k + 1) * sides + b, k * sides + b], 1)]) for k in range(len(rings) - 1)])
            stitch = tube(np.array([(x - .004, y, .036), (x, y, .039), (x, y + size * .16, .040), (x, y + size * .24, .036)]), .004, .003, 6)
            parts += everywhere(*marked((points, tris), 0)) + everywhere(*marked(stitch, 0))
    return gathered(parts), 1 / n


def petal(base, turn, long, wide, high, notch=0.):
    """Un pétale : une feuille de fil serré, bombée, cernée d'un cordonnet."""
    s = np.linspace(0, 1, 22)
    half = wide * np.sin(np.pi * s ** .72) ** .8 * (.35 + .65 * s ** .6)
    tip = long * (s - notch * np.exp(-((s - 1) / .08) ** 2))
    ahead, aside = np.array([np.cos(turn), np.sin(turn)]), np.array([-np.sin(turn), np.cos(turn)])
    rows = []
    for t in np.linspace(-1, 1, 9):
        flat = np.array(base) + tip[:, None] * ahead + (half * t)[:, None] * aside
        rows.append(np.c_[flat, high * (1 - .55 * t * t) * np.clip(s * 6, 0, 1)])
    rows = np.array(rows)
    m, n = rows.shape[:2]
    i, j = (k.ravel() for k in np.meshgrid(np.arange(m - 1), np.arange(n - 1), indexing='ij'))
    a = i * n + j
    skin = rows.reshape(-1, 3), np.concatenate([np.stack([a, a + n + 1, a + n], 1), np.stack([a, a + 1, a + n + 1], 1)])
    rim = np.concatenate([rows[0], rows[-1][::-1]]) + [0, 0, .002]
    return [skin, tube(rim, .0036, .0034, 8, np.tile(FLAT, (len(rim), 1)))]


def lace(rng):
    """Dentelle : roses, boutons et feuillages en fil serré, cernés d'un cordonnet, posés sur un réseau très fin."""
    parts, _ = net(38, 44, .0020, .0017, 5)

    def put(volumes):
        for volume in volumes:
            parts.extend(everywhere(*marked(volume, 0)))

    def rose(cx, cy, size, turn):
        for ring, (count, reach, high) in enumerate(((6, 1, .012), (5, .66, .020), (4, .36, .028))):
            for k in range(count):
                put(petal((cx, cy), turn + ring * .5 + 2 * np.pi * k / count, size * reach, size * reach * .50, high, .10))
        put([tube(np.c_[np.stack([cx + size * .07 * np.cos(np.linspace(0, 6.3, 16)), cy + size * .07 * np.sin(np.linspace(0, 6.3, 16))], 1), np.full(16, .034)], .006, .005, 8)])

    def spray(start, turn, long, bend, leaves, size=.074):
        """Un rameau : une tige qui se courbe, ses feuilles de part et d'autre, une au bout."""
        s = np.linspace(0, 1, 34)
        way = turn + bend * s
        path = np.array(start) + np.cumsum(np.stack([np.cos(way), np.sin(way)], 1), 0) * long / 34
        put([tube(np.c_[path, np.full(34, .010)], .0052, .0044, 8, np.tile(FLAT, (34, 1)))])
        for k in range(leaves):
            i = int(34 * (k + .8) / (leaves + .4))
            put(petal(path[i], way[i] + (.80 if k % 2 else -.80), size * (1 - .05 * k), size * .30, .011))
        put(petal(path[-1], way[-1], size * 1.05, size * .36, .013))

    def bud(cx, cy, size, turn, count=5):
        for k in range(count):
            put(petal((cx, cy), turn + 2 * np.pi * k / count, size, size * .44, .013, .1))
        put([tube(np.c_[np.stack([cx + size * .16 * np.cos(np.linspace(0, 6.3, 14)), cy + size * .16 * np.sin(np.linspace(0, 6.3, 14))], 1), np.full(14, .018)], .005, .004, 8)])

    # Deux roses en quinconce ; leurs rameaux se rejoignent et tiennent le dessin d'un seul tenant.
    for cx, cy, turn, side in ((.25, .25, .2, 1), (.75, .75, 1.1, -1)):
        rose(cx, cy, .185, turn)
        for way, long, bend, leaves in ((.62, .30, 1.35, 7), (2.45, .28, -1.45, 7), (-.70, .27, 1.15, 6), (-2.35, .30, -1.20, 7), (1.57, .17, .9, 3), (-1.57, .16, -.9, 3)):
            spray((cx + np.cos(way) * .165, cy + np.sin(way) * .165), way, long, bend * side, leaves)
    for cx, cy, turn in ((.75, .25, .3), (.25, .75, .9)):
        bud(cx, cy, .080, turn)
        for k in range(4):
            bud(cx + .128 * np.cos(turn + k * np.pi / 2 + .5), cy + .128 * np.sin(turn + k * np.pi / 2 + .5), .030, turn + k, 5)
    return gathered(parts), .010


# Pixels d'une tuile : un motif de dentelle ou une laine chinée en demandent plus qu'une armure fine. `AJOUREES` : on voit la doublure par leurs jours.
ETOFFES = {
    'soie': (silk, 256), 'crepe': (crepe, 256), 'velours': (velvet, 256), 'tulle': (tulle, 256), 'dentelle': (lace, 512),
    'denim': (denim, 256), 'tweed': (tweed, 512), 'cuir': (leather, 512), 'paillettes': (sequins, 256),
}
AJOUREES = ('tulle', 'dentelle')


def picture(points, tris, tint, pitch, side, floor_tint):
    """Deux photographies : le relief et l'ombre, puis la part de seconde couleur. `floor_tint` : celle du fond."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    floor = points[:, 2].min() - .004
    points = np.r_[points, [[-1, -1, floor], [2, -1, floor], [2, 2, floor], [-1, 2, floor]]]
    tris = np.r_[tris, np.array([[0, 1, 2], [0, 2, 3]]) + len(points) - 4]
    mesh = bpy.data.meshes.new('étoffe')
    mesh.from_pydata(points.tolist(), [], tris.tolist())
    mesh.shade_smooth()
    layer = mesh.attributes.new('teinte', 'FLOAT', 'POINT')
    layer.data.foreach_set('value', np.r_[tint, np.full(4, float(floor_tint))])
    thing = bpy.data.objects.new('étoffe', mesh)
    scene.collection.objects.link(thing)
    mat = bpy.data.materials.new('relevé')
    if not mat.node_tree:
        mat.use_nodes = True
    nodes, link = mat.node_tree.nodes, mat.node_tree.links.new
    nodes.clear()
    out, light, pack, cut, half, place = (nodes.new(f'ShaderNode{kind}') for kind in ('OutputMaterial', 'Emission', 'CombineXYZ', 'SeparateXYZ', 'VectorMath', 'NewGeometry'))
    sky, read = nodes.new('ShaderNodeAmbientOcclusion'), nodes.new('ShaderNodeAttribute')
    sky.samples, sky.inputs['Distance'].default_value, read.attribute_name = 16, pitch * 1.6, 'teinte'
    half.operation = 'MULTIPLY_ADD'
    half.inputs[1].default_value = half.inputs[2].default_value = (.5, .5, .5)
    link(place.outputs['Normal'], half.inputs[0])
    link(half.outputs[0], cut.inputs[0])
    link(cut.outputs[0], pack.inputs[0])
    link(cut.outputs[1], pack.inputs[1])
    link(sky.outputs['AO'], pack.inputs[2])
    link(light.outputs[0], out.inputs['Surface'])
    mesh.materials.append(mat)
    camera = bpy.data.objects.new('vue', bpy.data.cameras.new('vue'))
    camera.data.type, camera.data.ortho_scale, camera.location = 'ORTHO', 1, (.5, .5, 2)
    scene.collection.objects.link(camera)
    scene.camera, scene.render.engine = camera, 'CYCLES'
    scene.cycles.use_denoising, scene.cycles.max_bounces = False, 0
    scene.render.resolution_x = scene.render.resolution_y = side
    scene.render.image_settings.file_format, scene.render.image_settings.color_depth = 'OPEN_EXR', '32'
    shots = []
    with tempfile.TemporaryDirectory() as folder:
        for name, source, samples in (('relief', pack.outputs[0], 48), ('teinte', read.outputs['Fac'], 32)):
            link(source, light.inputs['Color'])
            scene.cycles.samples, scene.render.filepath = samples, os.path.join(folder, f'{name}.exr')
            bpy.ops.render.render(write_still=True)
            image = bpy.data.images.load(scene.render.filepath)
            image.colorspace_settings.name = 'Non-Color'
            raw = np.empty(side * side * 4, np.float32)
            image.pixels.foreach_get(raw)
            bpy.data.images.remove(image)
            shots.append(raw.reshape(-1, 4))
    return np.c_[shots[0][:, :3], shots[1][:, 0]]


def swatch(name):
    """Tuile d'une étoffe : quatre octets par pixel, première rangée en bas."""
    make, side = ETOFFES[name]
    volume, pitch = make(np.random.default_rng(list(ETOFFES).index(name) + 41))
    seen = picture(*volume, pitch, side, name in AJOUREES)
    seen[:, :2] -= seen[:, :2].mean(0) - .5  # à plat en moyenne : de loin, l'étoffe ne penche pas
    shade = seen[:, 2]
    spread = np.percentile(abs(shade - shade.mean()), 98)
    seen[:, 2] = MEAN + (shade - shade.mean()) / max(spread, 1e-6) * .40
    return dict(image=np.round(np.clip(seen, 0, 1) * 255).astype(np.uint8).ravel(), side=side)
