# Les jupes : des panneaux cousus autour du bassin et tenus par leur ceinture. Une jupe à volants est froncée d'étage en étage ;
# une jupe plissée garde les plis de son patron. Toutes s'arrêtent à la même taille que les pantalons : un haut s'y rentre pareil.
import numpy as np

from bas import EASE
from corps import BAND, Pelvis, Ring, TOP, WAIST
from couture import assembled
from patron import line

LOW = WAIST - BAND  # bas de la ceinture
FULL, THIGH = 1.00, .82  # hauteurs où la fesse est la plus forte, et sous laquelle plus rien ne dépasse d'elle
FLOOR = .010  # hauteur où une traîne part, couchée sur le sol
STEEP, WAVES = .80, 11  # pente du cône de départ d'une jupe très ample, en part d'un disque plat ; plis de départ de ce qu'il a en trop
LEDGE = .006  # le haut d'un volant avance un peu sur le précédent : on voit chaque étage
SPREAD = 1.16  # une traîne se pose tirée vers l'arrière, sinon la jupe se tasse au-dessus d'elle
STEP = .004  # pas des tables le long d'un panneau
FOLDED = .45  # part gardée de ce qu'un cône demande en plus d'une ligne droite : cousu, il se referme en plis et descend


def curve(points, y):
    """Interpolation douce (Hermite monotone) d'une table [(hauteur, valeur)] rangée de haut en bas."""
    x, v = np.array(points, float)[::-1].T
    slope = np.diff(v) / np.diff(x)
    inner = np.where(slope[1:] * slope[:-1] > 0, 2 * slope[1:] * slope[:-1] / np.where(slope[1:] + slope[:-1] == 0, 1, slope[1:] + slope[:-1]), 0)
    m = np.concatenate([slope[:1], inner, slope[-1:]])
    k = np.clip(np.searchsorted(x, y) - 1, 0, len(x) - 2)
    h = x[k + 1] - x[k]
    t = np.clip((y - x[k]) / h, 0, 1)
    return (2 * t ** 3 - 3 * t ** 2 + 1) * v[k] + (t ** 3 - 2 * t * t + t) * h * m[k] + (3 * t * t - 2 * t ** 3) * v[k + 1] + (t ** 3 - t * t) * h * m[k + 1]


class Hips(Pelvis):
    """Bassin vu par une jupe : sous la fesse, elle tombe droit de son point le plus fort au lieu de suivre la jambe."""

    def __init__(self, points):
        self.levels = np.arange(.10, TOP + .005, .01)
        hung = Ring(np.where([0, 1, 0], .90, points[(points[:, 1] > THIGH) & (points[:, 1] < FULL)]), .90)

        def ring(y):
            if y >= FULL:
                return Ring(points, y)
            low = points[(points[:, 1] > max(y, THIGH) - .006) & (points[:, 1] < FULL + .006)]
            return Ring(np.where([0, 1, 0], y, low), y)
        self.rings = [hung if y < THIGH else ring(y) for y in self.levels]


