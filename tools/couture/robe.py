# La robe bustier : un corsage moulé sur le mannequin, à coutures princesse, et une jupe taillée en arc de cercle.
# Le corsage est relevé sur le corps lui-même, comme un moulage de haute couture : sa forme portée est aussi sa forme au repos.
import numpy as np

from corps import Pelvis
from patron import SEAM, length

PANELS = ('devantD', 'devant', 'devantG', 'coteG', 'dosG', 'dosD', 'coteD')  # tour du corsage ; vient ensuite la jupe
WAIST = PANELS[5:] + PANELS[:5]  # les mêmes, en partant du milieu du dos
SIDE, TORSO = .25, .176  # part du tour où passe la couture de côté ; au-delà de cette largeur, un point du corps est un bras


def arc(radius, start, end, n=80):
    a = np.linspace(start, end, n)
    return np.stack([radius * np.sin(a), -radius * np.cos(a)], 1)


class Dress:
    """Mesures prises sur le corps et tracé de la fiche. Hauteurs réelles ; parts du tour : 0 devant, .25 à gauche, .5 au dos."""

    def __init__(self, sheet, body):
        self.sheet, self.waist = sheet, sheet['taille']
        self.form = Pelvis(body[abs(body[:, 0]) < TORSO], self.waist - .01, sheet['haut'][:, 1].max() + .02)
        self.tour = self.form.rings[1].tour(sheet['aisance'])

    def share(self, x, y, back=False):
        """Part du tour où le corps est large de `x`, devant ou derrière."""
        s = np.linspace(0, SIDE, 80)
        wide = self.form.wrap(.5 - s if back else s, np.full(80, y), self.sheet['aisance'])[:, 0]
        found = np.interp(x, wide, s)
        return .5 - found if back else found

    def seams(self, y):
        """Parts du tour des coutures du corsage à une hauteur, du côté droit au côté droit."""
        front, back = (self.share(np.interp(y, *np.array(self.sheet[k]).T[::-1]), y, k == 'princesseDos') for k in ('princesse', 'princesseDos'))
        return np.array([-SIDE, -front, front, SIDE, back, .5, 1 - back, 1 - SIDE])

    def bodice(self):
        """Panneaux du corsage : points sur le corps, points à plat et quadrillage de chacun."""
        rows, top = round((self.sheet['haut'][:, 1].mean() - self.waist) / SEAM), self.sheet['haut']
        low, out = self.seams(self.waist), {}
        for k, name in enumerate(PANELS):
            cols = max(2, round((low[k + 1] - low[k]) * self.tour / SEAM))
            line = lambda y: np.linspace(*self.seams(y)[[k, k + 1]], cols + 1)
            edge = np.interp(abs((line(top[:, 1].mean()) + .5) % 1 - .5), *top.T)
            grid = []
            for t in np.linspace(0, 1, rows + 1):
                y = self.waist + (edge - self.waist) * t
                grid.append(self.form.wrap(line(y.mean()), y, self.sheet['aisance']))
            grid = np.array(grid)
            run = np.concatenate([np.zeros((rows + 1, 1)), np.cumsum(np.linalg.norm(np.diff(grid, axis=1), axis=2), axis=1)], 1)
            rise = np.concatenate([np.zeros((1, cols + 1)), np.cumsum(np.linalg.norm(np.diff(grid, axis=0), axis=2), axis=0)])
            out[name] = (grid, np.stack([run - run[:, -1:] / 2, rise], 2))
        return out

    def radius(self, turn):
        """Rayon de la taille d'une jupe dont le patron ouvre `turn` radians en tout."""
        return self.tour / turn

    def skirt(self):
        """Contour de la jupe à plat, d'un seul tenant : la pointe du cercle à l'origine, le droit-fil au milieu du devant, une couture au dos."""
        turn = self.sheet['jupe']['droite']
        half, near, far = turn / 2, self.radius(turn), self.radius(turn) + self.sheet['longueur']
        return [('taille', arc(near, -half, half, 200)), ('dosG', np.array([arc(near, half, half, 1)[0], arc(far, half, half, 1)[0]])),
                ('bas', arc(far, half, -half, 200)), ('dosD', np.array([arc(far, -half, -half, 1)[0], arc(near, -half, -half, 1)[0]]))]

    def rolled(self, flat, turn):
        """
        Longueurs de la même jupe, son patron ouvert à `turn` radians : la taille garde son tour, l'ourlet s'élargit.
        Le patron est roulé en cône, ce qui ne change aucune longueur et réunit les deux bords de la couture du dos.
        """
        base = self.sheet['jupe']['droite']
        way, far = np.arctan2(flat[:, 0], -flat[:, 1]) * 2 * np.pi / base, np.linalg.norm(flat, axis=1) - self.radius(base) + self.radius(turn)
        lean = turn / (2 * np.pi)
        return np.stack([far * lean * np.sin(way), -far * np.sqrt(1 - lean * lean), far * lean * np.cos(way)], 1)

    def hung(self, flat, turn):
        """Jupe posée en cône autour de la taille, sans étirer le tissu."""
        base, lean = self.sheet['jupe']['droite'], min(.95, turn / (2 * np.pi))
        share, down = np.arctan2(flat[:, 0], -flat[:, 1]) / base, np.linalg.norm(flat, axis=1) - self.radius(base)
        x, z = np.array([self.form.rings[1].point([s], self.sheet['aisance'] + d * lean)[0] for s, d in zip(share, down)]).T
        return np.stack([x, self.waist - down * np.sqrt(1 - lean * lean), z], 1)


