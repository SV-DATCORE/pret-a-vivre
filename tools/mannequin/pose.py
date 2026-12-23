# Met le corps humain dans la pose de repos du studio, avec une armature Blender : bras à 40°, coudes droits, mains calmes.
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from source import read_json

ARM = np.array([np.sin(np.radians(40)), -np.cos(np.radians(40)), 0])
JOINTS = dict(arm='upperarm01.L', fore='lowerarm01.L', hand='wrist.L', thigh='upperleg01.L', shin='lowerleg01.L', foot='foot.L')
IN_ARM = ('upperarm', 'lowerarm', 'wrist', 'finger', 'metacarpal')
IN_HEAD = ('head', 'jaw', 'levator', 'oculi', 'orbicularis', 'oris', 'risorius', 'special', 'temporalis', 'tongue', 'eye')
# Doigt : écart, puis flexion de chaque phalange, en degrés.
FINGERS = {2: (3, (9, 20, 15)), 3: (1, (12, 23, 17)), 4: (-1.5, (15, 26, 19)), 5: (-4.5, (18, 28, 21))}
THUMB = ((.80, .30, .52), (.93, .26, .27), (.95, .28, .13))


def make(name, points, faces):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(p) for p in points], [], [tuple(f) for f in faces])
    mesh.update()
    o = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(o)
    return o


def rig(points, joints):
    data = read_json('rig.default.json')

    def at(d):
        if d['strategy'] == 'CUBE':
            return Vector(joints[d['cube_name'][6:]])
        return Vector(points[d['vertex_indices']].mean(0)) if d['strategy'] == 'MEAN' else Vector(points[d['vertex_index']])
    armature = bpy.data.armatures.new('os')
    o = bpy.data.objects.new('os', armature)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT')
    for name, bone in data.items():
        e = armature.edit_bones.new(name)
        e.head, e.tail = at(bone['head']), at(bone['tail'])
        if (e.tail - e.head).length < 1e-4:
            e.tail = e.head + Vector((0, .01, 0))
    for name, bone in data.items():
        if bone.get('parent'):
            armature.edit_bones[name].parent = armature.edit_bones[bone['parent']]
    bpy.ops.object.mode_set(mode='OBJECT')
    return o


def attach(body, bones, n):
    for bone, pairs in read_json('weights.default.json')['weights'].items():
        group = body.vertex_groups.new(name=bone)
        for i, w in pairs:
            if i < n and w > 1e-4:
                group.add([i], w, 'REPLACE')
    m = body.modifiers.new('os', 'ARMATURE')
    m.object, m.use_deform_preserve_volume = bones, True


def share(body, names):
    """Part de chaque sommet portée par ces os, de 0 à 1."""
    ids = {g.index for g in body.vertex_groups if g.name.startswith(names)}
    return np.array([sum(e.weight for e in v.groups if e.group in ids) / max(1e-6, sum(e.weight for e in v.groups)) for v in body.data.vertices])


def head(bones, name):
    bpy.context.view_layer.update()
    return bones.pose.bones[name].head.copy()


def turn(bones, name, q):
    """Tourne un os et sa chaîne autour de sa tête, dans le repère du monde."""
    h, pb = head(bones, name), bones.pose.bones[name]
    pb.matrix = Matrix.Translation(h) @ q.to_matrix().to_4x4() @ Matrix.Translation(-h) @ pb.matrix
    bpy.context.view_layer.update()


def aim(bones, name, end, direction):
    turn(bones, name, (head(bones, end) - head(bones, name)).rotation_difference(Vector(direction)))


def lay(bones, name, direction):
    bpy.context.view_layer.update()
    pb = bones.pose.bones[name]
    turn(bones, name, (pb.tail - pb.head).rotation_difference(Vector(direction)))


def hands(bones, side, s):
    along, palm, front = Vector((s * ARM[0], ARM[1], 0)), Vector((s * ARM[1], -ARM[0], 0)), Vector((0, 0, 1))
    for k, (spread, flex) in FINGERS.items():
        bend = np.radians(np.cumsum(flex))
        for i, a in enumerate(bend):
            w = np.radians(spread) * (1 - .35 * i)
            lay(bones, f'finger{k}-{i + 1}.{side}', (along * np.cos(a) + palm * np.sin(a)) * np.cos(w) + front * np.sin(w))
    for i, (a, b, c) in enumerate(THUMB):
        lay(bones, f'finger1-{i + 1}.{side}', (along * a + palm * b + front * c).normalized())


def stand(bones, rest):
    """Bras à 40°, coudes et genoux dans l'axe du squelette du studio, paumes vers les cuisses."""
    for side, s in (('L', 1), ('R', -1)):
        d = Vector((s * ARM[0], ARM[1], 0))
        for name, end in (('upperarm01', 'lowerarm01'), ('lowerarm01', 'wrist'), ('wrist', 'finger3-1')):
            aim(bones, f'{name}.{side}', f'{end}.{side}', d)
        # L'index vers l'avant : la paume regarde la cuisse. Le vrillage se partage le long de l'avant-bras.
        across = head(bones, f'finger2-1.{side}') - head(bones, f'finger5-1.{side}')
        across -= d * across.dot(d)
        front = Vector((0, 0, 1))
        angle = across.angle(front) * (1 if across.cross(front).dot(d) > 0 else -1)
        for name, part in (('lowerarm01', .25), ('lowerarm02', .4), ('wrist', .35)):
            turn(bones, f'{name}.{side}', Quaternion(d, angle * part))
        hip, knee, ankle = (Vector((s * rest[b + 'L'][0], *rest[b + 'L'][1:])) for b in ('thigh', 'shin', 'foot'))
        aim(bones, f'upperleg01.{side}', f'lowerleg01.{side}', knee - hip)
        aim(bones, f'lowerleg01.{side}', f'foot.{side}', ankle - knee)
        hands(bones, side, s)


def posed(points, faces, joints, rest):
    """Sommets du corps posé, position de ses articulations, parts du bras et de la tête."""
    n = max(i for f in faces for i in f) + 1
    body, bones = make('corps', points[:n], faces), rig(points, joints)
    attach(body, bones, n)
    stand(bones, rest)
    e = body.evaluated_get(bpy.context.evaluated_depsgraph_get())
    out = np.array([v.co[:] for v in e.to_mesh().vertices])
    e.to_mesh_clear()
    return out, {k: np.array(head(bones, b)) for k, b in JOINTS.items()}, share(body, IN_ARM), share(body, IN_HEAD)
