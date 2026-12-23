# Une pose de l'application, lue par le rig : où sont le bassin et les pieds, et comment se tient le haut du corps.
import math

from mathutils import Quaternion, Vector

from corps import BODY
from rig import SIDES

SWAP = {'L': 'R', 'R': 'L'}


class Pose:
    """`turns` : rotation de chaque os, dans l'ordre du squelette ; `shift` : déplacement du bassin."""

    def __init__(self, rig, turns, shift):
        q = {name: Quaternion((v[3], v[0], v[1], v[2])) for name, v in zip(rig.bones, turns)}
        self.body = {name: q[name] for name in BODY}
        place, world = {}, {}
        for name in rig.bones:
            parent = rig.parents[name]
            world[name] = world[parent] @ q[name] if parent else q[name]
            place[name] = place[parent] + world[parent] @ (rig.rest[name] - rig.rest[parent]) if parent else rig.rest[name] + Vector(shift)
        self.feet = {s: self._foot(rig, place, world, s) for s in SIDES}
        floor = min(v['floor'] for v in self.feet.values())
        self.hips = Vector((shift[0], -floor, shift[2]))
        self.support = 'L'

    @staticmethod
    def _foot(rig, place, world, s):
        front = world['foot' + s] @ Vector((0, 0, 1))
        flat = world['toe' + s] @ Vector((0, 0, 1))
        yaw = math.degrees(math.atan2(flat.x, flat.z))
        toe = place['toe' + s]
        return {'spot': (toe.x, toe.z, yaw), 'tip': max(0.0, math.degrees(math.asin(max(-1, min(1, -front.y))))), 'floor': toe.y - rig.rest['toe' + s].y}

    def planted(self, spot):
        """La même pose, déplacée pour que son pied gauche tombe à cet endroit."""
        x, z, _ = self.feet['L']['spot']
        out = object.__new__(Pose)
        move = Vector((spot[0] - x, 0, spot[1] - z))
        out.body, out.hips, out.support = self.body, self.hips + move, self.support
        out.feet = {s: f | {'spot': (f['spot'][0] + move.x, f['spot'][1] + move.z, f['spot'][2])} for s, f in self.feet.items()}
        return out

    def standing(self, feet, hips, support):
        """Le même haut du corps, sur d'autres appuis."""
        out = object.__new__(Pose)
        out.body, out.feet, out.hips, out.support = self.body, feet, hips, support
        return out

    def mirrored(self):
        """La même pose vue dans un miroir : le poids passe sur l'autre jambe."""
        out = object.__new__(Pose)
        swap = lambda name: name[:-1] + SWAP[name[-1]] if name[-1] in SWAP else name
        out.body = {swap(name): Quaternion((q.w, q.x, -q.y, -q.z)) for name, q in self.body.items()}
        out.hips, out.support = Vector((-self.hips.x, self.hips.y, self.hips.z)), SWAP[self.support]
        out.feet = {SWAP[s]: f | {'spot': (-f['spot'][0], f['spot'][1], -f['spot'][2])} for s, f in self.feet.items()}
        return out


def around(spot, centre, degrees):
    """Un appui, vu après que le corps a tourné de `degrees` autour de `centre`."""
    a, x, z = math.radians(degrees), spot[0], spot[1]
    return (centre[0] + x * math.cos(a) + z * math.sin(a), centre[1] - x * math.sin(a) + z * math.cos(a), spot[2] + degrees)
