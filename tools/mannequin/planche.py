# Vues de contrôle du mannequin, rendues par Blender.
import bpy
import numpy as np
from mathutils import Matrix, Vector
from pose import make

AROUND = (0, 45, 90, 180)


def camera(at, azimuth, span):
    data = bpy.data.cameras.new('vue')
    data.type, data.ortho_scale = 'ORTHO', span
    o = bpy.data.objects.new('vue', data)
    bpy.context.scene.collection.objects.link(o)
    a = np.radians(azimuth)
    back = Vector((np.sin(a), 0, np.cos(a)))
    right = Vector((0, 1, 0)).cross(back)
    o.matrix_world = Matrix.Translation(Vector(at) + back * 5) @ Matrix((right, back.cross(right), back)).transposed().to_4x4()
    return o


def picture(parts, folder, wrist):
    """Écrit seize vues dans `folder` : le corps, la tête, le buste et une main."""
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    for name, (v, n, t) in parts.items():
        o = make(name, v, t)
        o.data.polygons.foreach_set('use_smooth', [True] * len(t))
        o.data.normals_split_custom_set_from_vertices([tuple(c) for c in n])
    scene = bpy.context.scene
    scene.render.engine, scene.view_settings.view_transform = 'BLENDER_WORKBENCH', 'Standard'
    shading = scene.display.shading
    shading.light, shading.color_type, shading.single_color = 'STUDIO', 'SINGLE', (.86, .84, .8)
    scene.world = bpy.data.worlds.new('fond')
    scene.world.color = (.28, .33, .4)
    hand = tuple(wrist + [.055, -.065, 0])
    for name, at, span, size, turns in (('corps', (0, .92, 0), 1.95, (520, 1000), AROUND), ('tete', (0, 1.6, 0), .5, (520, 500), AROUND),
                                        ('buste', (0, 1.15, 0), .75, (520, 500), AROUND), ('main', hand, .3, (520, 500), (-50, 0, 50, 90))):
        scene.render.resolution_x, scene.render.resolution_y = size
        for k, turn in enumerate(turns):
            scene.camera = camera(at, turn, span)
            scene.render.filepath = f'{folder}/{name}-{k}.png'
            bpy.ops.render.render(write_still=True)
