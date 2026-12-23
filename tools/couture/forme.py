# La forme du bottier : le volume sur lequel on monte une chaussure, et sa surface dépliée où se dessinent les empiècements.
# Pied gauche, en mètres : x vers l'extérieur du pied, y vers le haut, z vers la pointe.
import numpy as np

AXIS = .099  # milieu de la cheville du mannequin
ROUND, RISE = 240, 150  # finesse de la surface dépliée : autour, et de la semelle vers la cheville


def curve(*points):
    """Courbe douce passant par des points (x, y) ; droite au-delà des bouts."""
    x, y = np.array(points, float).T
    slope = np.gradient(y, x)

    def at(v):
        v = np.clip(v, x[0], x[-1])
        k = np.clip(np.searchsorted(x, v, side='right') - 1, 0, len(x) - 2)
        d = x[k + 1] - x[k]
        t = (v - x[k]) / d
        return ((1 + 2 * t) * y[k] + t * d * slope[k]) * (1 - t) ** 2 + ((3 - 2 * t) * y[k + 1] - (1 - t) * d * slope[k + 1]) * t ** 2
    return at


def closing(z, start, end, power):
    """1 avant `start`, 0 à `end`, en arrondi."""
    t = np.clip((z - start) / (end - start), 0, 1)
    return (1 - t ** power) ** (1 / power)


# Largeur de la semelle de chaque côté, dos du talon et largeur de la cheville : communs à toutes les chaussures.
OUTER = curve((-.09, .031), (-.05, .032), (-.01, .0315), (.03, .036), (.08, .0445), (.11, .0455), (.15, .043), (.19, .038))
INNER = curve((-.09, .031), (-.05, .031), (-.01, .0305), (.03, .0335), (.08, .0395), (.11, .0415), (.15, .039), (.19, .034))
BACK = curve((.02, -.087), (.03, -.0895), (.045, -.0935), (.058, -.093), (.075, -.0845), (.09, -.0735), (.102, -.0665), (.13, -.0635))
FRONT = curve((.02, .025), (.07, .045), (.10, .0475), (.112, .040), (.125, .029), (.14, .022))
ANKLE = curve((.02, .030), (.035, .0325), (.05, .0345), (.07, .034), (.09, .0328), (.105, .0325), (.14, .0325))
# Hauteur du cou-de-pied : trois millimètres au moins au-dessus de la peau.
RIDGE = curve((-.03, .160), (.02, .1345), (.03, .124), (.04, .112), (.05, .100), (.06, .090), (.075, .078), (.095, .0665), (.12, .0565), (.15, .0485), (.19, .0425))


