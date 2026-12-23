# Un geste : une Action de Blender que l'on remplit de clés, puis que l'on cuit image par image.
import bpy
import numpy as np
from mathutils import Quaternion, Vector

from rig import ROOT, SIDES

PATHS = {'loc': ('location', 3), 'rot': ('rotation_euler', 3), 'q': ('rotation_quaternion', 4)}


class Geste:
    """`frames` : durée en images. Les clés peuvent déborder avant et après : elles guident les courbes."""

    def __init__(self, rig, name, frames):
        self.rig, self.name, self.frames = rig, name, frames
        self.action = bpy.data.actions.new(name)
        self.action.use_fake_user = True
        self.slot = self.action.slots.new(id_type='OBJECT', name='Mannequin')
        self.bag = self.action.layers.new('Geste').strips.new(type='KEYFRAME').channelbag(self.slot, ensure=True)
        self.curves, self.turns = {}, {}

    def _curve(self, bone, kind, index):
        key = (bone, kind, index)
        if key not in self.curves:
            self.curves[key] = self.bag.fcurves.new(f'pose.bones["{bone}"].{PATHS[kind][0]}', index=index, group_name=bone)
        return self.curves[key]

    def key(self, bone, kind, index, frame, value):
        """Pose une clé ; la courbe passe en douceur de l'une à l'autre, sans jamais les dépasser."""
        point = self._curve(bone, kind, index).keyframe_points.insert(frame, value, options={'FAST'})
        point.interpolation, point.handle_left_type, point.handle_right_type = 'BEZIER', 'AUTO_CLAMPED', 'AUTO_CLAMPED'

    def place(self, bone, frame, at, axes=(0, 1, 2)):
        for i in axes:
            self.key(bone, 'loc', i, frame, at[i])

    def turn(self, bone, frame, q):
        # Une rotation s'écrit avec q ou -q : on garde le signe de la clé la plus proche, sinon l'os ferait le grand tour.
        done = self.turns.setdefault(bone, {})
        near = done[min(done, key=lambda f: abs(f - frame))] if done else Quaternion()
        q = -q if q.dot(near) < 0 else q.copy()
        done[frame] = q
        for i in range(4):
            self.key(bone, 'q', i, frame, q[i])

    def refresh(self):
        for curve in self.curves.values():
            curve.keyframe_points.sort()
            curve.keyframe_points.deduplicate()
            curve.keyframe_points.handles_recalc()

    def read(self, bone, kind, index, frame):
        curve = self.curves.get((bone, kind, index))
        return curve.evaluate(frame) if curve else (1.0 if (kind, index) == ('q', 0) else 0.0)

    def ankle(self, side, frame):
        """Cheville demandée par les commandes du pied, au sol de la scène."""
        rig, s = self.rig, side
        spot = lambda n: Vector([self.read(n + s, 'loc', i, frame) for i in range(3)])
        yaw, toes, heel = (Quaternion(ax, self.read(n + s, 'rot', i, frame)) for n, i, ax in (('pied', 1, (0, 1, 0)), ('talon', 0, (1, 0, 0)), ('pointe', 0, (1, 0, 0))))
        ball, back, joint = rig.ball(s), rig.heel(s), rig.rest['toe' + s]
        at = heel @ (rig.rest['foot' + s] - joint) + joint
        at = toes @ (at - back) + back
        return yaw @ (at - ball) + ball + spot('pied')

    def bake(self, first=0):
        """Joue l'Action sur le rig et relève chaque os, dans le repère de la racine."""
        rig, scene = self.rig, bpy.context.scene
        self.refresh()
        data = rig.object.animation_data or rig.object.animation_data_create()
        for bone in rig.object.pose.bones:
            bone.location, bone.rotation_quaternion, bone.rotation_euler = (0, 0, 0), (1, 0, 0, 0), (0, 0, 0)
        data.action, data.action_slot = self.action, self.slot
        n = self.frames
        out = {'q': np.zeros((n, len(rig.bones), 4)), 'x': np.zeros(n), 'z': np.zeros(n), 'yaw': np.zeros(n), 'gap': 0.0}
        for f in range(n):
            scene.frame_set(first + f)
            yaw = self.read(ROOT, 'rot', 1, first + f)
            world = {name: rig.matrix(name) for name in rig.bones}
            home, base = rig.matrix(ROOT)
            for k, name in enumerate(rig.bones):
                parent = rig.parents[name]
                q = ((world[parent][1] if parent else base).inverted() @ world[name][1]).normalized()
                if f and np.dot(out['q'][f - 1, k], (q.x, q.y, q.z, q.w)) < 0:
                    q.negate()
                out['q'][f, k] = (q.x, q.y, q.z, q.w)
            hips = base.inverted() @ (world['hips'][0] - home) - rig.rest['hips']
            out['x'][f], out['z'][f], out['yaw'][f] = hips.x, hips.z, yaw
            out['gap'] = max(out['gap'], *((world['foot' + s][0] - self.ankle(s, first + f)).length for s in SIDES))
        return out
