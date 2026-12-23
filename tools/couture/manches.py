# Manches travaillées : poignet rapporté où l'ampleur se fronce, et manche raglan taillée jusqu'à l'encolure.
import numpy as np

from corps import along, around, smooth
from patron import bezier, flipped, length, line, sleeve, torso

GATHERS = 7  # fronces d'une manche ballon, autour du poignet
YOKE, RIDGE = .125, -.022  # hauteur sur laquelle une épaule raglan se referme, et profondeur de sa couture sur le corps
APEX = .016  # la pince d'épaule d'une manche raglan descend un peu sur le bras
CUFF_SPOT = (-.245, -.036)  # place du poignet sur la feuille de patron : dans l'angle libre, à côté de la tête de manche


def cuff(half, start, end):
    """Poignet à plat : une bande fermée par une couture, du haut (`start`) au bas (`end`)."""
    return [('haut', line((-half, start), (half, start))), ('finDos', line((half, start), (half, end))),
            ('bas', line((half, end), (-half, end))), ('finDevant', line((-half, end), (-half, start)))]


def gathered(pose, m, end):
    """Manche dont le bas ondule déjà : les fronces naissent régulières au lieu de se bousculer sur une maille."""
    def placed(p):
        u, t = p.T
        deep = .011 * smooth(end - .13, end - .01, t)
        # Le tissu en trop est remonté au-dessus du poignet : il blousera une fois lâché.
        lifted = np.stack([u, t - (end - m['poignetHaut'] + .004) * smooth(end - .30, end, t)], 1)
        out, inner = pose(lifted), pose(np.stack([u * 0 + 1e-6, lifted[:, 1]], 1))
        axis = (inner + pose(np.stack([u * 0 + np.interp(t, *np.array(m['largeurs']).T), lifted[:, 1]], 1))) / 2
        way = out - axis
        far = np.linalg.norm(way, axis=1)[:, None]
        return out + way / np.maximum(far, 1e-6) * (deep * np.cos(u / np.interp(t, *np.array(m['largeurs']).T) * np.pi * GATHERS))[:, None]
    return placed


def cut_cuffs(m, joints):
    """Les deux poignets, posés autour des poignets du mannequin."""
    half, start, end = m['tourPoignet'], m['poignetHaut'], m['poignetBas']
    flat = cuff(half, start, end)
    return {f'poignet{side}': (flat, along(way, joints, half, [(start - .01, half), (end, half)]), side == 'G') for side, way in (('G', 1), ('D', -1))}


