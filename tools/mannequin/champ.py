# Le corps comme champ de distance sur une grille : lisser, fondre et couper sans toucher à la topologie.
import numpy as np
import openvdb

H, FAR = .003, .03  # pas de la grille, épaisseur connue de part et d'autre de la peau
BOX = np.array([[-.66, .02, -.2], [.66, 1.86, .2]])
DIMS = np.round((BOX[1] - BOX[0]) / H).astype(int) + 1
AXES = [BOX[0][i] + H * np.arange(DIMS[i]) for i in range(3)]


def placed(cell=H):
    t = openvdb.createLinearTransform(voxelSize=cell)
    t.postTranslate(tuple(BOX[0]))
    return t


def field_of(points, triangles):
    g = openvdb.FloatGrid.createLevelSetFromPolygons(np.array(points, np.float32), triangles=np.array(triangles, np.uint32), transform=placed(), halfWidth=FAR / H)
    a = np.empty(DIMS, np.float32)
    g.copyToArray(a)
    return a


def surface(a, every=3):
    """
    Peau en quadrilatères réguliers, un nœud de grille sur `every`. Un maillage égal partout plie bien :
    un maillage allégé garderait des arêtes de plusieurs centimètres en travers du genou.
    """
    g = openvdb.FloatGrid(FAR)
    g.copyFromArray(a[::every, ::every, ::every].copy())
    g.transform, g.gridClass = placed(H * every), openvdb.GridClass.LEVEL_SET
    points, quads = g.convertToQuads(isovalue=0.)
    points = points.astype(float)
    for _ in range(3):
        off, n = normals(a, points)
        points -= n * off[:, None]
        points[abs(points[:, 0]) < H * every * .3, 0] = 0
    return points, quads[:, ::-1]


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def smin(a, b, k):
    h = np.clip(k - abs(a - b), 0, None) / k
    return np.minimum(a, b) - h * h * h * k / 6


def ball(at, radii, grid):
    """Distance approchée à un ellipsoïde."""
    k = np.sqrt(sum(((w - o) / r) ** 2 for w, o, r in zip(grid, at, radii)))
    m = np.sqrt(sum(((w - o) / r ** 2) ** 2 for w, o, r in zip(grid, at, radii)))
    return k * (k - 1) / np.maximum(m, 1e-6)


def blur(a, sigma):
    r = int(np.ceil(2.6 * sigma / H))
    kernel = np.exp(-.5 * (np.arange(-r, r + 1) * H / sigma) ** 2)
    kernel /= kernel.sum()
    for axis in range(3):
        pad = [(r, r) if i == axis else (0, 0) for i in range(3)]
        wide, out = np.pad(a, pad, mode='edge'), np.zeros_like(a)
        for i, w in enumerate(kernel):
            out += np.float32(w) * wide[tuple(slice(i, i + a.shape[axis]) if k == axis else slice(None) for k in range(3))]
        a = out
    return a


def window(lo, hi):
    s = tuple(slice(max(0, int((lo[i] - BOX[0][i]) / H)), min(DIMS[i], int((hi[i] - BOX[0][i]) / H) + 2)) for i in range(3))
    return s, np.meshgrid(*[AXES[i][s[i]] for i in range(3)], indexing='ij')


def soothed(a, at, radius, sigma):
    """Efface un détail du vivant dans une boule aux bords fondus. Rend un nouveau champ."""
    at, out = np.array(at), a.copy()
    s, grid = window(at - radius - .03, at + radius + .03)
    away = np.sqrt(sum((w - o) ** 2 for w, o in zip(grid, at)))
    out[s] = a[s] + (blur(a[s], sigma) - a[s]) * (1 - step(radius * .55, radius, away))
    return out


def normals(a, p):
    """Écart de chaque point à la surface et sa normale, lus sur la grille : des reflets plus lisses que le maillage."""
    def at(q):
        g = np.clip((q - BOX[0]) / H, 0, DIMS - 1.001)
        i = g.astype(int)
        f, total = g - i, 0
        for corner in np.ndindex(2, 2, 2):
            total = total + a[tuple((i + corner).T)] * np.prod(np.where(corner, f, 1 - f), axis=1)
        return total
    e = .004 * np.eye(3)
    n = np.stack([at(p + d) - at(p - d) for d in e], 1)
    return at(p), n / np.linalg.norm(n, axis=1)[:, None]