class Skirt:
    """Le bassin, le tour du patron le long d'un panneau, et la place de départ de chaque point autour du corps."""

    def __init__(self, sheet, body):
        self.sheet = sheet
        self.form = Hips(body)
        ring = lambda y: self.form.tour(y) + 2 * np.pi * EASE
        # Le haut du panneau suit le corps à la ceinture, puis le tour de la fiche.
        table = [(TOP, ring(TOP)), (WAIST, ring(WAIST)), *((y, ring(y) if c is None else c) for y, c in sheet['tour'])]
        self.table = table
        # `down` : distance le long du tissu ; `level` : hauteur atteinte. Une jupe qui s'ouvre descend moins vite que son tissu n'est long.
        down, level, tour = [0.], [TOP], [ring(TOP)]
        while down[-1] < 2:
            y, d = level[-1], down[-1] + STEP
            wide = float(curve(table, y - STEP))
            out = (wide - tour[-1]) / (2 * np.pi)
            down.append(d)
            tour.append(wide)
            level.append(y - np.sqrt(max(STEP ** 2 - min(out, STEEP * STEP) ** 2, (.2 * STEP) ** 2)))
        self.down, self.level, self.wide = map(np.array, (down, level, tour))
        # Un bord en biais est aussi long que le milieu du panneau : il finit donc plus haut, et l'ourlet se taille en arc.
        lean = np.gradient(self.wide, self.down) / sheet.get('panneaux', 1) / 2
        self.edge = np.r_[0, np.cumsum(np.sqrt(np.maximum(1 - lean ** 2, .25))[1:] * STEP)]

    def at(self, y):
        """Longueur de tissu entre le haut de la ceinture et la hauteur `y`, une fois la jupe tombée."""
        y = np.asarray(y, float)
        return FOLDED * np.interp(-y, -self.level, self.down) + (1 - FOLDED) * (TOP - y)

    def tour(self, d):
        return np.interp(d, self.down, self.wide)

    def flat(self, t, d):
        """Point à plat d'un panneau : `t` de -1 à 1 d'un bord à l'autre, `d` la longueur de tissu depuis la taille."""
        half = self.tour(d) / self.sheet['panneaux'] / 2
        return np.stack([t * half, -(d - t * t * (d - np.interp(d, self.down, self.edge)))], 1)

    def lifted(self, p):
        """L'inverse de `flat` : `t` et `d` d'un point du panneau."""
        d = -p[:, 1]
        for _ in range(12):
            t = np.clip(p[:, 0] / (self.tour(d) / self.sheet['panneaux'] / 2), -1.02, 1.02)
            d = -p[:, 1] + t * t * (d - np.interp(d, self.down, self.edge))
        return t, d

    def hem(self, share):
        """Longueur du panneau à la part `share` du tour."""
        low, trail = self.sheet['bas'], self.sheet.get('traine', 0)
        y = np.interp(np.mod(share, 1), *np.array(low).T) if isinstance(low, list) else np.full(np.shape(share), low, float)
        back = np.cos(np.clip(abs(np.mod(share, 1) - .5) / .30, 0, 1) * np.pi) * .5 + .5
        return self.at(y) + trail * back

    def rest(self, share, d):
        """Forme au repos : un cône posé sur le bassin, qui a exactement les longueurs du patron. Les panneaux s'y rejoignent bord à bord."""
        rise = np.gradient(self.wide, self.down) / (2 * np.pi)
        depth = np.r_[0, np.cumsum(np.sqrt(np.maximum(1 - rise ** 2, .0025))[1:] * STEP)]
        y = TOP - np.interp(d, self.down, depth)
        near = np.maximum(y, .105)
        offset = (self.tour(d) - np.interp(near, self.form.levels, [r.tour() for r in self.form.rings])) / (2 * np.pi)
        p = self.form.wrap(np.mod(share, 1), near, 0)
        # Au large, on suit la normale au tour du corps : sa longueur grandit alors juste de ce qu'on veut.
        k = np.clip((near - self.form.levels[0]) / .01, 0, len(self.form.levels) - 1.001).round().astype(int)
        way = np.array([self.form.rings[j].point([s], 1)[0] - self.form.rings[j].point([s], 0)[0] for j, s in zip(k, np.mod(share, 1))])
        way /= np.linalg.norm(way, axis=1)[:, None]
        return np.stack([p[:, 0] + way[:, 0] * offset, y, p[:, 2] + way[:, 1] * offset], 1)

    def worn(self, share, d):
        """Place de départ : enroulé autour du corps, au large de ce que le tour du patron demande."""
        y, wide = np.interp(d, self.down, self.level), self.tour(d)
        lie = np.maximum(FLOOR - y, 0)  # ce qui dépasse le sol se couche à plat
        reached = np.maximum(y, FLOOR)
        near = np.maximum(reached, .105)
        base = np.interp(near, self.form.levels, [r.tour() for r in self.form.rings])
        out = np.maximum((wide - base) / (2 * np.pi), EASE)
        lean = np.gradient(self.wide, self.down) / (2 * np.pi)
        extra = np.interp(d, self.down, np.maximum(lean - STEEP, 0))
        out = np.where(wide > base + .06, out * (1 + extra * np.cos(share * 2 * np.pi * WAVES)), out)
        p = self.form.wrap(np.mod(share, 1), near, 0)
        way = np.stack([np.sin(share * 2 * np.pi), np.cos(share * 2 * np.pi)], 1)
        # Au sol, le tissu part de l'écart qu'il avait en le touchant et s'étale en éventail, un peu tiré : la jupe se tend jusqu'à lui.
        landed = np.maximum((np.interp(FLOOR, self.level[::-1], self.wide[::-1]) - base) / (2 * np.pi), EASE)
        spread = np.where(lie > 0, landed + lie * SPREAD, out)
        p[:, 0] += way[:, 0] * spread
        p[:, 2] += way[:, 1] * spread
        p[:, 1] = reached
        return p


