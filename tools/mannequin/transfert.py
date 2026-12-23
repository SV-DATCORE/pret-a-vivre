# Reporte une autre silhouette sur le mannequin de base : un déplacement par sommet, sans toucher à son maillage ni à sa peau lisse.
import bpy
import numpy as np
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
from champ import step
from fabrique import BODY, settled, subdivided
from morphologie import composed, recipe
from pose import ARM, posed
from source import compose

SIDES = np.array([-1, 1, 1])
SOFT = (([0, 1.09, .10], .07), ([0, .87, .03], .11), ([0, .87, -.06], .11), ([.16, 1.36, .02], .06), ([0, 1.15, -.09], .15), ([0, 1.05, -.09], .10))


def clean():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    for block in (bpy.data.meshes, bpy.data.armatures):
        for m in list(block):
            block.remove(m)


def folded(p):
    """Ramène les deux côtés du corps à gauche."""
    return np.stack([abs(p[:, 0]), p[:, 1], p[:, 2]], 1)


def smoother(t, n):
    """Lisse un déplacement sur la surface. `share` : part cédée aux voisins à chaque passe."""
    e = np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), axis=1), axis=0)
    count = np.maximum(np.bincount(e.ravel(), minlength=n), 1)

    def relaxed(d, times, share):
        for _ in range(times):
            around = np.stack([np.bincount(e[:, 0], d[e[:, 1], k], n) + np.bincount(e[:, 1], d[e[:, 0], k], n) for k in range(3)], 1)
            d = d + (around / count[:, None] - d) * share[:, None]
        return d
    return relaxed


def bowl(p):
    """Polynômes de degré deux, pairs en x : la tête change de taille et d'allure sans prendre de visage."""
    x, y, z = p.T
    return np.stack([np.ones_like(x), y, z, x * x, y * y, z * z, y * z], 1), np.stack([x, x * y, x * z], 1)


def head_move(p, d):
    even, odd = bowl(p)

    def solved(a, b):
        return np.linalg.solve(a.T @ a + 1e-7 * np.eye(a.shape[1]), a.T @ b)
    height, width = solved(even, d[:, 1:]), solved(odd, d[:, 0])

    def at(q):
        e, o = bowl(q)
        return np.concatenate([(o @ width)[:, None], e @ height], 1)
    return at