def stuffing(m, joints):
    """Papier de soie glissé dans une manche ballon, comme en vitrine : il la tient gonflée pendant qu'elle tombe. Rend points et triangles."""
    table, turn, rows = np.array(m['bourre']), 28, 24
    t = np.repeat(np.linspace(table[0, 0], table[-1, 0], rows), turn)
    u = np.tile(np.arange(turn) / turn * 2 - 1, rows) * np.interp(t, *table.T)
    ring = lambda r, k: r * turn + k % turn
    tris = np.array([tri for r in range(rows - 1) for k in range(turn) for tri in ((ring(r, k), ring(r, k + 1), ring(r + 1, k)), (ring(r, k + 1), ring(r + 1, k + 1), ring(r + 1, k)))])
    points, faces = [], []
    for way in (1, -1):
        p = along(way, joints, table[0, 1], table)(np.stack([u, t], 1))
        middle = p.reshape(rows, turn, 3).mean(1)[tris[:, 0] // turn]
        out = np.einsum('ij,ij->i', np.cross(p[tris[:, 1]] - p[tris[:, 0]], p[tris[:, 2]] - p[tris[:, 0]]), p[tris[:, 0]] - middle)
        faces.append((tris if out.mean() > 0 else tris[:, ::-1]) + len(p) * len(points))
        points.append(p)
    return np.concatenate(points), np.concatenate(faces)


def cuff_seams():
    return [seam for side in 'GD' for seam in (((f'manche{side}', 'bas'), (f'poignet{side}', 'haut'), False), ((f'poignet{side}', 'finDos'), (f'poignet{side}', 'finDevant'), False))]


def at_length(path, far):
    """Coupe un tracé à la distance `far` de son début : rend les deux morceaux."""
    run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
    spot = np.array([np.interp(far, run, path[:, k]) for k in range(2)])
    return np.concatenate([path[run < far - 1e-9], [spot]]), np.concatenate([[spot], path[run > far + 1e-9]])


class Yoke:
    """La part du devant ou du dos qui passe à la manche raglan : de l'encolure à l'épaule et à l'emmanchure."""

    def __init__(self, m, face, cap, neck, notch):
        """`cap` : tête de la manche montée, du haut de l'épaule à l'aisselle ; `neck` : largeur d'encolure prise à la pièce ; `notch` : part de l'emmanchure où la couture la rejoint."""
        self.edges, self.sign = torso(m, face), 1 if face == 'devant' else -1
        sides = dict(self.edges)
        hollow, hole = sides['encolureG'], sides['emmanchureG']
        self.low, self.high = at_length(hollow, length(hollow) - neck)
        upper, self.under = at_length(hole, length(hole) * notch)
        turn = self.under[1] - self.under[0]
        turn = turn / np.linalg.norm(turn)
        start, end = self.high[0], self.under[0]
        # La couture part de l'encolure et finit dans le prolongement de l'emmanchure, sans angle.
        self.seam = bezier(start, start + (end - start) * .38 + [-.004, -.006], end - turn * .045, end, 40)
        top, spot = cap[0], at_length(cap, length(hole) * notch)[0][-1]
        self.tip, self.top = hole[0], top
        a, b = end - self.tip, spot - top
        self.a, self.b = a / np.linalg.norm(a), b / np.linalg.norm(b)
        self.slip = spot - self.placed(end[None])[0]
        self.cap = at_length(cap, length(hole) * notch)[1]

    def placed(self, p):
        """Du corps à la manche gauche. Le devant se retourne en passant sur la manche, le dos est déjà dessiné à l'envers."""
        d, a, b = p - self.tip, self.a, self.b
        along_, across = d @ a, d @ np.array([-a[1], a[0]])
        return self.top + np.outer(along_, b) - self.sign * np.outer(across, [-b[1], b[0]])

    def returned(self, q):
        """De la manche gauche au corps."""
        d, a, b = q - self.top, self.a, self.b
        return self.tip + np.outer(d @ b, a) - self.sign * np.outer(d @ np.array([-b[1], b[0]]), [-a[1], a[0]])

    def body(self):
        """La pièce de corps, sans son épaule."""
        left = np.concatenate([self.seam, self.under[1:]])
        out = []
        for name, path in self.edges:
            if name in ('epauleG', 'epauleD'):
                continue
            new = {'encolureG': self.low, 'encolureD': flipped(self.low), 'emmanchureG': left, 'emmanchureD': flipped(left)}.get(name, path)
            out.append((name, new))
        return out

    def sleeve(self):
        """Bords de la manche de ce côté, de l'aisselle à la pointe de la pince : couture raglan, encolure, épaule."""
        seam = self.placed(self.seam)
        fade = np.linspace(0, 1, len(seam))[:, None]
        seam = seam + self.slip * fade
        neck = self.placed(self.high)
        shoulder = np.concatenate([bezier(neck[-1], neck[-1] + (self.top - neck[-1]) * .4, self.top + (neck[-1] - self.top) * .15, self.top + [0, APEX], 20)])
        return np.concatenate([self.cap[::-1], seam[::-1][1:]]), neck, shoulder


def raglan(sheet, joints):
    """Les quatre pièces d'un haut raglan, et pour la manche ce qui revient au corps. Même ordre que pour une manche montée."""
    m, s = sheet['buste'], sheet['manche']
    faces = [torso(m, face) for face in ('devant', 'dos')]
    flat = dict(sleeve(s, [length(dict(face)['emmanchureG']) for face in faces]))
    front = Yoke(m, 'devant', flat['teteDevant'][::-1], s['encolureDevant'], s['cran'])
    back = Yoke(m, 'dos', flat['teteDos'], s['encolureDos'], s['cran'])
    (fa, fn, fs), (ba, bn, bs) = front.sleeve(), back.sleeve()
    arm = [('teteDevant', fa), ('encolureDevant', fn), ('pinceDevant', fs), ('pinceDos', bs[::-1]), ('encolureDos', bn[::-1]), ('teteDos', ba[::-1]),
           ('dessousDos', flat['dessousDos']), ('bas', flat['bas']), ('dessousDevant', flat['dessousDevant'])]
    cap = np.concatenate([flat['teteDevant'], flat['teteDos'][1:]])
    half, widths = m['aisselle'][0], [(t, u) for u, t in s.get('coude', [])] + [(s['manche'], s['poignet'])]

    def shoulder(p):
        """Points de la manche qui se trouvent sur l'épaule, au-dessus de la tête d'une manche montée."""
        return p[:, 1] < np.interp(p[:, 0], cap[:, 0], cap[:, 1]) - 1e-6

    def rested(q, pose, side):
        """L'épaule est posée déjà refermée : devant et dos se rejoignent sur elle. Ouverte, la couture la rabattrait d'un coup et y laisserait un pli."""
        out = pose(q * [side, 1])
        near = 1 - smooth(0, YOKE, np.interp(q[:, 0], [m['encolure'], m['epaule'][0]], [m['haut'], m['epaule'][1]]) - q[:, 1])
        return out + near[:, None] * (np.stack([q[:, 0] * side, out[:, 1], np.full(len(q), RIDGE)], 1) - out)

    def posed(side):
        arm_pose = along(side, joints, s['bras'], widths)

        def pose(p):
            out, high = arm_pose(p), shoulder(p)
            for yoke, part in ((front, p[:, 0] < 0), (back, p[:, 0] >= 0)):
                on = high & part
                if on.any():
                    out[on] = rested(yoke.returned(p[on]), around(yoke.sign, half), side)
            return out
        return pose
    pieces = {'devant': (front.body(), around(1, half), False), 'dos': (back.body(), around(-1, half), True),
              'mancheG': (arm, posed(1), True), 'mancheD': (arm, posed(-1), False)}
    return pieces, shoulder


def raglan_seams():
    body = [(('devant', edge), ('dos', edge), True) for edge in ('coteG', 'coteD')]
    return body + [seam for c in 'GD' for seam in (
        ((f'manche{c}', 'teteDevant'), ('devant', f'emmanchure{c}'), c == 'D'), ((f'manche{c}', 'teteDos'), ('dos', f'emmanchure{c}'), c == 'G'),
        ((f'manche{c}', 'pinceDevant'), (f'manche{c}', 'pinceDos'), False), ((f'manche{c}', 'dessousDos'), (f'manche{c}', 'dessousDevant'), False))]
