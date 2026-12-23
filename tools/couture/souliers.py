# Les chaussures : empiècements de cuir découpés à plat et posés sur la forme, trépointe, semelle, lacets et piqûres.
import numpy as np

from couture import counted, meshed
from forme import AXIS, Last
from objets import capped, joined, lofted, stitches, tube

WIDE, TALL = .22, .11  # un tour et une montée de la surface dépliée, en mètres : seulement pour des mailles régulières
STEP = .0065
MIDDLE = np.array([AXIS, .06, .045])  # milieu de la chaussure : ses places y sont mesurées

# `seat` : hauteur du dessous du pied ; `topline` : bord de la chaussure, de l'avant à l'arrière.
SOULIERS = {
    'derby': dict(
        seat=((-.09, .0295), (-.03, .0285), (.02, .0185), (.07, .0095), (.12, .0095), (.186, .0165)), toe=.186,
        topline=((0, .1105), (.25, .0985), (.5, .0895), (.75, .0925), (1, .1005)),
        facing=((.095, 1), (.082, .86), (.066, .70)), front=((.072, .635), (.11, .585), (.17, .50), (.24, .34), (.29, .17), (.315, 0)),
        cap=((.235, 0), (.17, .125), (.09, .213), (0, .236)), eyelets=(.735, .79, .845, .90, .955), lace=(.00115, .00115), bow=.030),
    'tennis': dict(
        seat=((-.09, .0235), (-.03, .0225), (.03, .0195), (.08, .0165), (.12, .017), (.183, .0225)), toe=.183,
        topline=((0, .1115), (.25, .0975), (.5, .0865), (.75, .0915), (1, .1035)),
        facing=((.115, 1), (.098, .84), (.080, .62)), front=((.090, .54), (.13, .48), (.19, .40), (.26, .27), (.31, .13), (.335, 0)),
        cap=((.27, 0), (.20, .12), (.10, .20), (0, .225)), eyelets=(.655, .72, .785, .85, .915, .965), lace=(.0030, .00075), bow=.034),
}


def flat(points):
    return np.asarray(points, float) * [WIDE, TALL]


def rounded(path, rounds=3):
    """Adoucit une ligne brisée en gardant ses deux bouts (coupe des coins)."""
    p = np.asarray(path, float)
    for _ in range(rounds):
        cut = np.stack([p[:-1] * .75 + p[1:] * .25, p[:-1] * .25 + p[1:] * .75], 1).reshape(-1, 2)
        p = np.concatenate([p[:1], cut, p[-1:]])
    return p


def patch(last, edges, height, thick=.0011, puff=None, step=STEP):
    """
    Empiècement : `edges` = contour [(nom, chemin)] dans le sens direct. Le bord est arrondi et redescend sur le cuir du dessous.
    `puff` : épaisseur en plus selon la place (bourrelet du col).
    """
    edges = [(name, flat(path)) for name, path in edges]
    v, f, _, _ = meshed(edges, counted(edges, {}, '', step), step=step)
    place = v / [WIDE, TALL]
    n_edge = sum(count - 1 for count in counted(edges, {}, '', step).values())
    more = puff(place) if puff else 0
    face, n = last.on(place, height + thick + more)
    # Bord : deux rangs de plus, un peu dehors puis au ras du cuir.
    rim = np.arange(n_edge)
    d = np.roll(face[rim], -1, 0) - np.roll(face[rim], 1, 0)
    out = np.cross(d, n[rim])
    out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9)
    base = face[rim] - n[rim] * (thick + np.reshape(np.broadcast_to(more, len(v)), (-1, 1))[rim] + .0004)
    # Le contour tourne-t-il dans le sens de la surface ? Sinon la face regarde vers l'intérieur.
    a, b, c = (face[f[:, k]] for k in range(3))
    if (np.cross(b - a, c - a) * n[f[:, 0]]).sum() < 0:
        f, out = f[:, ::-1], -out
    rows = np.stack([face[rim] - n[rim] * thick * .12, face[rim] - n[rim] * thick * .45 + out * thick * .38, base + out * thick * .42])
    skirt, t = lofted(rows)
    a, b, c = (skirt[t[:, k]] for k in range(3))
    if (np.cross(b - a, c - a) * np.tile(out, (3, 1))[t[:, 0]]).sum() < 0:
        t = t[:, ::-1]
    # Le premier rang de la jupe se confond avec le bord de la face.
    face[rim] = rows[0]
    m = len(face)
    t = np.where(t < n_edge, t, t - n_edge + m)
    return np.concatenate([face, skirt[n_edge:]]), np.concatenate([f, t])


