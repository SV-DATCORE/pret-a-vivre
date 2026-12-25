# Vues de contrôle : chaque groupe d'outils sous une lumière d'atelier, pour juger formes et matières avant de les livrer.
import math
import bpy
import numpy as np
from mathutils import Vector


def lamp(name, at, size, power, tint=(1, 1, 1)):
    light = bpy.data.lights.new(name, 'AREA')
    light.size, light.energy, light.color = size, power, tint
    o = bpy.data.objects.new(name, light)
    o.location = at
    o.rotation_euler = (-Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(o)
    return o


def portraits(groups, folder, side=560, samples=48):
    scene = bpy.context.scene
    scene.cycles.samples, scene.cycles.use_denoising = samples, True
    scene.render.resolution_x = scene.render.resolution_y = side
    scene.view_settings.view_transform = 'AgX'
    world = bpy.data.worlds.new('fond')
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (.32, .30, .28, 1)
    lens = bpy.data.cameras.new('LGT')
    lens.lens = 85
    eye = bpy.data.objects.new('CAM_Revue', lens)
    scene.collection.objects.link(eye)
    scene.camera = eye
    objects = [o for g in groups.values() for o in g]
    for name, group in groups.items():
        for o in objects:
            o.hide_render = o not in group
        points = np.concatenate([np.array([o.matrix_world @ v.co for v in o.data.vertices]) for o in group])
        low, high = Vector(points.min(0)), Vector(points.max(0))
        centre, size = (low + high) / 2, (high - low).length
        lamps = [lamp('LGT_Key', (-1.1 * size, -1.3 * size, 1.5 * size), size * 1.1, 55 * size * size), lamp('LGT_Rim', (1.4 * size, 1.2 * size, 1.1 * size), size * .5, 45 * size * size, (1, .86, .7)), lamp('LGT_Fill', (1.6 * size, -1.2 * size, .3 * size), size * 1.4, 12 * size * size, (.8, .88, 1))]
        for o in lamps:
            o.location += centre
        ahead = Vector((-.42, -1, .42)).normalized()
        eye.location = centre + ahead * size * 2.55
        eye.rotation_euler = (-ahead).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = f'{folder}/{name}.png'
        bpy.ops.render.render(write_still=True)
        for o in lamps:
            bpy.data.objects.remove(o)
