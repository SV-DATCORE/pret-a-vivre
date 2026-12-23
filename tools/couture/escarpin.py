# L'escarpin : une empeigne très décolletée bordée d'un passepoil, un petit nœud plat, une semelle fine et un petit talon.
import numpy as np
from mathutils.bvhtree import BVHTree

from forme import AXIS, curve, Last
from objets import capped, joined, lofted, tube
from souliers import rounded

SEAT = ((-.09, .0295), (-.03, .0285), (.02, .0185), (.07, .0095), (.12, .0095), (.190, .0170))  # le pied du mannequin est levé de deux centimètres au talon
TOE, MOUTH = .190, ((0, .1105), (.25, .0985), (.5, .0895), (.75, .0925), (1, .1005))
# Décolleté vu de côté : hauteur du bord le long du pied. Il remonte d'un coup devant : c'est là que commence l'empeigne.
OPENING = curve((-.10, .0625), (-.07, .0595), (-.04, .0500), (-.01, .0425), (.03, .0385), (.07, .0385), (.10, .0430), (.120, .0520), (.135, .0750), (.15, .1200))
UNDER, SOLE = .0050, .0045  # le cuir passe sous le pied, puis vient la semelle
AROUND, RISE = 168, 20
BREAST = -.046  # face avant du talon
ANKLE_TOP, LIFT = .118, .0004  # où le pied rejoint la jambe, et de combien il la recouvre


def facing(volume, way):
    """Tourne les faces dans le sens `way`, donné pour chaque point."""
    p, t = volume
    a, b, c = (p[t[:, k]] for k in range(3))
    return p, t if (np.cross(b - a, c - a) * way[t[:, 0]]).sum() > 0 else t[:, ::-1]


def blurred(grid):
    """Adoucit une grille de valeurs : le tour se referme, le haut et le bas non."""
    grid = (np.roll(grid, 1, 1) + 2 * grid + np.roll(grid, -1, 1)) / 4
    tall = np.concatenate([grid[:1], grid, grid[-1:]])
    return (tall[:-2] + 2 * tall[1:-1] + tall[2:]) / 4


def neckline(last, around):
    """Montée du bord pour chaque place autour du pied : la première où la forme dépasse le décolleté."""
    up = np.linspace(.05, 1.1, 240)
    u, v = np.meshgrid(around, up, indexing='ij')
    p = last.on(np.stack([u.ravel(), v.ravel()], 1))[0].reshape(u.shape + (3,))
    top = up[np.argmax(p[..., 1] > OPENING(p[..., 2]), axis=1)]
    for _ in range(6):
        top = (np.roll(top, 1) + 2 * top + np.roll(top, -1)) / 4
    return top


def upper(last, around, top):
    """Le cuir, d'une pièce : il part de sous le pied, monte jusqu'au bord et se retourne en doublure."""
    on = lambda v, height: last.on(np.stack([around, v], 1), height)[0]
    low = on(0 * top, .0004)
    drop = .0006 + (UNDER - .0006) * np.clip((low[:, 2] + .05) / .05, 0, 1)
    under = [low - np.stack([0 * drop, drop * share, 0 * drop], 1) for share in (1, .5)]
    outside = [on(top * share, .0004 + .0004 * share) for share in np.linspace(0, 1, RISE)]
    inside = [on(top + .004, .0002), on(top - .01, -.0014), on(top - .10, -.0026), on(np.maximum(top - .24, 0), -.0032)]
    points, tris = lofted(np.array(under + outside + inside))
    away = last.on(np.stack([np.tile(around, len(under) + RISE), np.concatenate([np.zeros(len(around) * len(under))] + [top * s for s in np.linspace(0, 1, RISE)])], 1))[1]
    way = np.zeros_like(points)
    way[:len(away)] = away
    return facing((points, tris), way), low - np.stack([0 * drop, drop, 0 * drop], 1)


def soled(low):
    """Semelle fine, juste en retrait du cuir."""
    out = np.roll(low, -1, 0) - np.roll(low, 1, 0)
    out = np.stack([out[:, 2], 0 * out[:, 0], -out[:, 0]], 1)
    out /= np.linalg.norm(out, axis=1, keepdims=True)
    out *= np.sign((out * (low - low.mean(0))).sum())
    level = lambda grow, down: np.stack([low[:, 0] + out[:, 0] * grow, np.maximum(low[:, 1] - down, 0), low[:, 2] + out[:, 2] * grow], 1)
    rows = np.array([level(-.004, -.0002), level(.0002, -.0002), level(.0007, .0006), level(.0006, SOLE - .0008), level(-.0008, SOLE)])
    return joined(facing(lofted(rows), np.tile(out, (len(rows), 1))), capped(rows[-1], np.array([0, -1., 0]))), out


