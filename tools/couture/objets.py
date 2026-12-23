# Petites pièces de maroquinerie et de quincaillerie : tubes, bandes et points de couture. Un volume = (points, triangles).
import bmesh
import bpy
import numpy as np


def joined(*volumes):
    points, tris, start = [], [], 0
    for p, t in volumes:
        points.append(np.asarray(p, float))
        tris.append(np.asarray(t, int) + start)
        start += len(points[-1])
    return np.concatenate(points), np.concatenate(tris)


def lofted(rows, loop=True, ends=False):
    """Relie des rangées de points de même longueur. `loop` : chaque rangée se referme ; `ends` : la dernière rejoint la première."""
    rows = np.asarray(rows, float)
    m, n = rows.shape[:2]
    down, across = np.arange(m if ends else m - 1), np.arange(n if loop else n - 1)
    a, b = np.meshgrid(down, across, indexing='ij')
    a, b = a.ravel(), b.ravel()
    c, d = (a + 1) % m, (b + 1) % n
    quad = np.stack([a * n + b, a * n + d, c * n + d, c * n + b], 1)
    return rows.reshape(-1, 3), np.concatenate([quad[:, [0, 1, 2]], quad[:, [0, 2, 3]]])


def capped(ring, up):
    """Bouche un contour presque plat par un éventail de triangles depuis son milieu."""
    n = len(ring)
    fan = np.stack([np.full(n, n), np.arange(n), (np.arange(n) + 1) % n], 1)
    a, b = ring - ring.mean(0), np.roll(ring, -1, 0) - ring.mean(0)
    return np.concatenate([ring, ring.mean(0)[None]]), fan if (np.cross(a, b).sum(0) * up).sum() > 0 else fan[:, ::-1]


def tube(path, wide, thick=None, sides=8, facing=None, closed=False):
    """Tube le long d'un chemin. `thick` différent de `wide` : lacet plat, posé à plat selon `facing` (normale en chaque point)."""
    path, thick = np.asarray(path, float), thick or wide
    d = (np.roll(path, -1, 0) - np.roll(path, 1, 0)) if closed else np.gradient(path, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    n = np.asarray(facing, float) if facing is not None else np.tile([.1, .99, .1], (len(path), 1))
    n = n - d * (n * d).sum(1, keepdims=True)
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    s = np.cross(d, n)
    a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    rows = path[:, None] + s[:, None] * (np.cos(a) * wide)[None, :, None] + n[:, None] * (np.sin(a) * thick)[None, :, None]
    body = lofted(rows, ends=closed)
    return body if closed else joined(body, capped(rows[0], -d[0]), capped(rows[-1], d[-1]))


def stitches(path, normals, step=.0042, size=.0029, thick=.00042):
    """Piqûre : un petit fil bombé tous les `step` mètres le long d'un chemin."""
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    if run[-1] < step:
        return np.zeros((0, 3)), np.zeros((0, 3), int)
    at = lambda s, v: np.stack([np.interp(s, run, v[:, k]) for k in range(3)], 1)
    mid = np.arange(step / 2, run[-1], step)
    a, b, n = at(mid - size / 2, path), at(mid + size / 2, path), at(mid, normals)
    d = b - a
    s = np.cross(d / np.linalg.norm(d, axis=1, keepdims=True), n) * thick
    m = (a + b) / 2
    corners = np.stack([a, m + s, b, m - s, m + n * thick * 1.5], 1).reshape(-1, 3)
    faces = np.array([(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)])
    return corners, (faces[None] + np.arange(len(mid))[:, None, None] * 5).reshape(-1, 3)


def wrapped(points):
    """Enveloppe convexe d'un objet : une forme lisse, sans rien où le tissu puisse s'accrocher."""
    shape = bmesh.new()
    for p in points.tolist():
        shape.verts.new(p)
    found = bmesh.ops.convex_hull(shape, input=shape.verts)
    faces = [f for f in found['geom'] if isinstance(f, bmesh.types.BMFace)]
    index = {v: i for i, v in enumerate(dict.fromkeys(v for f in faces for v in f.verts))}
    out = np.array([v.co[:] for v in index]), np.array([[index[v] for v in f.verts] for f in faces])
    shape.free()
    return out


def shaded(volume, angle, centre, step):
    """
    Pièce prête pour l'application : Blender calcule les normales, en gardant vives les arêtes plus marquées que `angle` degrés.
    Un point est dédoublé là où la lumière casse. Places en pas de `step` mètres depuis `centre`, normales sur un octet.
    """
    points, tris = volume
    mesh = bpy.data.meshes.new('pièce')
    mesh.from_pydata(points.tolist(), [], tris.tolist())
    mesh.shade_smooth()
    mesh.set_sharp_from_angle(angle=np.radians(angle))
    normals, index = np.empty(len(mesh.loops) * 3), np.empty(len(mesh.loops), int)
    mesh.corner_normals.foreach_get('vector', normals)
    mesh.loops.foreach_get('vertex_index', index)
    bpy.data.meshes.remove(mesh)
    normals = np.round(normals.reshape(-1, 3) * 127).astype(int)
    key, inverse = np.unique(np.concatenate([index[:, None], normals // 4], 1), axis=0, return_inverse=True)
    first = np.zeros(len(key), int)
    first[inverse[::-1]] = np.arange(len(index))[::-1]
    if len(key) > 65535:
        raise RuntimeError(f'Pièce trop fine : {len(key)} points')
    return dict(position=np.round((points[index[first]] - centre) / step).astype('<i2').ravel(), normal=normals[first].astype('i1').ravel(), index=inverse.astype('<u2').ravel())
