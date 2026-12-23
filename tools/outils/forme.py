# Formes de base pour les outils de couture. Z vers le haut, mètres ; chaque maillage naît avec son dépliage, à l'échelle réelle.
import math
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector

TAU = 2 * math.pi
SHARP = math.radians(38)


def pose(name, bm, matter, sharp=SHARP):
    """Fait d'un bmesh un objet lissé, arêtes vives gardées, avec sa matière."""
    mesh = bpy.data.meshes.new(name)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    mesh.shade_smooth()
    mesh.set_sharp_from_angle(angle=sharp)
    o = bpy.data.objects.new(name, mesh)
    o.data.materials.append(matter)
    bpy.context.scene.collection.objects.link(o)
    return o


def rounded(points, r, n=3, closed=False):
    """Adoucit les coins d'un profil : aucune arête réelle n'est parfaitement vive, et c'est elle qui accroche la lumière."""
    pts = [Vector(p) for p in points]
    out = []
    for i, p in enumerate(pts):
        if not closed and i in (0, len(pts) - 1):
            out.append(p)
            continue
        a, b = pts[i - 1], pts[(i + 1) % len(pts)]
        u, v = a - p, b - p
        if u.length < 1e-6 or v.length < 1e-6 or abs(u.normalized().cross(v.normalized())) < .05:
            out.append(p)
            continue
        cut = min(r, u.length * .45, v.length * .45)
        s, e = p + u.normalized() * cut, p + v.normalized() * cut
        out += [s * (1 - t) ** 2 + p * 2 * t * (1 - t) + e * t * t for t in (k / n for k in range(n + 1))]
    return [tuple(p) for p in out]


def lathe(name, profile, matter, segs=64, tile=(.5, .5), turn=lambda a: 1, sharp=SHARP, upright=False):
    """Tourne un profil (rayon, hauteur). Dépliage : tour complet en U, longueur du profil en V ; `upright` couche le fil du bois le long de l'axe."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    rings, along, run = [], [], 0.
    for i, (r, z) in enumerate(profile):
        if i:
            run += math.hypot(r - profile[i - 1][0], z - profile[i - 1][1])
        along.append(run)
        rings.append([bm.verts.new((0, 0, z))] if r < 1e-6 else [bm.verts.new((r * turn(a) * math.cos(a), r * turn(a) * math.sin(a), z)) for a in (TAU * j / segs for j in range(segs))])
    widest = max(r for r, _ in profile)
    laps = max(1, round(TAU * widest / tile[0]))
    for i in range(len(rings) - 1):
        a, b = rings[i], rings[i + 1]
        for j in range(segs):
            k = (j + 1) % segs
            corners = [(a[j % len(a)], j, i), (a[k % len(a)], j + 1, i), (b[k % len(b)], j + 1, i + 1), (b[j % len(b)], j, i + 1)]
            seen, face = set(), []
            for c in corners:
                if c[0] not in seen:
                    seen.add(c[0])
                    face.append(c)
            if len(face) < 3:
                continue
            f = bm.faces.new([c[0] for c in face])
            for loop, (_, ju, iv) in zip(f.loops, face):
                around, height = ju / segs * laps, along[iv] / tile[1]
                loop[uv].uv = (height, around) if upright else (around, height)
    return pose(name, bm, matter, sharp)


def spline(points, n, closed=False):
    """Courbe de Catmull-Rom passant par tous les points ; fermée, elle boucle sans coin."""
    p = [Vector(q) for q in points]
    p = [p[-1], *p, p[0], p[1]] if closed else [p[0] * 2 - p[1], *p, p[-1] * 2 - p[-2]]
    out = []
    for i in range(1, len(p) - 2):
        for k in range(n):
            t = k / n
            a, b, c, d = p[i - 1:i + 3]
            out.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out if closed else [*out, p[-2]]


def oval(n=16, power=2.):
    """Section unité : ronde à 2, rectangle aux coins doux au-delà."""
    return [(math.copysign(abs(math.cos(a)) ** (2 / power), math.cos(a)), math.copysign(abs(math.sin(a)) ** (2 / power), math.sin(a))) for a in (TAU * i / n for i in range(n))]


def sweep(name, path, size, matter, section=None, up=(0, 1, 0), tile=(.3, .3), closed=False, caps=True, sharp=SHARP):
    """Tire une section le long d'un chemin. `size(t)` donne ses demi-largeurs (côté, haut) ; `up` fixe son orientation."""
    section = section or oval()
    path = [Vector(p) for p in path]
    n, m = len(path), len(section)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    rings, run, along = [], 0., []
    for i, p in enumerate(path):
        before, after = path[(i - 1) % n if closed else max(0, i - 1)], path[(i + 1) % n if closed else min(n - 1, i + 1)]
        d = (after - before).normalized()
        side = d.cross(Vector(up)).normalized()
        top = side.cross(d)
        w, h = size(i / (n if closed else n - 1))
        run += (p - path[i - 1]).length if i else 0
        along.append(run)
        rings.append([bm.verts.new(p + side * x * w + top * y * h) for x, y in section])
    girth = max(1, round(TAU * max(max(size(i / 8)) for i in range(9)) / tile[0]))
    for i in range(n if closed else n - 1):
        a, b = rings[i], rings[(i + 1) % n]
        end = along[i + 1] if i + 1 < n else run + (path[0] - path[-1]).length
        for j in range(m):
            f = bm.faces.new((a[j], a[(j + 1) % m], b[(j + 1) % m], b[j]))
            for loop, (u, v) in zip(f.loops, ((j, along[i]), (j + 1, along[i]), (j + 1, end), (j, end))):
                loop[uv].uv = (v / tile[1], u / m * girth)
    if caps and not closed:
        for ring in (rings[0], rings[-1]):
            f = bm.faces.new(ring)
            for loop, (x, y) in zip(f.loops, section):
                loop[uv].uv = (x * .1, y * .1)
    return pose(name, bm, matter, sharp)


