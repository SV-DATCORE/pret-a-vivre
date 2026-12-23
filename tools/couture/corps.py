# Repères du mannequin : tour de taille, axes des bras et des jambes, et mise en place des pièces à plat autour du corps.
import numpy as np

WAIST, BAND = 1.033, .016  # milieu et demi-hauteur de la ceinture ; le bas s'arrête à son bord supérieur
TOP = WAIST + BAND
RIM = TOP + .003  # bord supérieur du cuir de la ceinture
SIDE = .245  # couture de côté, en part du tour : un peu en avant du milieu


LEAN, RISE = .40, .11  # avant de coudre : rapprochement du devant et du dos aux épaules, et hauteur au-dessus de leur place


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Ring:
    """Tour du corps à une hauteur : son enveloppe convexe, ce qu'un mètre de couturière mesurerait."""

    def __init__(self, points, y, n=256):
        s = points[(abs(points[:, 1] - y) < .006) & (abs(points[:, 0]) < .2)][:, [0, 2]]
        self.z = (s[:, 1].max() + s[:, 1].min()) / 2
        s = s - [0, self.z]
        a = np.linspace(0, 2 * np.pi, n, endpoint=False)
        ways = np.stack([np.sin(a), np.cos(a)], 1)
        reach = (s @ ways.T).max(0)  # fonction d'appui : jamais de creux
        reach = np.fft.irfft(np.fft.rfft((reach + reach[-np.arange(n) % n]) / 2) * (np.arange(n // 2 + 1) < 9), n)
        slope = np.gradient(np.r_[reach[-2:], reach, reach[:2]], a[1])[2:-2]
        self.out = ways
        self.at = ways * reach[:, None] + np.stack([np.cos(a), -np.sin(a)], 1) * slope[:, None]

    def beyond(self, points):
        """Distance de chaque point à ce tour, vu d'en haut : positive dehors."""
        loop = self.path(0) - [0, self.z]
        turn = np.arctan2(loop[:, 0], loop[:, 1])
        order, x, z = np.argsort(turn), points[:, 0], points[:, 2] - self.z
        return np.hypot(x, z) - np.interp(np.arctan2(x, z), turn[order], np.hypot(*loop.T)[order], period=2 * np.pi)

    def path(self, offset):
        return self.at + self.out * offset + [0, self.z]

    def tour(self, offset=0):
        p = self.path(offset)
        return float(np.linalg.norm(p - np.roll(p, 1, 0), axis=1).sum())

    def point(self, share, offset):
        """Point à la part `share` du tour : 0 devant, .25 à gauche du mannequin, .5 dans le dos."""
        p = self.path(offset)
        p = np.concatenate([p, p[:1]])
        run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
        at = np.mod(share, 1) * run[-1]
        return np.stack([np.interp(at, run, p[:, k]) for k in range(2)], 1)


def around(sign, half):
    """Devant (`sign` = 1) ou dos (-1) enroulé autour du buste, au-dessus des épaules : cousu, il descend dessus sans s'y accrocher."""
    def pose(p):
        u, y = p.T
        k, grow = 1 - LEAN * smooth(1.33, 1.46, y), max(1, half / .25)  # le haut se couche sur les épaules : devant et dos partent proches
        a = u / half * np.pi / 2
        return np.stack([.182 * grow * np.sin(a), y + RISE, sign * (.142 * grow * np.cos(a) * k + .004)], 1)
    return pose


def along(side, joints, half, widths):
    """Manche roulée autour du bras. `half` : demi-largeur sous l'aisselle ; `widths` : [(t, demi-largeur)] ensuite."""
    s, w = np.array(joints['armL']), np.array(joints['handL'])
    axis = (w - s) / np.linalg.norm(w - s)
    out, (ts, hs) = np.array([-axis[1], axis[0], 0]), np.array(widths, float).T

    def pose(p):
        u, t = p.T
        width = np.where(t < ts[0], half, np.interp(t, ts, hs))
        r, a = (width + .012) / np.pi, u / width * np.pi
        q = s + axis * (t + .03)[:, None] + out * (r * np.cos(a))[:, None] - np.array([0, 0, 1]) * (r * np.sin(a))[:, None]
        return q * [side, 1, 1]
    return pose


class Pelvis:
    """Bassin : un tour du corps tous les centimètres, pour y enrouler un bas, ou un corsage si l'on monte jusqu'au buste."""

    def __init__(self, points, low=.86, high=TOP):
        self.levels = np.arange(low, high + .005, .01)
        self.rings = [Ring(points, y) for y in self.levels]

    def tour(self, y):
        """Tour du corps à une hauteur, en mètres."""
        return self.rings[int(round((y - self.levels[0]) / .01))].tour()

    def wrap(self, share, y, offset):
        """Place chaque point à la part `share` du tour, à la hauteur `y`."""
        k = np.clip((y - self.levels[0]) / .01, 0, len(self.levels) - 1.001)
        at = np.array([[self.rings[j].point([s], offset)[0] for j in (int(i), int(i) + 1)] for i, s in zip(k, share)])
        w = (k % 1)[:, None]
        x, z = (at[:, 0] * (1 - w) + at[:, 1] * w).T
        return np.stack([x, y, z], 1)


# Jambe du pantalon sur le mannequin, à chaque hauteur : milieu et demi-largeur de face, milieu de profil.
LEVELS = (.05, .15, .30, .50, .70, .86, .90)
AXES = (.0965, .0950, .0930, .0925, .0895, .0870, .0855)
HALVES = (.0460, .0540, .0580, .0580, .0675, .0800, .0825)
DEPTHS = (.004, -.004, -.012, -.008, .004, .002, .000)


def leg(side, sign, inner, outer, pelvis, ease, dart=None):
    """
    Demi-jambe enroulée : autour du bassin en haut, autour de la jambe en bas. `inner`, `outer` : bords intérieur et extérieur.
    `dart` : pince (milieu, largeur, pointe, bas de la ceinture) ; ses deux bords se posent au même endroit.
    """
    def across(path, y):
        order = np.argsort(path[:, 1], kind='stable')
        return np.interp(y, path[order, 1], path[order, 0])

    def pose(p):
        u, y = p.T
        lo, hi = across(inner, y), across(outer, y)
        if dart:
            at, wide, tip, belt = dart
            taken = wide * np.clip((y - tip) / (belt - tip), 0, 1)
            u, hi = u - np.where(u > at * np.where(y > belt, .97, 1), taken, 0), hi - taken
        share = np.clip((u - lo) / np.maximum(hi - lo, 1e-6), 0, 1)
        hips = pelvis.wrap(share * SIDE if sign > 0 else .5 - share * (.5 - SIDE), y, ease)
        # Section de la jambe : une ellipse de même tour que le patron, plus longue que large, au large de la cuisse et du pied.
        middle, wide, z = (np.interp(y, LEVELS, row) for row in (AXES, HALVES, DEPTHS))
        deep = np.sqrt(np.maximum(2 * ((hi - lo) / np.pi) ** 2 - wide ** 2, .04 ** 2))
        limb = np.stack([middle - wide * np.cos(np.pi * share), y, z + sign * deep * np.sin(np.pi * share)], 1)
        limb[:, 1] += .045 * smooth(.60, .10, y)  # l'ourlet part au-dessus de la chaussure et descend dessus
        w = smooth(.895, .955, y)[:, None]
        return (limb * (1 - w) + hips * w) * [side, 1, 1]
    return pose