class Transfer:
    """Le corps humain dont vient le mannequin, et le point de ce corps d'où vient chaque sommet de la peau."""

    def __init__(self, rest, skin, triangles):
        self.rest, self.skin = {k: np.array(v) for k, v in rest.items()}, skin
        points, self.faces, joints = compose(**BODY)
        self.raw, self.at, self.arms, headed = posed(points, self.faces, joints, rest)
        self.human = settled(self.raw, self.at, rest, self.arms)
        self.skull = (headed > .5) & ~self.features(headed)
        self.anchor(*subdivided(self.human, self.faces))
        clean()
        self.relaxed = smoother(triangles, len(skin))
        mirror = KDTree(len(skin))
        for i, p in enumerate(skin):
            mirror.insert(p, i)
        mirror.balance()
        self.twin = np.array([mirror.find(p * SIDES)[1] for p in skin])
        if abs(skin[self.twin] * SIDES - skin).max() > 1e-4:
            raise RuntimeError('Le mannequin de base n’est plus symétrique.')

    def features(self, headed):
        """Oreilles, nez et lèvres : ils ne comptent pas dans l'allure de la tête."""
        p, q = self.human, self.human[headed > .5]
        top = q[:, 1].max()
        temple, below = abs(q[q[:, 1] > top - .075, 0]).max(), top - p[:, 1]
        ear = (abs(p[:, 0]) > temple * .9) & (below > .07) & (below < .165)
        return ear | ((abs(p[:, 0]) < .032) & (below > .095) & (below < .2) & (p[:, 2] > q[:, 2].mean()))

    def anchor(self, fine, quads):
        tris = np.array([t for q in quads for t in ((q[0], q[1], q[2]), (q[0], q[2], q[3]))])
        tree = BVHTree.FromPolygons([tuple(p) for p in fine], [tuple(int(i) for i in t) for t in tris])
        near = [tree.find_nearest(p) for p in self.skin]
        self.who, at = tris[[f for _, _, f, _ in near]], np.array([tuple(c) for c, *_ in near])
        a, b, c = fine[self.who].transpose(1, 0, 2)
        u, v, w = b - a, c - a, at - a
        uu, uv, vv, wu, wv = ((p * q).sum(1) for p, q in ((u, u), (u, v), (v, v), (w, u), (w, v)))
        det = np.maximum(uu * vv - uv * uv, 1e-18)
        r, s = np.clip((vv * wu - uv * wv) / det, 0, 1), np.clip((uu * wv - uv * wu) / det, 0, 1)
        self.part = np.stack([np.clip(1 - r - s, 0, 1), r, s], 1)
        self.part /= self.part.sum(1)[:, None]

    def tender(self):
        """Là où la vitrine n'a ni mamelons, ni nombril, ni plis : le déplacement y est très lissé."""
        q = folded(self.skin)
        bust = q[(q[:, 0] > .03) & (q[:, 0] < .16) & (q[:, 1] > 1.2) & (q[:, 1] < 1.42)]
        spots = [(bust[bust[:, 2].argmax()], .075), *SOFT]
        return np.maximum.reduce([1 - step(r * .5, r, np.linalg.norm(q - at, axis=1)) for at, r in spots])

    def carry(self, stature, calm, **shape):
        """
        Déplacement de chaque sommet, articulations gauches déplacées, tailles du pied et de la main.
        Pieds et mains gardent leur forme : ils entrent dans les mêmes chaussures, les poignets tombent juste.
        """
        raw, at, *_ = posed(*composed(stature, recipe(**shape)), self.rest)
        clean()

        def length(p):
            return np.ptp(p[p[:, 1] < .12, 2])
        palm = (self.raw[:, 0] > .3) & ((self.human - self.rest['handL']) @ ARM > .02) & (self.arms > .5)

        def spread(p):
            return np.linalg.norm(p[palm] - p[palm].mean(0), axis=1).mean()
        # Une main et un pied de vitrine restent fins : l'écart de taille est réduit d'un tiers.
        foot, hand = 1 + (length(raw) / length(self.raw) - 1) * .67, 1 + (spread(raw) / spread(self.raw) - 1) * .67
        # La semelle reste au sol : tout le corps se cale sur la cheville.
        lift = np.array([0, at['foot'][1] - self.at['foot'][1] - (foot - 1) * self.rest['footL'][1], 0])
        delta, moves = raw - self.raw - lift, {k: at[k] - self.at[k] - lift for k in at}
        fine, _ = subdivided(delta, self.faces)
        clean()
        d = (fine[self.who] * self.part[:, :, None]).sum(1)
        q, side = folded(self.skin), np.stack([np.sign(self.skin[:, 0]), np.ones(len(d)), np.ones(len(d))], 1)
        d = self.blended(d, head_move(self.human[self.skull], delta[self.skull])(self.skin), step(1.53, 1.585, q[:, 1] + .25 * np.clip(q[:, 2], 0, .1)) * (q[:, 0] < .16))
        d = self.blended(d, side * ((q - self.rest['footL'] * [1, 0, 1]) * (foot - 1) + moves['foot'] * [1, 0, 1]), step(.26, .10, q[:, 1]))
        reach = (q - self.rest['armL']) @ ARM
        d = self.blended(d, side * ((q - self.rest['handL']) * (hand - 1) + moves['hand']), step(.47, .53, reach) * (q[:, 0] > .3))
        d = self.relaxed(self.relaxed(d, calm, np.full(len(d), .5)), 80, self.tender() * .8)
        d = (d + d[self.twin] * SIDES) / 2
        # L'intérieur des cuisses ne traverse jamais le milieu du corps.
        over = (q[:, 0] > 1e-6) & (q[:, 1] < .95) & ((self.skin + d)[:, 0] * side[:, 0] < .0015)
        d[over, 0] = side[over, 0] * .0015 - self.skin[over, 0]
        return d, self.joints(d, moves, foot), foot, hand

    @staticmethod
    def blended(a, b, share):
        return a + (b - a) * share[:, None]

    def joints(self, d, moves, foot):
        """Toutes les articulations : celles du squelette humain, et celles du tronc, portées par la peau qui les entoure."""
        rest, y, wide = dict(self.rest), self.skin[:, 1], abs(self.skin[:, 0])
        for name in ('hips', 'spine', 'chest', 'neck', 'head', 'clavL'):
            ring = (abs(y - rest[name][1]) < .012) & (wide < .17)
            rest[name] = rest[name] + d[ring].mean(0) * [0, 1, 1]
        for name, move in moves.items():
            rest[f'{name}L'] = rest[f'{name}L'] + move
        ankle = self.rest['footL'] * [1, 0, 1]
        rest['toeL'] = (self.rest['toeL'] - ankle) * foot + ankle + moves['foot'] * [1, 0, 1]
        return rest | {f'{name[:-1]}R': p * SIDES for name, p in rest.items() if name.endswith('L')}