def boxed(mesh, tile):
    """Dépliage par projection sur les trois plans, à l'échelle."""
    uv = mesh.uv_layers.active or mesh.uv_layers.new(name='UVMap')
    for f in mesh.polygons:
        axis = max(range(3), key=lambda k: abs(f.normal[k]))
        for i in f.loop_indices:
            p = mesh.vertices[mesh.loops[i].vertex_index].co
            uv.data[i].uv = {0: (p.y, p.z), 1: (p.x, p.z), 2: (p.x, p.y)}[axis][0] / tile, {0: (p.y, p.z), 1: (p.x, p.z), 2: (p.x, p.y)}[axis][1] / tile


def block(name, size, matter, at=(0, 0, 0), r=.006, n=3, tile=.5, taper=1.):
    """Pavé aux arêtes adoucies."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        k = taper if v.co.z < 0 else 1
        v.co = Vector((v.co.x * size[0] * k, v.co.y * size[1] * k, v.co.z * size[2])) + Vector(at)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(r, min(size) * .45), segments=n, profile=.5, affect='EDGES')
    bm.normal_update()
    o = pose(name, bm, matter)
    boxed(o.data, tile)
    return o


def plate(name, outline, depth, matter, r=.004, holes=(), tile=.3, plane='XZ', resolution=3):
    """Découpe une plaque dans un contour (x, z) et chanfreine son bord. Les trous suivent la même règle."""
    curve = bpy.data.curves.new(name, 'CURVE')
    curve.dimensions, curve.fill_mode = '2D', 'BOTH'
    curve.extrude, curve.bevel_depth, curve.bevel_resolution = max(1e-5, depth / 2 - r), r, resolution
    for ring in (outline, *holes):
        s = curve.splines.new('POLY')
        s.points.add(len(ring) - 1)
        for p, (x, z) in zip(s.points, ring):
            p.co = (x, z, 0, 1)
        s.use_cyclic_u = True
    # Le chanfrein élargit le contour : on le rentre d'autant pour garder la cote.
    curve.offset = -r
    o = solid(bpy.data.objects.new(name, curve), matter)
    if plane == 'XZ':
        o.data.transform(Matrix.Rotation(math.pi / 2, 4, 'X'))
    boxed(o.data, tile)
    return o


def solid(source, matter=None):
    """Convertit une courbe ou un texte en maillage propre."""
    bpy.context.scene.collection.objects.link(source)
    bpy.context.view_layer.update()
    mesh = bpy.data.meshes.new_from_object(source.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    name = source.name
    bpy.data.objects.remove(source)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bpy.data.meshes.remove(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)
    return pose(name, bm, matter)


def words(name, text, font, size, matter, depth=.002, width=None):
    """Texte en relief, centré, debout face à -Y."""
    curve = bpy.data.curves.new(name, 'FONT')
    curve.body, curve.size, curve.extrude, curve.resolution_u = text, size, depth / 2, 2
    curve.align_x, curve.align_y = 'CENTER', 'CENTER'
    if font:
        curve.font = bpy.data.fonts.load(font, check_existing=True)
    o = solid(bpy.data.objects.new(name, curve), matter)
    if width:
        o.data.transform(Matrix.Diagonal((*[width / max(1e-6, o.dimensions.x or extent(o)[0])] * 2, 1, 1)))
    o.data.transform(Matrix.Rotation(math.pi / 2, 4, 'X'))
    boxed(o.data, .3)
    return o


def extent(o):
    p = np.array([v.co for v in o.data.vertices])
    return p.max(0) - p.min(0)


def cut(o, *tools, r=0):
    """Creuse un objet avec d'autres, puis les retire."""
    for t in tools:
        b = o.modifiers.new('creux', 'BOOLEAN')
        b.operation, b.object, b.solver = 'DIFFERENCE', t, 'EXACT'
    if r:
        v = o.modifiers.new('chanfrein', 'BEVEL')
        v.width, v.segments, v.limit_method, v.angle_limit = r, 2, 'ANGLE', math.radians(40)
    freeze(o)
    for t in tools:
        bpy.data.objects.remove(t)
    return o


