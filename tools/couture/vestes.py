# Vestes et manteaux : la coupe du devant ouvert, et les cols qui se rabattent sur lui, châle ou tailleur.
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from cols import frame, resampled
from corps import along, around, smooth
from patron import bezier, flipped, length, sleeve, torso

RINGS = 132  # tranches du col, d'un bout à l'autre
LIFT, EDGE = .0050, .0032  # épaisseur du col au pli, puis à son bord
STEPS = 9  # points du tombant, du pli au bord


def opened(m, sheet):
    """Le devant : encolure en V jusqu'au bouton, et ourlet qui s'ouvre sous lui."""
    (low, high), gap, corner = sheet['croise'], sheet['ecart'], sheet['coin']
    neck, hem = np.array([m['encolure'], m['haut']]), np.array(m['ourlet'])
    v = bezier((0, low), (neck[0] * .30, low + (neck[1] - low) * .30), (neck[0] * .86, low + (neck[1] - low) * .72), neck)
    front = np.array([gap, hem[1]])
    edge = np.concatenate([bezier(hem, hem * [.8, 1], [gap + corner * 1.6, hem[1]], front + [corner, 0], 20),
                           bezier(front + [corner, 0], front + [corner * .3, 0], front + [0, corner * .35], front + [-gap * corner / (high - hem[1]), corner], 14)[1:],
                           np.array([[0, high]])])
    changed = {'encolureG': v, 'encolureD': flipped(v), 'ourlet': np.concatenate([edge, flipped(edge)[1:]])}
    return [(name, changed.get(name, path)) for name, path in torso(dict(m, creux=m['haut'] - low), 'devant')]


def cut(sheet, joints):
    m, s = sheet['buste'], sheet['manche']
    front, back = opened(m, sheet), torso(m, 'dos')
    arm = sleeve(s, [length(dict(face)['emmanchureG']) for face in (front, back)])
    half, widths = m['aisselle'][0], [(t, u) for u, t in s['coude']] + [(s['manche'], s['poignet'])]
    return {'devant': (front, around(1, half), False), 'dos': (back, around(-1, half), True),
            'mancheG': (arm, along(1, joints, s['bras'], widths), True), 'mancheD': (arm, along(-1, joints, s['bras'], widths), False)}


def walked(tree, start, way, far, lift):
    """Avance de `far` sur le tissu, tout droit dans le sens `way`, et se tient à `lift` au-dessus de lui. `far` et `lift` : une valeur par point."""
    out, p, w, run = [], np.array(start, float), np.array(way, float), 0
    for goal, high in zip(far, lift):
        while run < goal - 1e-6:
            step = min(.004, goal - run)
            near, normal, _, _ = tree.find_nearest(Vector(p + w * step))
            n = np.array(normal)
            w = w - n * (w @ n)
            w /= np.linalg.norm(w)
            p, run = np.array(near), run + step
        near, normal, _, _ = tree.find_nearest(Vector(p))
        out.append(np.array(near) + np.array(normal) * high)
    return np.array(out)


def slices(sheet):
    """Tranches d'une moitié de col, du bas du V à la nuque : (chemin, largeur, biais). Une entaille se fait de deux tranches au même endroit."""
    n, notch = RINGS // 2, sheet.get('cran')
    width = lambda t, table: np.interp(t, *np.array(table).T)
    if notch is None:
        return [(t, width(t, sheet['revers']), 0) for t in np.linspace(0, 1, n + 1)]
    k, gorge = round(n * notch), .040
    first = [(t, width(t, sheet['revers']), .10 * smooth(notch - .22, notch, t)) for t in np.linspace(0, notch, k)]
    rest = [(t, width(t, sheet['collet']), .42 * smooth(notch + .20, notch, t)) for t in np.linspace(notch + .006, 1, n - k)]
    return [*first, (notch, gorge, .10), (notch + .006, gorge, .42), *rest]