def heeled(low, out):
    """Petit talon : le contour arrière du pied, resserré vers le sol, et son bonbout."""
    back = low[:, 2] < BREAST
    start = np.where(back & ~np.roll(back, 1))[0][0]
    keep = np.roll(np.arange(len(low)), -start)[:back.sum()]
    p, t = low[keep], np.linspace(0, 1, 14)[1:-1, None]
    face = p[-1] + (p[0] - p[-1]) * t - np.concatenate([0 * t, 0 * t, .0035 * np.sin(np.pi * t)], 1)
    edge, way = np.concatenate([p, face]), np.concatenate([out[keep], np.tile([0, 0, 1.], (len(face), 1))])
    top, middle = edge[:, 1] - SOLE + .0004, np.array([edge[:, 0].mean(), 0, -.0665])
    rows = []
    for share, inset in ((1, .0006), (.85, .0006), (.65, .0006), (.45, .0006), (.28, .0006), (.150, .0006), (.145, .0012), (.125, .0012), (.120, .0006), (.01, .0006), (0, .0012)):
        q = middle + (edge - middle) * (.58 + .42 * share ** 1.5) - way * inset
        q[:, 1] = top * share
        rows.append(q)
    return joined(facing(lofted(np.array(rows)), np.tile(way, (len(rows), 1))), capped(rows[-1], np.array([0, -1., 0])))


def bow(last, v):
    """Nœud plat posé sur l'empeigne, à la montée `v`."""
    parts = []
    for side in (-1, 1):
        loop = rounded(np.array([(0, 0), (.035, .035), (.085, .034), (.098, 0), (.080, -.030), (.035, -.028), (0, 0)]) * [side, 1] + [0, v], 3)
        t = np.linspace(0, 1, len(loop))
        p, n = last.on(loop, .0016 + .0016 * np.sin(np.pi * t))
        parts.append(tube(p, .0024, .0006, 8, n))
    p, n = last.on(np.array([[0, v - .034], [0, v], [0, v + .034]]), np.array([.0024, .0044, .0024]))
    return joined(*parts, tube(p, .0032, .0011, 10, n))


def foot(last, around, skin):
    """
    Pied de vitrine, lisse et sans orteils : la forme du bottier, juste sous le cuir. Le mannequin n'en a pas : ses autres chaussures le cachent.
    Il enveloppe la jambe (`skin`, points et triangles) et vient mourir dessus au-dessus de la cheville.
    """
    ups, around = np.linspace(.10, 1.45, 34), around[::2]
    place = np.stack([np.tile(around, len(ups)), np.repeat(ups, len(around))], 1)
    points, way = last.on(place, -.0022)
    leg = BVHTree.FromPolygons((skin[0] - [AXIS, 0, 0]).tolist(), skin[1].tolist())
    # Au-dessus du bord de la forme, le pied monte tout droit le long de la jambe.
    climb = np.maximum(place[:, 1] - last.up[-1], 0)[:, None]
    points = points + climb * [0, .11, 0]
    fade = np.clip((points[:, 1] - .072) / (ANKLE_TOP - .072), 0, 1)
    fade = fade * fade * (3 - 2 * fade)
    # Écart à la jambe, mesuré depuis son axe à la même hauteur : négatif dedans.
    core = np.stack([0 * climb[:, 0], points[:, 1], np.full(len(points), -.017)], 1)
    ray = points - core
    far = np.linalg.norm(ray, axis=1)
    ray /= far[:, None]
    def reach(c, r):
        # Sous le bas de la jambe, on suit son bord en s'en éloignant peu à peu : le raccord reste doux.
        for down in np.arange(0, .026, .002):
            hit = leg.ray_cast([c[0], c[1] + down, c[2]], r.tolist())[3]
            if hit is not None:
                return hit - down * .25 - max(down - .012, 0)
        return 0
    off = far - np.array([reach(c, r) for c, r in zip(core, ray)])
    over = LIFT + .0014 * (1 - fade)  # un peu plus d'épaisseur autour du bas de la jambe, qui dépasserait sinon
    soft = .5 * (off + over + np.sqrt((off - over) ** 2 + .003 ** 2))  # jamais sous la peau, sans arête
    push = ((soft - off) * (1 - fade) + (LIFT - off) * fade) * np.clip((points[:, 1] - .040) / .012, 0, 1)
    push = push.reshape(len(ups), len(around))
    low = np.clip((.085 - points[:, 1].reshape(push.shape)) / .015, 0, 1)
    push = blurred(blurred(push)) * low + push * (1 - low)
    out = points + ray * push.reshape(-1, 1)
    points, tris = lofted(out.reshape(len(ups), len(around), 3))
    return facing((points, tris), way)


def court(skin):
    """Un escarpin gauche en trois volumes, rangés comme ceux de `souliers.shoe`, et le pied qu'il laisse voir. `skin` : points et triangles du corps."""
    last = Last(SEAT, TOE, MOUTH)
    around = np.linspace(-1, 1, AROUND + 1)[:-1]
    top = neckline(last, around)
    leather, low = upper(last, around, top)
    sole, out = soled(low)
    edge, n = last.on(np.stack([around, top + .002], 1), .0006)
    trim = joined(tube(edge, .0010, None, 8, n, True), bow(last, top[AROUND // 2] - .075))
    return {name: (points + [AXIS, 0, 0], tris) for name, (points, tris) in dict(dessus=leather, garniture=trim, semelle=joined(sole, heeled(low, out)), pied=foot(last, around, skin)).items()}