class Last:
    """`seat` : hauteur du dessous du pied le long de la chaussure ; `toe` : bout de la pointe ; `topline` : hauteur du bord, de l'avant à l'arrière."""

    def __init__(self, seat, toe, topline):
        self.seat, self.toe, self.topline = curve(*seat), toe, curve(*topline)
        around, up = np.linspace(-1, 1, 2 * ROUND + 1), np.linspace(0, 1.16, RISE)
        cast = np.linspace(0, 1.5, RISE + 60)  # les rayons vont plus haut que la surface gardée : le bord se mesure ensuite
        rays = np.array([self._ray(u, cast) for u in around])
        origin, way = rays[:, :, 0], rays[:, :, 1]
        lo, hi = np.zeros(way.shape[:2]), np.full(way.shape[:2], 4.)
        for _ in range(34):
            mid = (lo + hi) / 2
            out = self.distance(origin + way * mid[..., None]) > 0
            lo, hi = np.where(out, lo, mid), np.where(out, mid, hi)
        points = origin + way * lo[..., None]
        # Chaque montée est mesurée au ruban : v = 1 au bord de la chaussure.
        run = np.concatenate([np.zeros((len(points), 1)), np.cumsum(np.linalg.norm(np.diff(points, axis=1), axis=2), 1)], 1)
        top = np.array([np.interp(1, cast, r) for r in run])
        points = np.array([np.stack([np.interp(up * t, r, p[:, k]) for k in range(3)], 1) for p, r, t in zip(points, run, top)])
        points[0] = points[-1] = (points[0] + points[-1]) / 2
        self.around, self.up, self.points = around, up, points
        du = np.gradient(np.concatenate([points[-2:-1], points, points[1:2]]), axis=0)[1:-1]
        n = np.cross(du, np.gradient(points, axis=1))  # vers l'extérieur
        self.normals = n / np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-12)

    def _ray(self, u, up):
        side, t = np.sign(u) or 1, abs(u)
        z = np.linspace(0, np.pi, 200)
        z = (self.toe - .089) / 2 + (self.toe + .089) / 2 * np.cos(z)
        edge = np.stack([self.wide(z, side), self.seat(z), z], 1)
        run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(edge, axis=0), axis=1))])
        low = np.array([np.interp(t * run[-1], run, edge[:, k]) for k in range(3)])
        high = np.array([.034 * np.sin(np.pi * t) ** .8, self.topline(t), -.013 + .053 * np.cos(np.pi * t)])
        guess = low + (high - low) * up[:, None]
        lift = (.06 * up * (1 - np.minimum(up, 1)) + .012 * up) * np.cos(np.pi * t / 2) ** 2
        ahead = .13 - .135 * up
        inner = np.stack([0 * up, guess[:, 1] - lift, np.clip(guess[:, 2], -.05, ahead)], 1)
        soft = np.clip(1 - abs(guess[:, 2] - ahead) / .02, 0, 1) ** 2 * .005  # raccord doux entre le côté et la pointe
        inner[:, 2] -= soft
        for q in (inner, guess):
            q[:, 0] -= side * self.lean(q[:, 1], q[:, 2])
        return np.stack([inner, guess - inner], 1) * np.array([side, 1, 1])

    def wide(self, z, side):
        base = np.where(side > 0, OUTER(z), INNER(z))
        return base * closing(z, .115, self.toe, 2.25) * closing(-z, .05, .0895, 2.3)

    @staticmethod
    def lean(y, z):
        """Le cou-de-pied n'est pas au milieu : il se couche vers l'intérieur du pied."""
        t = np.clip(np.stack([z / .045, (.125 - z) / .05, (y - .03) / .045]), 0, 1)
        return .0078 * (t * t * (3 - 2 * t)).prod(0)

    def distance(self, p):
        """Négatif dans la forme. L'avant-pied et la cheville sont deux volumes fondus l'un dans l'autre."""
        x, y, z = np.moveaxis(p, -1, 0)
        x = x + self.lean(y, z)
        low = self.seat(z)
        tall = np.maximum((RIDGE(z) - low) * closing(z, .13, self.toe + .0005, 2.6), 1e-4)
        steep = np.interp(z, [.03, .08, .13], [1.45, 1.7, 2.3])  # cou-de-pied en ogive, bout arrondi
        base = np.maximum(np.where(x > 0, OUTER(z), INNER(z)) * closing(z, .115, self.toe, 2.25), 1e-4)
        fore = np.sqrt((abs(x) / base) ** 2.2 + (np.maximum(y - low, 0) / tall) ** steep + (np.maximum(.03 - z, 0) / .06) ** 2.4) - 1
        back, front = BACK(y), FRONT(y)
        rear = ((abs(x) / ANKLE(y)) ** 2.35 + (abs(z - (back + front) / 2) / ((front - back) / 2)) ** 2.35) ** (1 / 2.35) - 1
        a, b, k = np.maximum(fore * .035, z - self.toe), rear * .035, .010  # rien au-delà de la pointe
        h = np.maximum(k - abs(a - b), 0) / k
        return np.minimum(a, b) - h * h * k / 4

    def on(self, flat, height=0):
        """Points de la chaussure pour des places (u, v) : u de -1 à 1 autour (0 à la pointe, positif dehors), v de la semelle au bord."""
        u, v = np.mod(flat[:, 0] + 1, 2) - 1, np.clip(flat[:, 1], 0, self.up[-1])
        i, j = (u + 1) * ROUND, v / self.up[-1] * (RISE - 1)
        a, b = np.clip(i.astype(int), 0, 2 * ROUND - 1), np.clip(j.astype(int), 0, RISE - 2)
        s, t = (i - a)[:, None], (j - b)[:, None]
        mixed = lambda g: (g[a, b] * (1 - s) + g[a + 1, b] * s) * (1 - t) + (g[a, b + 1] * (1 - s) + g[a + 1, b + 1] * s) * t
        n = mixed(self.normals)
        n /= np.linalg.norm(n, axis=1, keepdims=True)
        return mixed(self.points) + n * np.reshape(height, (-1, 1)), n

    def outline(self, count):
        """Contour de la semelle, à pas régulier, et sa direction vers l'extérieur."""
        ring = self.points[:-1, 0]
        ring = np.concatenate([ring, ring[:1]])
        run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(ring[:, [0, 2]], axis=0), axis=1))])
        at = np.linspace(0, run[-1], count, endpoint=False)
        p = np.stack([np.interp(at, run, ring[:, k]) for k in range(3)], 1)
        for _ in range(3):
            p = (np.roll(p, 1, 0) + 2 * p + np.roll(p, -1, 0)) / 4
        d = np.roll(p, -1, 0) - np.roll(p, 1, 0)
        out = np.stack([d[:, 2], 0 * d[:, 0], -d[:, 0]], 1)
        out *= np.sign((out * (p - p.mean(0))).sum())
        return p, out / np.linalg.norm(out, axis=1, keepdims=True)