def gored(sheet, body):
    """Jupe à panneaux : `n` pièces droit-fil au milieu, cousues entre elles, la dernière couture au milieu du dos."""
    skirt, n = Skirt(sheet, body), sheet['panneaux']
    pieces, seams, still = {}, [], {}
    slit = skirt.at(sheet['fente']) if 'fente' in sheet else None
    for k in range(n):
        left, right = .5 + k / n, .5 + (k + 1) / n  # parts du tour des deux coutures, en tournant vers la droite du mannequin puis devant
        middle = (left + right) / 2
        ends = [float(skirt.hem(s)) for s in (left, right)]

        def side(d, sign):
            return skirt.flat(np.full(len(d), float(sign)), d)
        runs = [np.linspace(0, e, 160) for e in ends]
        share = np.linspace(right, left, 60)
        bottom = skirt.flat((share - middle) * 2 * n, skirt.hem(share))
        edges = [('taille', line((-skirt.tour(0) / n / 2, 0), (skirt.tour(0) / n / 2, 0)))]
        cut = lambda d, name: [(name, d)] if slit is None else [(name, np.r_[d[d < slit], slit]), (f'fente{name}', np.r_[slit, d[d > slit]])]
        opened = lambda d, name, here: cut(d, name) if here else [(name, d)]
        for name, d in opened(runs[1], 'fin', k == n - 1):
            edges.append((name, side(d, 1)))
        edges.append(('bas', bottom))
        for name, d in reversed(opened(runs[0], 'debut', k == 0)):
            edges.append((name, side(d, -1)[::-1]))
        # `middle` lié ici : la fonction sert après la fin de la boucle. `u` positif va vers la fin du panneau.
        def pose(p, middle=middle):
            t, d = skirt.lifted(p)
            return skirt.worn(middle + t / n / 2, d)

        def rest(p, middle=middle):
            t, d = skirt.lifted(p)
            return skirt.rest(middle + t / n / 2, d)
        pieces[f'panneau{k}'], still[f'panneau{k}'] = (edges, pose, False), rest
        seams.append(((f'panneau{k}', 'fin'), (f'panneau{(k + 1) % n}', 'debut'), False))
    a = assembled(pieces, seams, sheet['maille'])
    a['rest'] = np.concatenate([still[name](a['flat'][slice(*run)]) for name, run in a['spans'].items()])
    return a


