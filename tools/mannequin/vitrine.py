# Vues des silhouettes, rendues par Blender.
import bpy
import numpy as np
from planche import camera
from pose import make
from transfert import clean

TURNS = (0, -40, -90, 180)


def turned(p, angle):
    a = np.radians(angle)
    return p @ np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]]).T


def lit():
    clean()
    scene = bpy.context.scene
    scene.render.engine, scene.view_settings.view_transform = 'BLENDER_WORKBENCH', 'Standard'
    shading = scene.display.shading
    shading.light, shading.color_type, shading.single_color, shading.show_cavity = 'STUDIO', 'SINGLE', (.86, .84, .8), True
    return scene


def stood(parts, faces, angle, at):
    for p, t in zip(parts, faces):
        o = make('corps', turned(p, angle) + at, t)
        o.data.polygons.foreach_set('use_smooth', [True] * len(t))


def sheet(views, faces, path):
    """Une planche de contrôle : chaque silhouette de face, de trois quarts, de profil et de dos."""
    scene, n = lit(), len(views)
    scene.world = bpy.data.worlds.new('fond')
    scene.world.color = (.28, .33, .4)
    for i, (*parts, _) in enumerate(views.values()):
        for k, turn in enumerate(TURNS):
            stood(parts, faces, turn, [i * 1.45, -k * 2., 0])
    scene.render.resolution_x, scene.render.resolution_y = n * 260, len(TURNS) * 360
    scene.camera = camera(((n - 1) * .725, -2.06, 0), 0, 8.1)
    scene.camera.data.sensor_fit = 'VERTICAL'
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)

