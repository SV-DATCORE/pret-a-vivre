# La ceinture : lanière de cuir qui se croise dans sa boucle, piqûres, ardillon, passant de cuir et passants du pantalon.
# Son contour est mesuré sur la taille du pantalon cousu : elle en suit toujours la coupe.
import numpy as np

from corps import BAND, Ring, WAIST
from objets import joined, lofted, capped, stitches, tube

HALF, THICK = .016, .0032  # demi-largeur et épaisseur du cuir : une ceinture de ville de 32 mm
BUCKLE, TIP = .021, .125  # demi-largeur de la boucle ; bout de la lanière, à gauche du mannequin
KEEPER = .050
LOOPS = (.078, .232, .398, .5, .602, .768, .922)  # places des passants, en part du tour : 0 devant, .25 à gauche
MIDDLE = np.array([0, WAIST, 0])


def ease(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Waist:
    """Tour de la taille du pantalon. `on(x, y, out)` : point à `x` mètres du milieu devant, `y` du milieu de la ceinture, `out` du tissu."""

    def __init__(self, points):
        self.low, self.high = (Ring(points, WAIST + s * (BAND - .006)) for s in (-1, 1))
        self.tour = (self.low.tour() + self.high.tour()) / 2

    def on(self, x, y, out):
        x, y, out = np.broadcast_arrays(np.asarray(x, float), y, out)
        t = np.clip((y / (BAND - .006) + 1) / 2, -.6, 1.6)[..., None]
        a, b = (np.stack([ring.point(x.ravel() / self.tour, 0), ring.point(x.ravel() / self.tour, .01)], 0).reshape(2, *x.shape, 2) for ring in (self.low, self.high))
        flat = (a[0] + (a[1] - a[0]) * out[..., None] * 100) * (1 - t) + (b[0] + (b[1] - b[0]) * out[..., None] * 100) * t
        return np.stack([flat[..., 0], WAIST + y, flat[..., 1]], -1)

    def normal(self, x):
        d = self.on(x, 0, .01) - self.on(x, 0, 0)
        return d / np.linalg.norm(d, axis=-1, keepdims=True)


def lift(x):
    """Hauteur de la lanière au-dessus du tissu. Au-delà du milieu devant, elle passe sur la barre de la boucle puis sur elle-même."""
    return .0004 + ease(-.004, .017, x) * .0062 - ease(.024, .046, x) * .0026


def section(waist, x, base, half, thick, crown=.0003):
    """Coupe du cuir : dos plat, chants rabattus, dessus à peine bombé."""
    y = np.array([-1, -1, -.93, -.5, 0, .5, .93, 1, 1, 0]) * half
    out = base + np.array([.12, .62, .94, 1, 1, 1, .94, .62, .12, 0]) * thick + np.array([0, 0, 0, .8, 1, .8, 0, 0, 0, 0]) * crown
    return waist.on(np.full(10, x), y, out)


def strip(waist, xs, base, half, thick):
    rows = np.array([section(waist, x, b, h, thick) for x, b, h in zip(xs, base, half)])
    way = lambda a, b: a.mean(0) - b.mean(0)
    return outward(joined(lofted(rows), capped(rows[0], way(rows[0], rows[1])), capped(rows[-1], way(rows[-1], rows[-2]))))


def outward(volume):
    """Tourne les faces vers l'extérieur : le volume signé d'une pièce fermée doit être positif."""
    p, t = volume
    q = p - p.mean(0)
    return (p, t) if np.einsum('ij,ij->', q[t[:, 0]], np.cross(q[t[:, 1]], q[t[:, 2]])) > 0 else (p, t[:, ::-1])


def strap(waist):
    """De la barre de la boucle, un tour complet par la gauche et le dos, puis par-dessus son propre départ jusqu'à la pointe."""
    tour = waist.tour
    near = lambda a, b, step: np.linspace(a, b, max(2, round((b - a) / step) + 1))
    xs = np.concatenate([near(.019, .14, .008), near(.14, tour - .06, .0085)[1:], near(tour - .06, tour + .055, .004)[1:], near(tour + .055, tour + TIP - .018, .008)[1:], tour + TIP - .018 * (1 - np.sin(np.linspace(0, np.pi / 2, 8)[1:]) ** 1.0)])
    over = xs - tour
    base = np.where(over > -.06, lift(over), .0004)
    half = HALF * np.where(over > TIP - .018, np.sqrt(np.clip(1 - ((over - TIP + .018) / .0182) ** 2, .003, 1)), 1)
    leather = strip(waist, xs, base, half, THICK)
    line = xs[(over < TIP - .016)]
    top = np.where(line - tour > -.06, lift(line - tour), .0004) + THICK + .0001
    seams = [(waist.on(line, s * HALF * .74, top), waist.normal(line)) for s in (-1, 1)]
    return leather, joined(*(stitches(p, n, .0040, .0028, .00036) for p, n in seams))


def holes(waist):
    """Œillets percés dans la lanière : trois petits anneaux sombres après la boucle."""
    out = []
    for x in (-BUCKLE + .010, .072, .096):
        a = np.linspace(0, 2 * np.pi, 14, endpoint=False)
        out.append(tube(waist.on(x + np.cos(a) * .0016, np.sin(a) * .0016, lift(x) + THICK + .0003), .0005, .0003, 5, np.tile(waist.normal(np.array([x])), (14, 1)), True))
    return joined(*out)


def buckle(waist):
    """Cadre arrondi : il passe sur la lanière à droite, dessous à gauche. L'ardillon le rejoint par-dessus le cuir."""
    corner, high = .0065, HALF + .0050
    turn = np.linspace(0, np.pi / 2, 7)
    path = np.concatenate([np.stack([sx * (BUCKLE - corner) + corner * np.cos(turn + q), sy * (high - corner) + corner * np.sin(turn + q)], 1) for sx, sy, q in ((1, 1, 0), (-1, 1, np.pi / 2), (-1, -1, np.pi), (1, -1, 3 * np.pi / 2))])
    path = np.concatenate([np.linspace(a, b, 5)[:-1] if np.linalg.norm(a - b) > .006 else a[None] for a, b in zip(path, np.roll(path, -1, 0))])
    x, y = path.T
    out = .0030 + (1 - ease(-BUCKLE * .7, BUCKLE * .7, x)) * .0032
    frame = tube(waist.on(x, y, out), .0024, .0019, 10, waist.normal(x), True)
    x = np.linspace(BUCKLE - .004, -BUCKLE - .0012, 12)
    rise = lift(x) + THICK + .0013
    rise[-3:] = np.maximum(rise[-3:], .0030 + .0032 + .0019 + .0010)
    return joined(frame, tube(waist.on(x, 0, np.maximum.accumulate(rise)), .0017, .0014, 8, waist.normal(x)))


def band_over(waist, x, wide, low, high, clear, thick, curl=.0022):
    """Bande verticale plaquée par-dessus la ceinture : passant de cuir ou de tissu. Ses deux bouts rejoignent le pantalon."""
    y = np.array([low, low + curl * .3, low + curl, *np.linspace(low + curl * 2, high - curl * 2, 5), high - curl, high - curl * .3, high])
    rows = []
    for dx in (-1, -.86, .86, 1):
        edge = thick * (.55 if abs(dx) == 1 else 1)
        away = np.array([.0, .35, .85, 1, 1, 1, 1, 1, .85, .35, .0]) * clear
        face = waist.on(np.full(11, x + dx * wide), y, away + edge)
        rows.append(np.concatenate([face, waist.on(np.full(11, x + dx * wide), y[::-1], away[::-1] - .0002)]))
    rows = np.array(rows)
    return outward(joined(lofted(rows), capped(rows[0], rows[0].mean(0) - rows[1].mean(0)), capped(rows[-1], rows[-1].mean(0) - rows[-2].mean(0))))


def belt(trousers):
    """Les volumes de la ceinture : cuir, fil, boucle, et passants du pantalon."""
    waist = Waist(trousers)
    over = lambda x: (lift(x) if -.06 < x < TIP else .0004) + THICK
    leather, thread = strap(waist)
    keeper = band_over(waist, KEEPER, .0052, -HALF - .0022, HALF + .0022, over(KEEPER) + .0004, .0015)
    loops = []
    for share in LOOPS:
        x = share * waist.tour if share < .5 else (share - 1) * waist.tour
        loops.append(band_over(waist, x, .0052, -HALF - .0085, HALF + .0030, over(x) + .0005, .0010, .0050))
    return dict(cuir=joined(leather, keeper), fil=joined(thread, holes(waist)), boucle=buckle(waist), passants=joined(*loops))