def seam(last, path, height, inset=0):
    """Piqûre le long d'une ligne de la surface dépliée."""
    path = np.asarray(path, float)
    at = np.linspace(0, len(path) - 1, max(2, len(path) * 12))
    line = np.stack([np.interp(at, np.arange(len(path)), path[:, k]) for k in range(2)], 1)
    if inset:
        d = np.gradient(line * [WIDE, TALL], axis=0)
        side = np.stack([-d[:, 1], d[:, 0]], 1) / np.linalg.norm(d, axis=1, keepdims=True)
        line = line + side * inset / [WIDE, TALL]
    p, n = last.on(line, height)
    return stitches(p, n)


def shell(last, puff):
    """Le dessous et la languette : toute la forme, puis le bord retourné vers l'intérieur."""
    around, up = np.linspace(-1, 1, 105)[:-1], np.linspace(0, 1, 27)
    u, v = np.meshgrid(around, up)
    tongue = np.exp(-(u / .085) ** 4) * .10
    v = v * (1 + tongue)
    place = np.stack([u.ravel(), v.ravel()], 1)
    p, _ = last.on(place, puff(place))
    rows = p.reshape(u.shape + (3,))
    lip = np.stack([around, up[-1] + tongue[-1]], 1)
    inside = [last.on(np.stack([lip[:, 0], lip[:, 1] - down], 1), h)[0] for down, h in ((-.006, .0006), (-.004, -.0012), (.02, -.0024), (.16, -.0034), (.30, -.004))]
    points, tris = lofted(np.concatenate([rows, inside]))
    a, b, c = (points[tris[:, k]] for k in range(3))
    away = np.cross(b - a, c - a)[:len(around) * 20] * (a - [0, .05, .03])[:len(around) * 20]
    return points, tris if away.sum() > 0 else tris[:, ::-1]


def welted(last):
    """Derby : trépointe piquée, semelle de cuir et talon empilé."""
    ring, out = last.outline(150)
    ahead = np.clip((ring[:, 2] + .045) / .05, 0, 1)
    wide = (.0022 + .0036 * ahead * ahead * (3 - 2 * ahead))[:, None]
    level = lambda g, dy: np.concatenate([(ring + out * (wide * g))[:, :1], (ring[:, 1] + dy)[:, None], (ring + out * (wide * g))[:, 2:]], 1)
    rows = [level(-.6, .0002), level(.90, .0002), level(1.0, -.0006), level(1.0, -.0030), level(.93, -.0036), level(.93, -.0042), level(1.0, -.0048), level(.99, -.0080), level(.88, -.0092)]
    rows[-1][:, 1] = np.maximum(rows[-1][:, 1], 0)
    side, t = lofted(rows)
    a, b, c = (side[t[:, k]] for k in range(3))
    if (np.cross(b - a, c - a) * np.tile(out, (len(rows), 1))[t[:, 0]]).sum() < 0:
        t = t[:, ::-1]
    body = joined((side, t), capped(rows[-1], np.array([0, -1., 0])))
    line = np.concatenate([level(.52, .0004), level(.52, .0004)[:1]])
    thread = stitches(line, np.tile([0, 1., 0], (len(line), 1)), .0040, .0028, .0005)
    return body, heel(ring, out, wide), thread


