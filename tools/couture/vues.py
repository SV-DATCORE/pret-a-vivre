# Vues de contrôle d'une pièce cousue : face, trois quarts, profil et dos.
import bpy
import numpy as np
from mathutils import Matrix, Vector

TURNS = (0, 40, 90, 180)
INKS = {'corps': (.75, .72, .68, 1), 'mains': (.75, .72, .68, 1), 'bas': (.08, .12, .22, 1)}


def shown(name, position, index, color):
    data = bpy.data.meshes.new(name)
    data.from_pydata(position.reshape(-1, 3).tolist(), [], index.reshape(-1, 3).tolist())
    data.shade_smooth()
    o = bpy.data.objects.new(name, data)
    o.color = color
    bpy.context.scene.collection.objects.link(o)
    return o


def picture(part, name, folder, step):
    scene, shading = bpy.context.scene, bpy.context.scene.display.shading
    scene.render.engine, scene.view_settings.view_transform = 'BLENDER_WORKBENCH', 'Standard'
    shading.light, shading.color_type, shading.show_cavity, shading.show_shadows = 'STUDIO', 'OBJECT', True, True
    scene.render.film_transparent = True
    for key, ink in INKS.items():
        if key in bpy.data.objects:
            bpy.data.objects[key].color = ink
            bpy.data.objects[key].data.shade_smooth()
    made = [shown('vu', part['position'], part['simTris'], (.9, .9, .92, 1))]
    if 'collar' in part:
        made.append(shown('col', part['collar']['position'], part['collar']['index'], (.82, .84, .9, 1)))
    y = part['position'][1::3]
    span = max(.95, (y.max() - y.min()) * 1.12)
    scene.render.resolution_x, scene.render.resolution_y = 560, 640
    camera = bpy.data.cameras.new('vue')
    camera.type, camera.ortho_scale = 'ORTHO', span
    eye = bpy.data.objects.new('vue', camera)
    scene.collection.objects.link(eye)
    scene.camera = eye
    middle = Vector((0, float(y.max() + y.min()) / 2, 0))
    for key, move in {'': 0, **part.get('drapes', {})}.items():
        made[0].data.vertices.foreach_set('co', part['position'] + move * step)
        made[0].data.update()
        for k, turn in enumerate(TURNS):
            a = np.radians(turn)
            back = Vector((np.sin(a) * .997, .075, np.cos(a) * .997)).normalized()
            right = Vector((0, 1, 0)).cross(back).normalized()
            eye.matrix_world = Matrix.Translation(middle + back * 4) @ Matrix((right, back.cross(right), back)).transposed().to_4x4()
            scene.render.filepath = f"{folder}/{name}{key and '-' + key}-{k}.png"
            bpy.ops.render.render(write_still=True)
    for o in (*made, eye):
        bpy.data.objects.remove(o)
