# Les cols, montés le long de l'encolure réelle du vêtement une fois porté : bord-côte, col officier, col montant, ganse ou col rabattu.
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

# Profils des cols fermés : (écart vers l'extérieur, hauteur le long du cou), en mètres.
PROFILES = {
    'cote': [(.0035, -.0075), (.0052, -.002), (.0046, .008), (.0015, .0165), (-.0020, .0176), (-.0044, .0155), (-.0042, .006), (-.0032, -.0075)],
    'officier': [(.0036, -.007), (.0036, .003), (.0022, .020), (.0012, .032), (-.0006, .0342), (-.0024, .032), (-.0020, .003), (-.0018, -.006)],
    'montant': [(.0036, -.007), (.0040, .004), (.0030, .022), (.0022, .040), (.0008, .0435), (-.0014, .040), (-.0014, .004), (-.0016, -.006)],
    'gansé': [(.0034, -.0065), (.0046, -.003), (.0044, .0005), (.0022, .0030), (-.0004, .0030), (-.0024, .0006), (-.0024, -.003), (-.0020, -.0065)],
}
RINGS, GROUND = 96, .0022
FOLD, MID = 5, 7  # rang du pli et du milieu du tombant dans un col rabattu


def resampled(path, n, closed):
    """Encolure lissée et parcourue à pas égaux."""
    p = path.copy()
    for _ in range(12):
        near = (np.roll(p, 1, 0) + np.roll(p, -1, 0)) / 2
        if not closed:
            near[[0, -1]] = p[[0, -1]]
        p = p * .5 + near * .5
    if closed:
        p = np.concatenate([p, p[:1]])
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    at = np.linspace(0, run[-1], n + 1)
    return np.stack([np.interp(at, run, p[:, k]) for k in range(3)], 1)[:n if closed else n + 1]


def frame(line):
    """Axe du cou (perpendiculaire au plan moyen de l'encolure) et direction vers l'extérieur en chaque point."""
    middle = line.mean(0)
    axis = np.linalg.svd(line - middle)[2][2]
    axis = axis * np.sign(axis[1]) * [0, 1, 1]
    axis /= np.linalg.norm(axis)
    out = line - middle
    out -= np.outer(out @ axis, axis)
    return axis, out / np.linalg.norm(out, axis=1)[:, None]


def pushed(tree, p, lift):
    """Repousse un point qui passe sous une surface à moins de `lift`."""
    for _ in range(4):
        near, normal, _, _ = tree.find_nearest(Vector(p))
        depth = (Vector(p) - near).dot(normal)
        if depth >= lift:
            break
        p = p + np.array(normal) * (lift - depth)
    return p


def turned_down(line, axis, out, cloth, skin):
    """Col rabattu : un pied droit cousu à l'encolure, puis un tombant couché sur le tissu, en pointe devant."""
    front, rings, n = np.cross([1, 0, 0], axis), [], len(line) - 1
    for i, (p, o) in enumerate(zip(line, out)):
        ahead, edge = max(0, o @ front), min(i, n - i) / n
        tip = np.exp(-(edge / .075) ** 2)
        stand, drop, flare = .030 - .005 * ahead, .046 + .034 * tip, .016 + .018 * ahead
        slide = np.array([tip * .018 * (1 if i < n / 2 else -1), 0, 0])
        at = lambda off, high, share=0: p + o * off + axis * high + slide * share
        stand_up = [at(-.0030, -.012), at(-.0035, .008), at(-.0040, stand * .75), at(-.0015, stand), at(.0030, stand + .003), at(.0075, stand)]
        fall = [pushed(cloth, at(.009 + flare * t, stand - drop * t, t), .0075 - .0025 * t) for t in (.3, .6, .85, 1)]
        rings.append([pushed(skin, q, .0015) for q in stand_up] + fall + [pushed(cloth, at(.008 + flare, stand - drop + .001, 1), GROUND)])
    return np.array(rings)


def collar(kind, neckline, garment, body):
    """
    `neckline` : points de l'encolure dans l'ordre ; `garment`, `body` : (points, triangles) du vêtement et du corps.
    Rend les points du col, ses triangles, son dépliage (le long du pli, sous le pli) et le bord du tombant.
    """
    trees = [BVHTree.FromPolygons(points.tolist(), tris.tolist()) for points, tris in (garment, body)]
    closed = kind in PROFILES
    line = resampled(neckline, RINGS, closed)
    axis, out = frame(line)
    if closed:
        rings = np.array([[pushed(trees[1], p + o * off + axis * high, .0015) for off, high in PROFILES[kind]] for p, o in zip(line, out)])
    else:
        rings = turned_down(line, axis, out, *trees)
    n, m = rings.shape[:2]
    i, j = np.meshgrid(np.arange(n if closed else n - 1), np.arange(m - 1), indexing='ij')
    a, b = (i * m + j).ravel(), ((i + 1) % n * m + j).ravel()
    tris = np.concatenate([np.stack([a, b, b + 1], 1), np.stack([a, b + 1, a + 1], 1)])
    # La face visible doit regarder dehors. On la juge sur la nuque : au tombant si le col est rabattu, car son pied regarde le cou.
    ring, column = n // 2, 0 if closed else MID
    mid = rings.reshape(-1, 3)[tris[ring * (m - 1) + column]]
    if np.cross(mid[1] - mid[0], mid[2] - mid[0]) @ out[ring] < 0:
        tris = tris[:, ::-1]
    along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(rings[:, min(MID, m - 1)], axis=0), axis=1))])
    down = np.concatenate([np.zeros((n, 1)), np.cumsum(np.linalg.norm(np.diff(rings, axis=1), axis=2), axis=1)], 1)
    lay = np.stack([np.repeat(along / along[-1] - .5, m), (down - down[:, FOLD:FOLD + 1]).ravel()], 1)
    border = np.zeros((0, 3)) if closed else np.concatenate([rings[0, 6:9], rings[:, 9], rings[-1, 6:9][::-1]])
    return dict(points=rings.reshape(-1, 3), tris=tris, lay=lay, border=border, tree=trees[0])