def heel(ring, out, wide, breast=-.026):
    """Bloc talon : le contour arrière, fermé par une face droite un peu creusée, en couches de cuir."""
    back = ring[:, 2] < breast
    start = np.where(back & ~np.roll(back, 1))[0][0]
    keep = np.roll(np.arange(len(ring)), -start)[:back.sum()]
    p, o, w = ring[keep], out[keep], wide[keep]
    t = np.linspace(0, 1, 14)[1:-1]
    face = p[-1] + (p[0] - p[-1]) * t[:, None]
    face[:, 2] -= .003 * np.sin(np.pi * t)
    edge, way = np.concatenate([p, face]), np.concatenate([o, np.tile([0, 0, 1.], (len(face), 1))])
    grow = np.concatenate([w[:, 0], np.zeros(len(face))])
    top = np.interp(edge[:, 2], [-.1, breast], [ring[:, 1][back].max() - .0085, ring[:, 1][back].min() - .0085])
    rows = []
    for k, (share, inset) in enumerate(((1, 0), (.78, .0002), (.765, .0007), (.75, .0003), (.53, .0005), (.515, .0010), (.50, .0006), (.29, .0008), (.275, .0014), (.26, .0009), (.02, .0011), (0, .0018))):
        q = edge + way * (grow * .99 - inset)[:, None]
        q[:, 1] = top * share
        rows.append(q)
    side, f = lofted(rows)
    a, b, c = (side[f[:, k]] for k in range(3))
    if (np.cross(b - a, c - a) * np.tile(way, (len(rows), 1))[f[:, 0]]).sum() < 0:
        f = f[:, ::-1]
    return joined((side, f), capped(rows[-1], np.array([0, -1., 0])))


def cupped(last):
    """Tennis : semelle coque en caoutchouc, qui remonte autour du pied, avec son filet et sa piqûre."""
    ring, out = last.outline(150)
    rise = np.maximum(ring[:, 2] - .125, 0) ** 2 * 2.2  # la pointe se relève à peine
    foot, top = rise, ring[:, 1] + .0055 + .0015 * np.clip((ring[:, 2] - .12) / .05, 0, 1)
    round_heel = .0032 * np.clip((-.025 - ring[:, 2]) / .04, 0, 1)[:, None]  # le talon du cuir est plus bombé que son contour
    at = lambda grow: ring + out * (grow + round_heel)
    level = lambda grow, share: np.stack([at(grow)[:, 0], foot + (top - foot) * share, at(grow)[:, 2]], 1)
    rows = [level(-.0060, .86), level(-.0004, .985), level(.0006, 1), level(.0014, .985), level(.0020, .92), level(.0023, .66), level(.0017, .64), level(.0017, .61), level(.0025, .59), level(.0027, .13), level(.0020, .03), level(.0004, 0)]
    side, t = lofted(rows)
    a, b, c = (side[t[:, k]] for k in range(3))
    if (np.cross(b - a, c - a) * np.tile(out, (len(rows), 1))[t[:, 0]]).sum() < 0:
        t = t[:, ::-1]
    line = level(.0022, .79)
    line = np.concatenate([line, line[:1]])
    return joined((side, t), capped(rows[-1], np.array([0, -1., 0]))), stitches(line, np.concatenate([out, out[:1]]), .0062, .0044, .0006)


