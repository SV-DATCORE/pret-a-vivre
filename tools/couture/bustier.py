# Le bustier baleiné : le corsage de la robe, prolongé jusqu'aux hanches par-dessus le bas. Moulé sur le corps, il n'a rien à simuler.
import numpy as np

import robe
from corps import Pelvis, TOP, smooth
from patron import SEAM

ROOM = .05  # au-dessus de la ceinture, le bustier revient au corps sur cette hauteur


class Over(Pelvis):
    """Tours du corps, et du bas porté là où le bustier le recouvre."""

    def __init__(self, body, lower, low, high, extra):
        super().__init__(np.concatenate([body, lower]), low, high)
        bare, edge = Pelvis(body, low, high), np.searchsorted(self.levels, TOP - .006) - 1
        self.thick = float((np.linalg.norm(self.rings[edge].at, axis=1) - np.linalg.norm(bare.rings[edge].at, axis=1)).mean())
        self.rings = [ring if y < TOP - .006 else own for y, ring, own in zip(self.levels, self.rings, bare.rings)]
        self.extra = extra

    def offset(self, y, ease):
        over = np.where(y < TOP - .006, self.extra, (self.extra + self.thick) * smooth(TOP + ROOM, TOP - .006, y))
        return ease + over

    def wrap(self, share, y, ease):
        k, room = np.clip((y - self.levels[0]) / .01, 0, len(self.levels) - 1.001), self.offset(y, ease)
        at = np.array([[self.rings[j].point([s], o)[0] for j in (int(i), int(i) + 1)] for i, s, o in zip(k, share, room)])
        w = (k % 1)[:, None]
        x, z = (at[:, 0] * (1 - w) + at[:, 1] * w).T
        return np.stack([x, y, z], 1)


class Bustier(robe.Dress):
    def __init__(self, sheet, body, lower):
        self.sheet, low = sheet, sheet['bas'][:, 1].min()
        self.form = Over(body[abs(body[:, 0]) < robe.TORSO], lower[lower[:, 1] > low - .02], low - .02, sheet['haut'][:, 1].max() + .02, sheet['dessus'])

    def panels(self):
        """Panneaux : points sur le corps et points à plat, quadrillés de l'ourlet au bord."""
        top, bottom, out = self.sheet['haut'], self.sheet['bas'], {}
        rows = round((top[:, 1].mean() - bottom[:, 1].mean()) / self.sheet['maille'])
        across = lambda s, edge: np.interp(abs((s + .5) % 1 - .5), *edge.T)
        for k, name in enumerate(robe.PANELS):
            wide = [np.diff(self.seams(y)[[k, k + 1]])[0] * self.form.tour(y) for y in (1.0, 1.10, 1.25, 1.34)]
            cols = max(3, round(max(wide) / SEAM))
            line = lambda y: np.linspace(*self.seams(y)[[k, k + 1]], cols + 1)
            low, high = across(line(1.0), bottom), across(line(1.36), top)
            grid = np.array([self.form.wrap(line(y.mean()), y, self.sheet['aisance']) for y in (low + (high - low) * t for t in np.linspace(0, 1, rows + 1))])
            run = np.concatenate([np.zeros((rows + 1, 1)), np.cumsum(np.linalg.norm(np.diff(grid, axis=1), axis=2), axis=1)], 1)
            rise = grid[:, :, 1] - 1.195  # la hauteur réelle : un motif se raccorde d'un panneau à l'autre
            out[name] = (grid, np.stack([run - run[:, -1:] / 2, rise], 2))
        return out


def assembled(form):
    """Réunit les sept panneaux, au format de `couture.assembled` ; `sheet` : place de chaque point sur la feuille de patron."""
    flat, hung, tris, spans, rims, start = [], [], [], {}, {}, 0
    for name, (grid, plan) in form.panels().items():
        n, m = grid.shape[:2]
        i, j = (k.ravel() for k in np.meshgrid(np.arange(n - 1), np.arange(m - 1), indexing='ij'))
        at = lambda a, b: a * m + b
        quads = np.stack([at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)], 1)
        ids = np.arange(n * m).reshape(n, m) + start
        rims[name] = (ids[:, 0], ids[:, -1])
        flat.append(plan.reshape(-1, 2) + form.sheet['feuille'][name])
        hung.append(grid.reshape(-1, 3))
        tris.append(np.stack([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]], 1).reshape(-1, 3) + start)
        spans[name] = (start, start + n * m)
        start += n * m
    names = robe.PANELS
    pairs = np.concatenate([np.stack([rims[name][1], rims[names[(k + 1) % len(names)]][0]], 1) for k, name in enumerate(names)])
    return dict(flat=np.concatenate(flat), hung=np.concatenate(hung), tris=np.concatenate(tris), pairs=pairs, spans=spans)