def freeze(o, sharp=SHARP):
    """Applique les modificateurs."""
    bpy.context.view_layer.update()
    mesh = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()), preserve_all_data_layers=True, depsgraph=bpy.context.evaluated_depsgraph_get())
    old, o.data = o.data, mesh
    o.modifiers.clear()
    bpy.data.meshes.remove(old)
    mesh.shade_smooth()
    mesh.set_sharp_from_angle(angle=sharp)
    return o


def moved(o, at=(0, 0, 0), turn=None, scale=None):
    """Déplace la matière elle-même : l'origine de l'objet, son pivot, ne bouge pas."""
    m = Matrix.Translation(at)
    if turn:
        m = m @ turn
    if scale is not None:
        m = m @ Matrix.Diagonal((*((scale,) * 3 if isinstance(scale, (int, float)) else scale), 1))
    o.data.transform(m)
    if m.determinant() < 0:
        o.data.flip_normals()
    return o


def joined(name, *parts):
    """Réunit des pièces en un seul objet, une matière par surface."""
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = o.data.name = name
    return o


def spin(axis, degrees):
    return Matrix.Rotation(math.radians(degrees), 4, axis)


def fused(name, matter, *parts, voxel=.007, smooth=10, ratio=.4, tile=.4):
    """Fond plusieurs volumes en une seule fonte : les angles rentrants se remplissent comme dans un moule."""
    o = joined(name, *parts)
    r = o.modifiers.new('moule', 'REMESH')
    r.mode, r.voxel_size = 'VOXEL', voxel
    m = o.modifiers.new('polissage', 'SMOOTH')
    m.factor, m.iterations = .5, smooth
    d = o.modifiers.new('allègement', 'DECIMATE')
    d.ratio = ratio
    freeze(o, math.radians(60))
    o.data.materials.clear()
    o.data.materials.append(matter)
    boxed(o.data, tile)
    return o


def painted(o, colour):
    """Teinte une pièce par ses sommets, pour varier sans nouvelle matière."""
    layer = o.data.color_attributes.get('Teinte') or o.data.color_attributes.new('Teinte', 'FLOAT_COLOR', 'POINT')
    for c in layer.data:
        c.color = (*colour, 1)
    return o
