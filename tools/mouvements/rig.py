# Le rig du mannequin : ses 21 os, et des commandes pour l'animer. Les pieds se posent, les jambes suivent.
# Tout s'écrit dans le repère de l'application : Y vers le haut, le mannequin regarde +Z, sa gauche est en +X, en mètres.
import math

import bpy
from mathutils import Matrix, Quaternion, Vector

FPS = 30
TO_BLENDER = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))
SIDES = {'L': 1, 'R': -1}
ROOT = 'racine'
HEEL = (0.097, 0, -0.085)  # là où le talon touche le sol : même point que dans mannequin.js
POLE = 0.8  # distance du genou à la commande qui l'oriente


def axis(name, degrees):
    return Quaternion({'x': (1, 0, 0), 'y': (0, 1, 0), 'z': (0, 0, 1)}[name], math.radians(degrees))


class Rig:
    """`rest` : place de chaque os au repos ; `parents` : os dont il dépend."""

    def __init__(self, rest, parents):
        self.rest = {k: Vector(v) for k, v in rest.items()}
        self.bones, self.parents = list(rest), parents
        self.leg = {s: ((self.rest['shin' + s] - self.rest['thigh' + s]).length, (self.rest['foot' + s] - self.rest['shin' + s]).length) for s in SIDES}
        data = bpy.data.armatures.new('Mannequin')
        self.object = bpy.data.objects.new('Mannequin', data)
        bpy.context.scene.collection.objects.link(self.object)
        bpy.context.view_layer.objects.active = self.object
        bpy.context.scene.render.fps = FPS
        self._build(data)
        self._constrain()
        self.still = {b.name: b.matrix_local.copy() for b in data.bones}
        self._settle()

    def ball(self, side):
        """Pointe du pied au sol : le pied se pose et pivote sur elle."""
        at = self.rest['toe' + side]
        return Vector((at.x, 0, at.z))

    def heel(self, side):
        return Vector((HEEL[0] * SIDES[side], HEEL[1], HEEL[2]))

    def _build(self, data):
        bpy.ops.object.mode_set(mode='EDIT')

        def bone(name, head, parent=None, tail=None, deform=False):
            # Un os dressé vers le haut a les axes de l'application : ses clés se lisent sans conversion.
            b = data.edit_bones.new(name)
            b.head = TO_BLENDER @ Vector(head)
            b.tail = TO_BLENDER @ Vector(tail) if tail is not None else b.head + Vector((0, 0, 0.06))
            b.roll, b.use_deform = 0, deform
            if parent:
                b.parent = data.edit_bones[parent]
        bone(ROOT, (0, 0, 0))
        for name in self.bones:
            follow = {'thigh': 'shin', 'shin': 'foot'}.get(name[:-1])
            bone(name, self.rest[name], self.parents[name] or ROOT, self.rest[follow + name[-1]] if follow else None, True)
        for s in SIDES:
            hip, knee, ankle = (self.rest[n + s] for n in ('thigh', 'shin', 'foot'))
            line = (ankle - hip).normalized()
            front = knee - hip - line * (knee - hip).dot(line)
            bone('pied' + s, self.ball(s))
            bone('talon' + s, self.heel(s), 'pied' + s)
            bone('pointe' + s, self.rest['toe' + s], 'talon' + s)
            bone('cheville' + s, ankle, 'pointe' + s)
            bone('genou' + s, knee + front.normalized() * POLE, 'pied' + s)
        bpy.ops.object.mode_set(mode='OBJECT')

    def _constrain(self):
        for s in SIDES:
            pose = self.object.pose.bones
            ik = pose['shin' + s].constraints.new('IK')
            ik.target, ik.subtarget, ik.chain_count = self.object, 'cheville' + s, 2
            ik.pole_target, ik.pole_subtarget, ik.iterations = self.object, 'genou' + s, 200
            for bone, control in (('foot', 'pointe'), ('toe', 'talon')):
                copy = pose[bone + s].constraints.new('COPY_ROTATION')
                copy.target, copy.subtarget = self.object, control + s
            for control in ('pied', 'talon', 'pointe'):
                pose[control + s].rotation_mode = 'XYZ'
        self.object.pose.bones[ROOT].rotation_mode = 'XYZ'

    def _settle(self):
        # Angle entre l'axe de la cuisse et la commande du genou : celui qui, au repos, ne tord pas la jambe.
        for s in SIDES:
            ik, thigh = self.object.pose.bones['shin' + s].constraints[0], 'thigh' + s
            twist = {}
            for k in range(-180, 180, 5):
                ik.pole_angle = math.radians(k)
                bpy.context.view_layer.update()
                twist[k] = self.matrix(thigh)[1].rotation_difference(Quaternion()).angle
            low = min(twist, key=twist.get)
            for fine in (1, 0.2, 0.04):
                around = {}
                for i in range(-5, 6):
                    ik.pole_angle = math.radians(low + i * fine)
                    bpy.context.view_layer.update()
                    around[low + i * fine] = self.matrix(thigh)[1].rotation_difference(Quaternion()).angle
                low = min(around, key=around.get)
            ik.pole_angle = math.radians(low)

    def matrix(self, name):
        """Place et rotation d'un os à l'image courante, dans le repère de l'application."""
        pose = self.object.pose.bones[name].matrix
        turn = (TO_BLENDER.transposed() @ (pose.to_3x3() @ self.still[name].to_3x3().inverted()) @ TO_BLENDER).to_quaternion()
        return TO_BLENDER.transposed() @ pose.translation, turn