def closed(a):
    """
    Les panneaux réunis avant de coudre : sur un fil de couture, le tissu n'a plus de raideur et se plie en lame.
    Rend le maillage à simuler, un point du patron pour chacun de ses points, et le rang de chaque point du patron.
    """
    root = np.arange(len(a['flat']))
    for i, j in a['pairs']:
        while root[i] != i: i = root[i]
        while root[j] != j: j = root[j]
        root[max(i, j)] = min(i, j)
    for i in range(len(root)):
        root[i] = root[root[i]]
    kept, rank = np.unique(root, return_inverse=True)
    faces = [face for face in ([*dict.fromkeys(int(rank[i]) for i in f)] for f in a['faces']) if len(face) > 2]
    return dict(tris=rank[a['tris']], faces=faces, pairs=np.zeros((0, 2), int)), kept, rank


class Wrap:
    """Enroule un tissu autour du bassin d'après le tour de sa silhouette, avec un relief : fronces ou plis."""

    def __init__(self, body):
        self.form = Hips(body)
        self.tours = [r.tour() for r in self.form.rings]

    def ring(self, y):
        return self.form.tour(y) + 2 * np.pi * EASE

    def __call__(self, share, y, tour, relief=0):
        near = np.maximum(y, .105)
        q = self.form.wrap(np.mod(share, 1), near, 0)
        out = np.maximum((tour - np.interp(near, self.form.levels, self.tours)) / (2 * np.pi), EASE) + relief
        return np.stack([q[:, 0] + np.sin(share * 2 * np.pi) * out, y, q[:, 2] + np.cos(share * 2 * np.pi) * out], 1)


def rippled(share, count, seed):
    """Fronces autour d'un étage : `count` plis, jamais tout à fait réguliers ni de même creux. De -1 à 1."""
    turn = 2 * np.pi * share
    drift = .9 * np.sin(turn * 3 + seed) + .7 * np.sin(turn * 7 + 2.3 * seed)
    return np.sin(turn * count + drift) * (.82 + .18 * np.sin(turn * 5 + 1.7 * seed))


def strip(long, high, low):
    """Bande droite, ou plus large en bas qu'en haut."""
    return [('haut', line((-high / 2, 0), (high / 2, 0))), ('fin', line((high / 2, 0), (low / 2, -long))), ('bas', line((low / 2, -long), (-low / 2, -long))), ('debut', line((-low / 2, -long), (-high / 2, 0)))]


def tiered(sheet, body):
    """
    Jupe à volants : un empiècement ajusté, puis des bandes de plus en plus longues, chacune froncée sur le bas de la précédente.
    Les fronces sont formées d'avance, avec la longueur exacte de chaque bande : une bande droite serrée par le seul fil de couture gonfle en bouillon.
    """
    wrap = Wrap(body)
    long, wide = sheet['empiecement']
    yoke = [(TOP, wrap.ring(TOP)), (WAIST, wrap.ring(WAIST)), (LOW, wrap.ring(LOW)), (TOP - long, wide)]

    def top(p):
        d = -p[:, 1]
        return wrap(.5 + p[:, 0] / np.interp(d, [0, long], [yoke[0][1], wide]), TOP - d, curve(yoke, TOP - d))
    pieces, seams = {'volant0': (strip(long, yoke[0][1], wide), top, False)}, [(('volant0', 'fin'), ('volant0', 'debut'), False)]
    down, before, edge = long, wide, lambda share: 0 * share
    for k, (deep, cloth, stand) in enumerate(sheet['volants'], 1):
        count = round(cloth / sheet['fronce'])

        def relief(share, d, deep=deep, cloth=cloth, high=before, low=stand, count=count, edge=edge, k=k):
            t = np.clip(d / .030, 0, 1)
            t = t * t * (3 - 2 * t)
            tour = high + (low - high) * d / deep
            hollow = np.sqrt(np.maximum(cloth / tour - 1, 0)) * tour / count / np.pi
            return rippled(share, count, k) * hollow * t + edge(share) * (1 - t) + LEDGE * t

        def pose(p, down=down, deep=deep, cloth=cloth, high=before, low=stand, relief=relief):
            share, d = .5 + p[:, 0] / cloth, -p[:, 1]
            return wrap(share, TOP - down - d, high + (low - high) * d / deep, relief(share, d))
        pieces[f'volant{k}'] = (strip(deep, cloth, cloth), pose, False)
        seams += [((f'volant{k}', 'fin'), (f'volant{k}', 'debut'), False), ((f'volant{k}', 'haut'), (f'volant{k - 1}', 'bas'), False)]
        down, before, edge = down + deep, stand, lambda share, relief=relief, deep=deep: relief(share, np.full(np.shape(share), deep))
    a = assembled(pieces, seams, sheet['maille'])
    return dict(a, rest=a['hung'])


