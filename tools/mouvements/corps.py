# Le haut du corps : passer d'une attitude à l'autre comme un corps vivant. Le bassin part, la tête arrive en dernier.
import math

from mathutils import Quaternion, Vector

from rig import axis

# Retard de chaque os sur le bassin, en images : la vague remonte le dos, puis descend dans les bras.
LAG = {'hips': 0, 'spine': 1, 'chest': 2, 'neck': 3, 'head': 4, 'clavL': 1, 'clavR': 1, 'armL': 2, 'armR': 2, 'foreL': 3.5, 'foreR': 3.5, 'handL': 5, 'handR': 5}
BODY, LATEST = tuple(LAG), max(LAG.values())
EARLY, OVER, SETTLE = 0.86, 0.03, 0.35  # départ vif ; dépassement à l'arrivée, puis retour, en part du passage
BREATH = 3.6  # une respiration, en secondes


def vector(q):
    q = q if q.w >= 0 else -q
    return Vector(q.to_exponential_map())


def toward(a, b, k):
    """De `a` vers `b`. Au-delà de 1, le geste dépasse sa cible."""
    return a @ Quaternion(vector(a.inverted() @ b) * k)


def clamp(v, low=0.0, high=1.0):
    return min(high, max(low, v))


def smooth(t):
    t = clamp(t)
    return t * t * t * (t * (6 * t - 15) + 10)


def overshoot(t):
    """Le soupçon de dépassement d'un geste qui arrive."""
    ride = (t - 1 + SETTLE) / (2 * SETTLE)
    return OVER * math.sin(math.pi * ride) ** 2 if 0 < ride < 1 else 0


def settle(t):
    """Départ vif, arrivée posée, avec un soupçon de dépassement."""
    return 0.0 if t <= 0 else smooth(t ** EARLY) + overshoot(t)


def blended(a, b, start, length, frame, late=1.0, ease=settle):
    """Le corps qui passe de `a` à `b`, chaque os à son heure. `late` : ampleur des retards."""
    return {name: toward(a[name], b[name], ease((frame - start - LAG[name] * late) / length)) for name in BODY}


def breathing(body, breaths, depth=1.0):
    """Une pose tenue respire : le buste monte à peine, la tête compense. `breaths` : respirations depuis le début."""
    wave = math.sin(2 * math.pi * breaths) * depth
    lift = {'chest': axis('x', -0.7 * wave), 'head': axis('x', 0.45 * wave), 'clavL': axis('z', 0.8 * wave), 'clavR': axis('z', -0.8 * wave)}
    return {name: q @ lift[name] if name in lift else q for name, q in body.items()}


def turned(body, trunk, head):
    """Fait traîner le buste et la tête derrière le bassin pendant un tour, en degrés."""
    add = {'spine': axis('y', trunk * 0.5), 'chest': axis('y', trunk * 0.5), 'neck': axis('y', head * 0.4), 'head': axis('y', head * 0.6)}
    return {name: add[name] @ q if name in add else q for name, q in body.items()}


def flung(body, out):
    """Écarte les bras du corps, en degrés : la vitesse du tour les ouvre."""
    add = {'armL': axis('z', out), 'armR': axis('z', -out)}
    return {name: add[name] @ q if name in add else q for name, q in body.items()}
