# Les appuis : chaque pas se pose, porte, puis quitte le sol. Un pied posé ne bouge plus, sauf pour pivoter sur sa pointe.
import math

import numpy as np
from mathutils import Quaternion

from ecart import detour
from rig import SIDES

STRETCH = 0.998  # une jambe ne se tend jamais tout à fait : le genou claquerait
EASE = 1.2  # lissage de la hauteur du bassin, en images
CLEAR = 0.014  # hauteur de la pointe quand elle cesse d'avancer, ou quand elle commence, en mètres
LIFT, LAND = 1.2, 1.7  # le pied monte avant d'avancer, et finit d'avancer avant de toucher le sol, en images
PIVOT = 14  # talon levé pendant qu'un pied tourne sur sa pointe, en degrés


def pitch(g, bone, frame, degrees):
    g.key(bone, 'rot', 0, frame, math.radians(degrees))


def plant(g, s, frame, spot):
    """Pied posé à plat. `spot` : (x, z, angle en degrés) de sa pointe au sol."""
    rest = g.rig.ball(s)
    g.place('pied' + s, frame, (spot[0] - rest.x, 0, spot[1] - rest.z))
    g.key('pied' + s, 'rot', 1, frame, math.radians(spot[2]))


def step(g, s, off, on, start, end, *, rise=0.03, push=50, heel=12, before=6, after=3, bulge=0.0, tip=0.0, knee=0.0, soft=False, stance=None):
    """Un pas de `start` à `end`, entre les images `off` (la pointe quitte le sol) et `on` (le pied se pose).

    `rise` : hauteur de la pointe ; `push` : talon levé en poussant ; `heel` : pointe levée quand le talon touche ;
    `before`, `after` : images pour lever le talon (`None` : il l'est déjà), puis pour poser la pointe ; `bulge` : écart du pied au passage ;
    `tip` : talon qui reste levé à l'arrivée ; `knee` : pointe qui monte en plus, pour un genou haut ;
    `soft` : le talon finit de monter une fois le pied parti ;
    `stance(image)` : appui de l'autre pied, à contourner. Remplace `bulge`."""
    length, rest, foot = on - off, g.rig.ball(s), 'pied' + s
    at = lambda k: off + length * k
    for frame, spot in ((off, start), (off + LIFT, start), (on - LAND, end), (on, end)):
        plant(g, s, frame, spot)
    # De dos, la droite et la gauche s'échangent.
    middle = (start[0] + (end[0] - start[0]) * 0.55 + bulge * SIDES[s] * math.cos(math.radians((start[2] + end[2]) / 2))) - rest.x
    if stance:
        skirt(g, s, off + LIFT, on - LAND, start, end, stance)
    elif bulge:
        g.key(foot, 'loc', 0, at(0.52), middle)
    for frame in (off + LIFT, on - LAND):
        g.key(foot, 'loc', 1, frame, CLEAR)
    g.key(foot, 'loc', 1, at(0.4), rise + knee)
    if before is not None:
        pitch(g, 'pointe' + s, off - before, 0)
    if not soft:
        pitch(g, 'pointe' + s, off, push)
    pitch(g, 'pointe' + s, at(0.3 if soft else 0.16), push * (0.9 if soft else 1.12))
    pitch(g, 'pointe' + s, at(0.72), max(tip, push * 0.12))
    pitch(g, 'pointe' + s, at(0.9), tip)
    if heel:
        for k, value in ((0.55, 0), (0.94, -heel), (1, -heel)):
            pitch(g, 'talon' + s, at(k), value)
        pitch(g, 'talon' + s, on + after, 0)


def skirt(g, s, off, on, start, end, stance):
    """Le chemin du pied, qui contourne celui qui porte."""
    rest = g.rig.ball(s)
    path = lambda k: tuple(a + (b - a) * (k * k * (3 - 2 * k)) for a, b in zip(start, end))
    x, z = detour(path, lambda k: stance(off + (on - off) * k))
    for k in (0.3, 0.5, 0.7):
        spot, out = path(k), math.sin(math.pi * k)
        g.place('pied' + s, off + (on - off) * k, (spot[0] + x * out - rest.x, 0, spot[1] + z * out - rest.z), (0, 2))


def pivot(g, s, start, end, spot, degrees):
    """Un pied posé qui tourne sur sa pointe, talon à peine levé. Il ne le repose pas : le pas suivant l'emporte."""
    plant(g, s, start, spot)
    plant(g, s, end, (spot[0], spot[1], spot[2] + degrees))
    quick = min(2.5, (end - start) * 0.3)
    for frame, heel in ((start, 0), (start + quick, PIVOT), (end, PIVOT)):
        pitch(g, 'pointe' + s, frame, heel)
    return spot[0], spot[1], spot[2] + degrees


def rested(g, s, frame, spot, tip=0.0):
    plant(g, s, frame, spot)
    pitch(g, 'pointe' + s, frame, tip)
    pitch(g, 'talon' + s, frame, 0)


def level(g, wish, cyclic=False):
    """Hauteur du bassin : celle que l'on souhaite, abaissée là où une jambe serait trop courte pour tenir son appui."""
    g.refresh()
    rig, pad = g.rig, 12
    frames = np.arange(-pad, g.frames + pad)
    top = []
    for f in frames:
        hips = [g.read('hips', 'loc', i, f) for i in range(3)]
        root = [g.read('racine', 'loc', i, f) for i in range(3)]
        yaw = Quaternion((0, 1, 0), g.read('racine', 'rot', 1, f))
        turn = yaw @ Quaternion([g.read('hips', 'q', i, f) for i in range(4)]).normalized()
        limits = [wish(f)]
        for s in SIDES:
            joint = turn @ (rig.rest['thigh' + s] - rig.rest['hips'])
            at = yaw @ (rig.rest['hips'] + type(joint)((hips[0], 0, hips[2]))) + type(joint)((root[0], 0, root[2])) + joint
            ankle = g.ankle(s, f)
            flat = math.hypot(ankle.x - at.x, ankle.z - at.z)
            reach = sum(rig.leg[s]) * STRETCH
            limits.append(ankle.y + math.sqrt(max(0.0, reach * reach - flat * flat)) - at.y)
        top.append(min(limits))
    top = np.array(top)
    if cyclic:
        top = np.array([top[(i - pad) % g.frames + pad] for i in range(len(top))])
    low = np.array([top[max(0, i - 1):i + 2].min() for i in range(len(top))])
    r = np.arange(-6, 7)
    weight = np.exp(-0.5 * (r / EASE) ** 2)
    weight /= weight.sum()
    height = np.convolve(np.pad(low, 6, mode='edge'), weight, 'valid')
    for f, h in zip(frames, height):
        g.key('hips', 'loc', 1, float(f), float(h))