def folded(sheet, neckline, garment):
    """
    Col rabattu sur le vêtement, du bas du V au bas du V en passant par la nuque, où il a un pied.
    `neckline` : points de l'encolure ; `garment` : points et triangles. Rend le même dictionnaire que `cols.collar`.
    """
    points, tris = garment
    tree, line = BVHTree.FromPolygons(points.tolist(), tris.tolist()), resampled(neckline, 400, False)
    run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
    axis = frame(line[line[:, 1] > 1.45])[0]
    half = slices(sheet)
    walk = [(t * .5, w, b) for t, w, b in half] + [(1 - t * .5, w, -b) for t, w, b in half[::-1][1:]]
    at = lambda share: np.array([np.interp(share * run[-1], run, line[:, k]) for k in range(3)])
    rings = []
    for share, width, lean in walk:
        p, side = at(share), at(min(1, share + .004)) - at(max(0, share - .004))
        side /= np.linalg.norm(side)
        normal = np.array(tree.find_nearest(Vector(p))[1])
        # Sur le tissu, en s'éloignant de l'ouverture : vers l'épaule devant, vers le bas du dos à la nuque.
        out = np.cross(normal, side)
        away = p - np.array([0, p[1] + .05, -.02])
        out = out * np.sign(out @ away)
        way = out + side * lean
        way /= np.linalg.norm(way)
        t = min(share, 1 - share) * 2
        stand = sheet['pied'] * smooth(sheet.get('cran', .42) - .02, .74, t)
        flat = max(width - stand, .003)
        steps = np.linspace(0, 1, STEPS)[1:]
        lay = walked(tree, p + out * .001, way, flat * steps, EDGE + (LIFT - EDGE) * (1 - steps))
        top = p + axis * stand + normal * (LIFT * .8) + out * .001
        # Le tombant quitte le pli et rejoint le tissu sur la moitié de sa largeur.
        drop = np.clip(1 - steps / .75, 0, 1)[:, None] ** 1.5 * stand
        lay = lay + axis * drop * .92 + (out * .006 * min(1, stand / .02)) * np.sin(np.pi * np.clip(steps / .75, 0, 1))[:, None]
        inside = [p + out * .014 - normal * .0022 - axis * stand * .2, p - out * .0010 - normal * .0012 + axis * stand * .25, p - out * .0026 + axis * stand * .8 + normal * .001]
        near, n2, _, _ = tree.find_nearest(Vector(lay[-1]))
        rings.append([*inside, top, *lay, np.array(near) + np.array(n2) * .0008])
    rings = smoothed(np.array(rings), [i for i in range(1, len(walk)) if abs(walk[i][1] - walk[i - 1][1]) > .008 or abs(walk[i][0] - walk[i - 1][0]) < .004])
    n, m = rings.shape[:2]
    i, j = np.meshgrid(np.arange(n - 1), np.arange(m - 1), indexing='ij')
    a, b = (i * m + j).ravel(), ((i + 1) * m + j).ravel()
    faces = np.concatenate([np.stack([a, b, b + 1], 1), np.stack([a, b + 1, a + 1], 1)])
    flat = rings.reshape(-1, 3)
    mid = flat[faces[(n // 4) * (m - 1) + m - 3]]
    if np.cross(mid[1] - mid[0], mid[2] - mid[0]) @ np.array(tree.find_nearest(Vector(mid.mean(0)))[1]) < 0:
        faces = faces[:, ::-1]
    ahead = np.r_[0, np.cumsum(np.linalg.norm(np.diff(rings[:, 3], axis=0), axis=1))]
    down = np.c_[np.zeros(n), np.cumsum(np.linalg.norm(np.diff(rings, axis=1), axis=2), axis=1)]
    lay = np.stack([np.repeat((ahead - ahead[-1] / 2) / .488, m), (down - down[:, 3:4]).ravel()], 1)
    return dict(points=flat, tris=faces, lay=lay, border=rings[:, -2], tree=tree)


def smoothed(rings, cuts, rounds=6):
    """Efface les frissons du tissu d'une tranche à l'autre, sans adoucir les entailles."""
    free = np.ones(len(rings), bool)
    free[[0, len(rings) - 1]] = False
    for c in cuts:
        free[[c - 1, c]] = False
    out = rings.copy()
    for _ in range(rounds):
        near = (np.roll(out, 1, 0) + np.roll(out, -1, 0)) / 2
        out[free] = out[free] * .5 + near[free] * .5
    return out
