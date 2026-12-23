# Mesures d'une silhouette : tours au ruban, et l'écart que bras et jambes doivent prendre dans les poses.
import numpy as np
from champ import step
from pose import ARM

HANG = 10  # degrés entre le bras et la verticale dans les poses de vitrine


def around(p):
    """Longueur d'un ruban tendu autour d'une tranche du corps."""
    p = p[np.lexsort((p[:, 1], p[:, 0]))]

    def half(points):
        ring = []
        for q in points:
            while len(ring) > 1 and np.cross(np.append(ring[-1] - ring[-2], 0), np.append(q - ring[-2], 0))[2] <= 0:
                ring.pop()
            ring.append(q)
        return ring[:-1]
    ring = np.array(half(p) + half(p[::-1]))
    return float(np.linalg.norm(ring - np.roll(ring, 1, axis=0), axis=1).sum())


def girths(base, d):
    """Stature, poitrine, taille et hanches, en centimètres."""
    skin, y, wide = base + d, base[:, 1], abs(base[:, 0])
    trunk = wide < np.where(y > 1.1, .165, .24)

    def tape(low, high, pick):
        a, b = (h + d[trunk & (abs(y - h) < .01), 1].mean() for h in (low, high))
        return round(100 * pick(around(skin[trunk & (abs(skin[:, 1] - h) < .006)][:, [0, 2]]) for h in np.arange(a, b, .01)))
    return dict(stature=round(100 * float(skin[:, 1].max())), poitrine=tape(1.24, 1.36, max), taille=tape(1.06, 1.2, min), hanches=tape(.84, 1.02, max))


def half_width(skin, base, level):
    ring = (abs(skin[:, 1] - level) < .012) & (abs(base[:, 0]) < np.where(base[:, 1] > 1.1, .165, .24))
    return abs(skin[ring, 0]).max() if ring.any() else 0


def girth_of_arm(transfer, skin, rest, t):
    q = np.stack([abs(transfer.skin[:, 0]), transfer.skin[:, 1], transfer.skin[:, 2]], 1)
    long = np.linalg.norm(np.array(rest['handL']) - rest['armL']) / np.linalg.norm(transfer.rest['handL'] - transfer.rest['armL'])
    on = (abs((q - transfer.rest['armL']) @ ARM - t) < .01) & (q[:, 0] > .24) & (transfer.skin[:, 0] > 0)
    p = skin[on] - rest['armL']
    return np.linalg.norm(p - np.outer(p @ ARM, ARM), axis=1).mean(), t * long


def opening(transfer, skin, rest):
    """Degrés dont le bras s'écarte en plus pour garder le long du corps le même jour que sur le corps de base."""
    def gaps(body, joints, angle):
        a, out = np.radians(HANG + angle), []
        for t in (.2, .28, .36, .44, .52):
            radius, far = girth_of_arm(transfer, body, joints, t)
            out.append(joints['armL'][0] + far * np.sin(a) - radius - half_width(body, transfer.skin, joints['armL'][1] - far * np.cos(a)))
        return np.array(out)
    wanted = np.minimum(gaps(transfer.skin, transfer.rest, 0), .02)
    return next((float(k) for k in np.arange(0, 24, .5) if (gaps(skin, rest, k) >= wanted).all()), 24.)


def apart(transfer, skin, rest):
    """Degrés dont chaque cuisse s'écarte en plus pour que les jambes ne se traversent pas quand elles se croisent."""
    base, turn = transfer.skin, 0
    for level in np.arange(.55, .86, .02):
        on = (abs(base[:, 1] - level) < .012) & (base[:, 0] > .001) & (base[:, 0] < .2)
        turn = max(turn, np.degrees(np.arctan2(min(base[on, 0].min(), .03) - skin[on, 0].min(), rest['thighL'][1] - skin[on, 1].mean())))
    return round(float(turn), 1)