def assembled(dress, meshed):
    """
    Réunit corsage et jupe en un seul maillage, au format de `couture.assembled` ; `rest` : forme au repos, `sheet` : place sur la feuille,
    `same` : pour chaque point, celui dont il partage la place au dos de la jupe, fermé avant de coudre.
    `meshed` : mailleur de couture.py.
    """
    flat, hung, rest, sheet, tris, faces, spans, rims, start = [], [], [], [], [], [], {}, {}, 0
    place = dress.sheet['feuille']

    def added(name, points, worn, still, spot, triangles, quads):
        nonlocal start
        flat.append(points); hung.append(worn); rest.append(still); sheet.append(points + spot)
        tris.append(triangles + start)
        faces.extend((quads + start).tolist())
        faces.extend((triangles[2 * len(quads):] + start).tolist())
        spans[name] = (start, start + len(points))
        start += len(points)

    panels = dress.bodice()
    for name in PANELS:
        grid, plan = panels[name]
        n, m = grid.shape[:2]
        i, j = (k.ravel() for k in np.meshgrid(np.arange(n - 1), np.arange(m - 1), indexing='ij'))
        at = lambda a, b: a * m + b
        quads = np.stack([at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)], 1)
        halves = np.stack([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]], 1).reshape(-1, 3)
        ids = np.arange(n * m).reshape(n, m) + start
        rims[name] = dict(bas=ids[0], haut=ids[-1], debut=ids[:, 0], fin=ids[:, -1])
        added(name, plan.reshape(-1, 2), grid.reshape(-1, 3), grid.reshape(-1, 3), place[name], halves, quads)
    pairs = [np.stack([rims[name]['fin'], rims[PANELS[(k + 1) % len(PANELS)]]['debut']], 1) for k, name in enumerate(PANELS)]
    ring, edges = np.concatenate([rims[p]['bas'][k > 0:] for k, p in enumerate(WAIST)]), dress.skirt()
    counts = {'taille': len(ring), **{e: round(length(path) / SEAM) + 1 for e, path in edges if e != 'taille'}}
    points, triangles, quads, marks = meshed(edges, counts)
    pairs.append(np.stack([ring, marks['taille'][0] + start], 1))
    closed = np.stack([marks['dosG'][0], marks['dosD'][0][::-1]], 1) + start
    added('jupe', points, dress.hung(points, dress.sheet['jupe']['droite']), np.c_[points, np.zeros(len(points))], place['jupe'], triangles, quads)
    same = np.arange(start)
    same[closed[:, 1]] = closed[:, 0]
    return dict(flat=np.concatenate(flat), hung=np.concatenate(hung), rest=np.concatenate(rest), sheet=np.concatenate(sheet), tris=np.concatenate(tris), faces=faces, pairs=np.concatenate(pairs), spans=spans, same=same)


def held(a):
    """Le corsage baleiné ne bouge pas : seule la jupe tombe."""
    return np.concatenate([np.full(end - start, float(name in PANELS)) for name, (start, end) in a['spans'].items()])


def reopened(dress, a, turn):
    """Départ et forme au repos de la même robe, avec une jupe plus ou moins ample."""
    start, rest, run = a['hung'].copy(), a['rest'].copy(), slice(*a['spans']['jupe'])
    start[run], rest[run] = dress.hung(a['flat'][run], turn), dress.rolled(a['flat'][run], turn)
    return start, rest


def closed(a):
    """Le maillage à simuler, où les deux bords du dos ne font qu'un : sur un fil de couture, le tissu perdrait sa raideur. Rend aussi le rang de chaque point."""
    kept, rank = np.unique(a['same'], return_inverse=True)
    return dict(tris=rank[a['tris']], faces=[[int(rank[i]) for i in face] for face in a['faces']], pairs=rank[a['pairs']]), kept, rank