def pleated(sheet, body):
    """Jupe plissée : une bande droite pliée en accordéon, prise dans la ceinture. Les faces d'un pli gardent leur largeur du haut en bas."""
    wrap, count, face = Wrap(body), sheet['plis'], sheet['face']
    cloth, long = 2 * count * face, LOW - sheet['bas']
    stands = [(LOW, wrap.ring(LOW)), *sheet['tour']]

    def belt(p):
        y = TOP + p[:, 1]
        return wrap(.5 + p[:, 0] / wrap.ring(WAIST), y, np.interp(y, wrap.form.levels, wrap.tours))

    def pose(p):
        share, d = .5 + p[:, 0] / cloth, -p[:, 1]
        tour = curve(stands, LOW - d)
        # Un pli de face `face` couché sur un demi-pas de tour : ce qui manque en largeur part en creux.
        deep = np.sqrt(np.maximum(face ** 2 - (tour / 2 / count) ** 2, 0)) * np.clip(d / .035, 0, 1)
        saw = abs(np.mod(share * count, 1) * 2 - 1)  # 0 au creux, 1 à l'arête
        return wrap(share, LOW - d, tour, deep * saw)
    band = wrap.ring(WAIST)
    pieces = {'volant0': (strip(2 * BAND, band, band), belt, False), 'volant1': (strip(long, cloth, cloth), pose, False)}
    a = assembled(pieces, [*(((name, 'fin'), (name, 'debut'), False) for name in pieces), (('volant1', 'haut'), ('volant0', 'bas'), False)], sheet['maille'])
    return dict(a, rest=a['hung'])


def sewn(sheet, body):
    """Les panneaux d'une jupe, posés autour du corps."""
    return (tiered if 'volants' in sheet else pleated if 'plis' in sheet else gored)(sheet, body)


def held(a):
    """Points de la ceinture : ils ne bougent plus."""
    return (a['hung'][:, 1] >= LOW - 1e-4).astype(float)


def stiffened(a, sheet):
    """Plus raide : l'ourlet, replié, la ceinture, et les plis marqués au fer."""
    out = np.zeros(len(a['flat']))
    for name, edges in a['marks'].items():
        if 'bas' not in edges or (name.startswith('volant') and f'volant{int(name[6:]) + 1}' in a['marks']):
            continue
        run = slice(*a['spans'][name])
        rim = a['flat'][edges['bas'][0]]
        out[run] = np.where(np.linalg.norm(a['flat'][run, None] - rim, axis=2).min(1) < .016, .12, 0)
    return np.maximum(np.maximum(out, held(a)), .5 if 'plis' in sheet else 0)


def ground(side=1.6, n=24):
    """Le sol où une traîne se pose : un carreau de quelques mètres."""
    g = np.linspace(-side, side, n)
    x, z = (k.ravel() for k in np.meshgrid(g, g, indexing='ij'))
    i, j = (k.ravel() for k in np.meshgrid(np.arange(n - 1), np.arange(n - 1), indexing='ij'))
    a = i * n + j
    return np.stack([x, np.zeros(len(x)), z], 1), np.concatenate([np.stack([a, a + 1, a + n + 1], 1), np.stack([a, a + n + 1, a + n], 1)])
