# La danse, sur place : le pied se pose et la main arrive sur le temps, et le corps garde son balancement d'un geste à l'autre.
import math

from mathutils import Vector

from corps import clamp, overshoot, smooth
from passages import Phrase, landing
from rig import SIDES, axis

AHEAD = 0.1  # la pointe d'un pied, devant l'axe du corps, en mètres
OUT = {'L': 9, 'R': -9}  # pieds un peu ouverts, en degrés
FREE, TOUCH = 0.7, 26  # au-delà de cette part du poids, l'autre pied ne porte plus : son talon se lève, en degrés
CARRY = 0.8  # chemin que fait le bassin vers le pied qui porte
FREEZE = 6  # images pour figer le balancement, puis pour le reprendre
STRIDE = 0.62  # durée d'un pas, en temps
OVER = {1: 0.35, 2: 0.42}  # pendant un pas, part du chemin entre le pied posé et le pied en l'air où se tient le bassin, selon le nombre de pas


def strike(t):
    """Une attaque de danse : plus ronde qu'un geste de pose, pour aller vite sans claquer."""
    return 0.0 if t <= 0 else clamp(t) ** 2 * (3 - 2 * clamp(t)) + overshoot(t)


def footed(beats, poses):
    """Chaque pose sur les appuis de la chorégraphie. Un pied que rien ne déplace reste où il est."""
    feet, out = {}, []
    for beat, pose in zip(beats, poses):
        feet = feet | beat.get('feet', {})
        weight = beat.get('weight', 0)
        tips = {'L': TOUCH if weight <= -FREE else 0, 'R': TOUCH if weight >= FREE else 0}
        (lx, lz), (rx, rz) = feet['L'], feet['R']
        hips = Vector(((lx + rx) / 2 + (lx - rx) / 2 * weight * CARRY, min(0, pose.hips.y), (lz + rz) / 2 + (lz - rz) / 2 * weight * CARRY))
        spots = {s: {'spot': (feet[s][0], feet[s][1] + AHEAD, OUT[s]), 'tip': tips[s]} for s in SIDES}
        out.append(pose.standing(spots, hips, 'L' if weight > 0 else 'R'))
    return out


class Danse(Phrase):
    """`groove` : le balancement, voir src/body/danses.js."""

    def __init__(self, g, beats, beat, poses, groove):
        # Le balancement anime déjà le buste : pas de respiration, et l'arrêt est net.
        super().__init__(g, beats, beat, footed(beats, poses), frozen=True)
        self.groove, self.freezes = groove, []

    def steps(self, moved, tilt):
        # Un pied qui ne change pas de place lève ou pose le talon, sans quitter le sol.
        return moved > 0.012

    def carry(self, off, on, a, b, still, free, count):
        # Le poids passe d'abord sur le pied qui reste : on ne lève pas celui qui porte.
        k, middle = OVER[count], (a.hips + b.hips) / 2
        x, z = (still[n] + k * (free[n] - still[n]) - (AHEAD if n else 0) for n in (0, 1))
        if math.hypot(middle.x - still[0], middle.z + AHEAD - still[1]) > math.hypot(x - still[0], z + AHEAD - still[1]):
            self.g.place('hips', (off + on) / 2, (x, 0, z), (0, 2))

    def slots(self, length, count):
        first = clamp(1 - STRIDE * self.beat / length)
        return [(first, 1)] if count < 2 else [(max(0, 1 - 2 * STRIDE * self.beat / length), 0.5 if first < 0.5 else first), (max(0.5, first), 1)]

    def reach(self, start, length, pose):
        return start, landing(length), pose, strike

    def write(self):
        now = 0.0
        for beat, after in zip(self.beats, [*self.beats[1:], self.beats[0]]):
            end = now + beat['hold'] * self.beat
            if beat.get('still'):
                self.freezes.append((now, end))
            now = end + after['move'] * self.beat
        super().write()

    def swing(self, f):
        """Ampleur du balancement : nulle dans une pose figée."""
        return min((1 - smooth((f - a + FREEZE / 2) / FREEZE) * smooth((b + FREEZE / 2 - f) / FREEZE) for a, b in self.freezes), default=1)

    def _body(self, f, opening):
        body, depth, side = super()._body(f, opening), self.swing(f), math.cos(math.pi * f / self.beat)
        down, k = 0.5 + 0.5 * math.cos(2 * math.pi * f / self.beat), self.groove
        sway, roll, nod = k['sway'] * side * depth, k['roll'] * side * depth, k['nod'] * down * depth
        add = {
            'hips': axis('z', sway), 'spine': axis('z', -1.3 * sway) @ axis('y', 0.4 * roll), 'chest': axis('z', 0.5 * sway) @ axis('y', 0.6 * roll) @ axis('x', 0.5 * nod),
            'neck': axis('y', -0.6 * roll), 'head': axis('x', 0.7 * nod) @ axis('z', -0.4 * sway), 'clavL': axis('z', 0.9 * roll), 'clavR': axis('z', 0.9 * roll),
        }
        return {name: q @ add[name] if name in add else q for name, q in body.items()}

    def dip(self, f):
        return self.groove['dip'] * self.swing(f) * (0.5 + 0.5 * math.cos(2 * math.pi * f / self.beat))
