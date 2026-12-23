# L'écart entre les deux chaussures, vues de dessus : un pied qui avance contourne celui qui porte, il ne le traverse pas.
import math

HEEL, TIP = 0.165, 0.07  # du point d'appui de la pointe au bout du talon, puis au bout de la chaussure, en mètres
ROOM = 0.1  # d'une semelle à l'autre, d'axe en axe : une chaussure fait neuf centimètres de large
WIDEST, STEP = 0.24, 0.01  # détour le plus grand, et pas de la recherche
ALONG = [i / 6 for i in range(7)]
PASSING = [i / 10 for i in range(2, 9)]  # moments du pas où les deux pieds peuvent se gêner


def _line(spot):
    a = math.radians(spot[2])
    return [(spot[0] + math.sin(a) * d, spot[1] + math.cos(a) * d) for d in (-HEEL + (HEEL + TIP) * k for k in ALONG)]


def apart(a, b):
    """Distance entre les axes de deux chaussures. `a`, `b` : appuis (x, z, angle en degrés)."""
    return min(math.dist(p, q) for p in _line(a) for q in _line(b))


def _aside(spot, direction, d):
    return (spot[0] + direction[0] * d, spot[1] + direction[1] * d, spot[2])


def detour(path, stance):
    """Le plus petit écart de côté qui dégage le passage : (x, z) à ajouter au milieu du pas.

    `path(k)` et `stance(k)` : appuis du pied qui avance et de celui qui porte, `k` de 0 au départ à 1 à l'arrivée."""
    start, end = path(0), path(1)
    length = math.dist(start[:2], end[:2])
    if length < 1e-4:
        return 0.0, 0.0
    side = ((end[1] - start[1]) / length, -(end[0] - start[0]) / length)
    clear = lambda d: min(apart(_aside(path(k), side, d * math.sin(math.pi * k)), stance(k)) for k in PASSING)
    tries = sorted((sign * i * STEP for i in range(int(WIDEST / STEP) + 1) for sign in (1, -1)), key=abs)
    best = next((d for d in tries if clear(d) >= ROOM), None)
    best = max(tries, key=clear) if best is None else best
    return side[0] * best, side[1] * best


def beside(goal, stance):
    """`goal`, écarté de l'autre pied s'il allait se poser dessus."""
    for i in range(int(WIDEST / STEP)):
        for turn in range(0, 360, 30):
            a = math.radians(turn)
            tried = _aside(goal, (math.sin(a), math.cos(a)), i * STEP)
            if apart(tried, stance) >= ROOM:
                return tried
    return goal
