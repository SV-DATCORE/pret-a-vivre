# Les vignettes de la passementerie : chaque garniture cousue sur un carré d'étoffe et photographiée par Cycles, sur fond transparent.
# blender --background --python vitrine.py -- couture.bin image.webp atelier.exr [côté d'une case, en pixels] [noms dans l'ordre des cases…]
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True

import bpy
import numpy as np
from mathutils import Vector

from fichier import read

FINE, ACROSS = 1e-6, 6
CLOTH, GOLD, STEEL = (.32, .012, .022), (.86, .60, .24), (.80, .80, .82)


def matter(name, color, rough=.6, metal=0, sheen=0, coat=0, film=0, vertex=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF'].inputs
    b['Base Color'].default_value, b['Roughness'].default_value, b['Metallic'].default_value = (*color, 1), rough, metal
    b['Sheen Weight'].default_value, b['Coat Weight'].default_value, b['Coat Roughness'].default_value = sheen, coat, .08
    b['Thin Film Thickness'].default_value = film
    if vertex:
        tint = m.node_tree.nodes.new('ShaderNodeVertexColor')
        tint.layer_name = 'teinte'
        m.node_tree.links.new(tint.outputs['Color'], b['Base Color'])
    return m


def part_of(part):
    p = part['position'].reshape(-1, 3)
    p = p * FINE if p.dtype.kind == 'i' else p.astype(float)
    return p, part['index'].reshape(-1, 3).astype(int), part.get('color')


def shown(points, tris, material, scale=1, at=(0, 0, 0), color=None, flat=False):
    mesh = bpy.data.meshes.new('pièce')
    mesh.from_pydata((np.asarray(points) * scale + np.asarray(at)).tolist(), [], np.asarray(tris).tolist())
    if flat:
        mesh.shade_flat()
    else:
        mesh.shade_smooth()
        mesh.set_sharp_from_angle(angle=.7)
    if color is not None:
        layer = mesh.color_attributes.new('teinte', 'FLOAT_COLOR', 'POINT')
        c = color.reshape(-1, 3) / 255
        layer.data.foreach_set('color', np.c_[c, np.ones(len(c))].ravel())
    mesh.materials.append(material)
    o = bpy.data.objects.new('pièce', mesh)
    bpy.context.scene.collection.objects.link(o)
    return o


def swatch(at, material, low=-.40, high=.46, wide=.46, wave=.012):
    """Carré d'étoffe, un peu ondé, au bord coupé net."""
    x, y = np.meshgrid(np.linspace(-wide, wide, 60), np.linspace(low, high, 50), indexing='ij')
    z = wave * np.sin(9 * x + 1.5 * y) - .02
    p, i, j = np.stack([x, y, z], 2).reshape(-1, 3), *np.meshgrid(np.arange(59), np.arange(49), indexing='ij')
    a = (i * 50 + j).ravel()
    o = shown(p, np.concatenate([np.c_[a, a + 50, a + 51], np.c_[a, a + 51, a + 1]]), material, at=at)
    o.modifiers.new('Épaisseur', 'SOLIDIFY').thickness = .012
    return lambda u: wave * np.sin(9 * u[0] + 1.5 * u[1]) - .02


def lay(name, tree, at, m):
    get = lambda key: part_of(tree[key])
    if name == 'volant':
        swatch(at, m['drap'], .10)
        p, t, _ = get('volant')
        scale = .92 / .19
        for turn in range(-1, 2):
            q = p + [turn * tree['volant']['long'], 0, 0]
            kept = (np.abs(q[t][:, :, 0]).max(1) < .095)
            shown(np.c_[q[:, 0], -q[:, 1], q[:, 2]], t[kept][:, ::-1], m['drap'], scale, np.add(at, (0, .13, 0)))
    elif name in ('perles', 'paillettes'):
        rise = swatch(at, m['drap'], -.30)
        p, t, _ = get('perle' if name == 'perles' else 'sequin')
        scale, rows = (12, [(-.24, 0)]) if name == 'perles' else (13, [(-.25, 0), (-.20, .5), (-.15, 0)])
        pitch = (.0062 if name == 'perles' else .0044) * scale
        for low, shift in rows:
            for k in np.arange(-10, 11):
                x = (k + shift) * pitch
                if abs(x) < .45:
                    q = p if name == 'perles' else np.c_[p[:, 0], p[:, 1] * .96, p[:, 2] + p[:, 1] * .34]
                    shown(q, t, m['nacre' if name == 'perles' else 'or'], scale, np.add(at, (x, low, rise((x, low)) + (.004 if name == 'perles' else .014))), flat=name == 'paillettes')
    elif name == 'zip':
        rise = swatch(at, m['drap'])
        scale = 17
        for side in (-1, 1):
            shown([(side * .0012, -.026, 0), (side * .0085, -.026, 0), (side * .0085, .027, 0), (side * .0012, .027, 0)], [(0, 1, 2), (0, 2, 3)], m['ruban'], scale, np.add(at, (0, 0, .012)))
        p, t, _ = get('dent')
        for k in range(-9, 6):
            for side in (-1, 1):
                q = p * [side, 1, 1] + [0, (k + (side < 0) * .5) * .0025, 0]
                shown(q, t if side > 0 else t[:, ::-1], m['acier'], scale, np.add(at, (0, 0, .012)))
        p, t, _ = get('curseur')
        shown(p, t, m['acier'], scale, np.add(at, (0, .30, .02)))
    elif name.startswith('noeud'):
        p, t, _ = get(name)
        low, high = p.min(0), p.max(0)
        shown(p, t, m['satin'], .92 / max(high[:2] - low[:2]), np.add(at, (*(-(low + high) / 2 * .92 / max(high[:2] - low[:2]))[:2], 0)))
    else:
        swatch(at, m['drap'])
        p, t, color = get(name)
        used = {'bouton-dore': 'or', 'bouton-nacre': 'nacre-fil', 'bouton-corne': 'corne', 'bouton-strass': 'strass', 'bouton-perle': 'nacre', 'bouton-tissu': 'drap'}[name]
        shown(p, t, m[used], 48, np.add(at, (0, .03, .01)), color, flat=name == 'bouton-strass')


def lit(room):
    """La lumière de l'atelier lui-même : les métaux et la nacre y reflètent la même pièce qu'à l'écran."""
    world = bpy.data.worlds.new('monde')
    world.use_nodes = True
    nodes, links = world.node_tree.nodes, world.node_tree.links
    sky, turn, at = nodes.new('ShaderNodeTexEnvironment'), nodes.new('ShaderNodeMapping'), nodes.new('ShaderNodeTexCoord')
    sky.image = bpy.data.images.load(room)
    turn.inputs['Rotation'].default_value = (np.radians(-90), 0, np.radians(150))
    links.new(at.outputs['Generated'], turn.inputs['Vector'])
    links.new(turn.outputs['Vector'], sky.inputs['Vector'])
    links.new(sky.outputs['Color'], nodes['Background'].inputs[0])
    nodes['Background'].inputs[1].default_value = .8
    bpy.context.scene.world = world


def lamp(at, aim, power, size, color=(1, 1, 1)):
    data = bpy.data.lights.new('lampe', 'AREA')
    data.energy, data.size, data.color = power, size, color
    o = bpy.data.objects.new('lampe', data)
    o.location = at
    o.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(o)


def main(source, out, room, side, names):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene, tree = bpy.context.scene, read(source)['passementerie']
    m = dict(
        drap=matter('drap', CLOTH, .62, sheen=.35), satin=matter('satin', CLOTH, .34, sheen=.2), ruban=matter('ruban', (.10, .004, .008), .8), acier=matter('acier', STEEL, .22, 1), **{
            'or': matter('or', GOLD, .24, 1), 'nacre': matter('nacre', (.93, .88, .82), .16, coat=1, film=420), 'nacre-fil': matter('nacre-fil', (.9, .87, .82), .2, coat=1, film=460, vertex=True),
            'corne': matter('corne', (.2, .1, .05), .26, coat=.7, vertex=True), 'strass': matter('strass', (.93, .94, .97), .03, 1)})
    rows = -(-len(names) // ACROSS)
    for k, name in enumerate(names):
        lay(name, tree, ((k % ACROSS) - (ACROSS - 1) / 2, (rows - 1) / 2 - k // ACROSS, 0), m)
    lit(room)
    for r in range(rows):
        for c in range(ACROSS):  # chaque case a sa lampe : toutes reçoivent la même lumière
            x, y = c - (ACROSS - 1) / 2, (rows - 1) / 2 - r
            lamp((x - .9, y + 1.0, 1.5), (x, y, 0), 3.4, .35, (1, .96, .9))
            lamp((x + .9, y - .5, 1.2), (x, y, 0), .8, .6, (.85, .9, 1))
    camera = bpy.data.cameras.new('vue')
    camera.type, camera.ortho_scale = 'ORTHO', ACROSS
    eye = bpy.data.objects.new('vue', camera)
    eye.location = (0, 0, 5)
    scene.collection.objects.link(eye)
    scene.camera = eye
    scene.render.engine, scene.cycles.samples, scene.cycles.use_denoising = 'CYCLES', 96, True
    scene.render.film_transparent, scene.view_settings.view_transform = True, 'Standard'
    scene.render.resolution_x, scene.render.resolution_y = side * ACROSS, side * rows
    scene.render.image_settings.file_format, scene.render.image_settings.color_mode, scene.render.image_settings.quality = 'WEBP', 'RGBA', 86
    scene.render.filepath = out
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    source, out, room, side, *names = sys.argv[sys.argv.index('--') + 1:]
    main(source, out, room, int(side), names)
