# Blender : façonne les outils de couture, cuit leurs matières et leurs ombres propres, puis exporte un seul GLB.
# Lancé par `node scripts/outils.mjs`. Arguments : sortie.glb, dossier de travail, police du nom, dossier de vues facultatif.
import math, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from forme import painted
from machine import machine
from matieres import FINISH, library
from petits import everything
from revue import portraits

SAMPLES = 48


def graphics(scene):
    """Cycles sur la carte graphique si elle répond, sinon sur le processeur."""
    scene.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for kind in ('OPTIX', 'CUDA', 'HIP', 'METAL', 'ONEAPI'):
        try:
            prefs.compute_device_type = kind
        except TypeError:
            continue
        prefs.get_devices()
        if any(d.type == kind for d in prefs.devices):
            for d in prefs.devices:
                d.use = d.type == kind
            scene.cycles.device = 'GPU'
            return kind
    return 'processeur'


def shaded(group):
    """Cuit l'ombre des creux dans les sommets, les pièces du groupe s'ombrant entre elles. Dosée : la vraie lumière vient du navigateur."""
    scene = bpy.context.scene
    scene.cycles.samples = SAMPLES
    others = [o for o in scene.objects if o not in group]
    for o in others:
        o.hide_render = True
    for o in group:
        tint = o.data.color_attributes.get('Teinte')
        base = np.ones(len(o.data.vertices) * 4, 'f')
        if tint:
            tint.data.foreach_get('color', base)
        # Les pièces sans teinte d'un objet réuni valent zéro : elles redeviennent blanches.
        base = base.reshape(-1, 4)
        base[base[:, :3].max(1) < 1e-4] = 1
        ao = o.data.color_attributes.new('Ombre', 'FLOAT_COLOR', 'POINT')
        o.data.color_attributes.active_color = ao
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
        light = np.empty(len(o.data.vertices) * 4, 'f')
        ao.data.foreach_get('color', light)
        light = light.reshape(-1, 4)
        base[:, :3] *= .35 + .65 * np.clip(light[:, :3], 0, 1) ** .8
        base[:, 3] = 1
        o.data.color_attributes.remove(ao)
        if tint:
            o.data.color_attributes.remove(o.data.color_attributes['Teinte'])
        final = o.data.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')
        final.data.foreach_set('color', base.ravel())
        o.data.color_attributes.active_color = final
        o.data.color_attributes.render_color_index = o.data.color_attributes.active_color_index
    for o in others:
        o.hide_render = False


def trimmed(objects):
    """Arrondit positions et dépliage au plus fin utile : la compression y gagne, l'œil n'y perd rien."""
    for o in objects:
        for data, key, size, grain in ((o.data.vertices, 'co', 3, 8192), (o.data.uv_layers.active.data, 'uv', 2, 4096)):
            flat = np.empty(len(data) * size, 'f')
            data.foreach_get(key, flat)
            data.foreach_set(key, np.round(flat * grain) / grain)
        o.data.update()


def exported(objects, path):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    known = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
    wish = dict(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_animations=False, export_extras=True,
                export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_tangents=False, export_image_format='WEBP', export_image_quality=82,
                export_meshopt_compression_enable=True, export_meshopt_extension='EXT_meshopt_compression')
    bpy.ops.export_scene.gltf(**{k: v for k, v in wish.items() if k in known})


def main(out, work, font, views=None):
    start = time.time()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    print('outils : calcul sur', graphics(scene))
    mats = library(work)
    print(f'outils : matières cuites à {time.time() - start:.0f} s')
    body, wheel, bar, yarn = machine(mats, font)
    groups = {**everything(mats), 'machine': [body, yarn], 'wheel': [wheel], 'bar': [bar]}
    for name, group in groups.items():
        shaded(group)
        print(f"outils : {name:13} {sum(len(p.vertices) - 2 for o in group for p in o.data.polygons):6} triangles, {', '.join(o.name for o in group)}")
    objects = [o for group in groups.values() for o in group]
    unused = [n for n in FINISH if not any(n == s.material.name for o in objects for s in o.material_slots if s.material)]
    print(f'outils : façonnés à {time.time() - start:.0f} s ; matières sans emploi : {unused}')
    trimmed(objects)
    exported(objects, out)
    print(f'outils : {os.path.getsize(out) / 1e6:.2f} Mo exportés à {time.time() - start:.0f} s')
    if views:
        portraits(groups, views)
        print(f'outils : vues prêtes à {time.time() - start:.0f} s')


if __name__ == '__main__':
    main(*sys.argv[sys.argv.index('--') + 1:])