def laced(last, sheet, height):
    """Lacets droits d'un œillet à l'autre, œillets, nœud et boucles qui retombent de chaque côté."""
    wide, thick = sheet['lace']
    facing = rounded(sheet['facing'])
    edge = lambda v: np.interp(v, facing[::-1, 1], facing[::-1, 0]) + .032
    parts, eyes = [], []
    for v in sheet['eyelets']:
        u = np.linspace(-edge(v), edge(v), 21)
        line, n = last.on(np.stack([u, np.full_like(u, v)], 1), height + thick + .0004 + .0012 * np.cos(u / edge(v) * np.pi / 2) ** .5)
        # Tendu : le fil passe droit au-dessus de la languette au lieu de la suivre.
        t = np.linspace(0, 1, 21)[:, None]
        chord = line[0] * (1 - t) + line[-1] * t
        line = np.where((line - chord) @ n[10] > 0, 1, 0)[:, None] * line + np.where((line - chord) @ n[10] > 0, 0, 1)[:, None] * chord
        parts.append(tube(line, wide, thick, 8, n))
        for s in (0, -1):
            a = np.linspace(0, 2 * np.pi, 12, endpoint=False)
            x = np.cross(n[s], [0, 1., 0])
            x /= np.linalg.norm(x)
            y = np.cross(n[s], x)
            centre = line[s] - n[s] * (thick + .0002)
            eyes.append(tube(centre + x * np.cos(a)[:, None] * .0024 + y * np.sin(a)[:, None] * .0024, .0006, None, 6, np.tile(n[s], (12, 1)), True))
    v = sheet['eyelets'][-1] + .012
    knot, n = last.on(np.array([[-.012, v], [0, v + .012], [.012, v]]), height + .0036)
    parts.append(tube(knot, max(wide, .0022), .0022, 10, n))
    size = sheet['bow'] / .11
    for side in (-1, 1):
        loop = np.array([(0, .004), (.10, .055), (.23, .02), (.30, -.10), (.26, -.21), (.17, -.17), (.08, -.05), (0, 0)]) * [side, 1] * size * 1.9 + [0, v]
        tail = np.array([(0, 0), (.10, -.10), (.17, -.26), (.19, -.42)]) * [side * .86, 1] * size * 1.7 + [0, v]
        for path, lift in ((loop, .0042), (tail, .0030)):
            line = rounded(path, 3)
            t = np.linspace(0, 1, len(line))
            p, n = last.on(line, height + lift + .0030 * np.sin(np.pi * t))
            parts.append(tube(p, wide, thick, 8, n))
    return joined(*parts), joined(*eyes)


def shoe(kind):
    """
    Une chaussure gauche en trois volumes : dessus (cuir), garniture (lacets, œillets, piqûres), semelle.
    Rend aussi, pour chaque point du dessus, sa place dépliée en mètres : le grain du cuir s'y pose.
    """
    sheet = SOULIERS[kind]
    last = Last(sheet['seat'], sheet['toe'], sheet['topline'])
    side = lambda p: np.clip((abs(np.mod(p[:, 0] + 1, 2) - 1) - .16) / .2, 0, 1)
    soft = {'derby': .0006, 'tennis': .0030}[kind]
    puff = lambda p: soft * side(p) * np.exp(-((p[:, 1] - .90) / .085) ** 2)
    facing, front = rounded(sheet['facing']), rounded(sheet['front'], 2)
    half = np.concatenate([facing, front])
    away = half * [-1, 1] + [2, 0]
    low, back = np.array([[front[-1, 0], 0], [2 - front[-1, 0], 0]]), np.array([[2 - facing[0, 0], 1], [facing[0, 0], 1]])
    quarter = [('bas', low), ('gauche', away[::-1]), ('bord', back), ('droite', half)]
    cap = rounded(sheet['cap'], 2)
    toe = np.concatenate([cap, cap[::-1][1:] * [-1, 1]])
    patches = [patch(last, quarter, .0002, .0014, puff), patch(last, [('bout', toe), ('bas', np.array([toe[-1], toe[0]]))], .0001, .0011)]
    strip = {'derby': .035, 'tennis': .10}[kind]
    foot = {'derby': 0, 'tennis': .60}[kind]
    heel_tab = [('a', [[1 - strip, foot], [1 + strip, foot]]), ('b', [[1 + strip, foot], [1 + strip * .8, 1.0]]), ('c', [[1 + strip * .8, 1.0], [1 - strip * .8, 1.0]]), ('d', [[1 - strip * .8, 1.0], [1 - strip, foot]])]
    patches.append(patch(last, heel_tab, .0018, .0010, puff, .0042))
    upper = joined(shell(last, puff), *patches)
    line = np.concatenate([facing, front])
    threads = [seam(last, line * [s, 1], .0018, s * .0022) for s in (1, -1)] + [seam(last, line * [s, 1], .0018, s * .0040) for s in (1, -1)]
    threads += [seam(last, toe, .0014, .0020), seam(last, toe, .0014, .0036)]
    laces, eyes = laced(last, sheet, .0016)
    if kind == 'derby':
        body, block, thread = welted(last)
        base = joined(body, block)
    else:
        base, thread = cupped(last)
    trim = joined(laces, eyes, thread, *threads)
    return {name: (points + [AXIS, 0, 0], tris) for name, (points, tris) in dict(dessus=upper, garniture=trim, semelle=base).items()}
