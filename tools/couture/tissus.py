# Les matières : chaque armure est tissée ou tricotée fil à fil, puis photographiée d'en haut par Cycles.
# Une tuile garde le relief (x et y de la normale) et l'ombre au creux des fils. Elle se raccorde sur ses quatre bords.
import os
import tempfile

import bpy
import numpy as np

from objets import joined, tube

SIDE = 256  # pixels d'une tuile
MEAN = .58  # clarté moyenne d'une tuile : le nuanceur du tissu part de là

# `chaine`, `trame` : fils par tuile. `dessus(i, j)` : le fil de chaîne i passe-t-il sur la trame j ? `plat` : fils écrasés.
TISSES = {
    'popeline': dict(chaine=24, trame=14, dessus=lambda i, j: (i + j) % 2 == 0, plat=.62, onde=.34, gros=(.98, 1.0)),
    'lin': dict(chaine=16, trame=16, dessus=lambda i, j: (i + j) % 2 == 0, plat=.80, onde=.42, gros=(.86, .86), flammes=.30),
    'satin': dict(chaine=25, trame=20, dessus=lambda i, j: (i * 2 + j) % 5 != 0, plat=.50, onde=.22, gros=(1.12, .92)),
    'serge': dict(chaine=16, trame=16, dessus=lambda i, j: (i - j) % 4 < 2, plat=.70, onde=.40, gros=(1.04, .96)),
}
# `colonnes`, `rangs` : mailles par tuile. `relief` : creux en quinconce (nid d'abeille). `jour` : trous qui écartent les fils.
TRICOTES = {
    'jersey': dict(colonnes=16, rangs=20),
    'pique': dict(colonnes=16, rangs=20, relief=(4, .055)),
    'mesh': dict(colonnes=24, rangs=30, jour=(6, .040)),
}
ALL = [*TISSES, *TRICOTES]


def twisted(path, wide, thick, turns, seed):
    """Fil retors à deux brins : la section tourne le long du chemin."""
    p, t = tube(path, wide, thick, 12, np.tile([0, 0, 1.], (len(path), 1)))
    rings = len(path) * 12
    a = np.tile(np.linspace(0, 2 * np.pi, 12, endpoint=False), len(path)) * 2 + np.repeat(np.arange(len(path)) / len(path), 12) * turns * 2 * np.pi + seed
    p[:rings] = p[:rings] + (p[:rings] - np.repeat(path, 12, 0)) * (.10 * np.cos(a))[:, None]
    return p, t


def woven(sheet, rng):
    n, m = sheet['chaine'], sheet['trame']
    pitch, parts = np.array([1 / n, 1 / m]), []
    high = pitch.min() * sheet['onde']
    for axis, (count, other) in enumerate(((n, m), (m, n))):
        slub = 1 + sheet.get('flammes', .06) * rng.uniform(-1, 1, count)
        wave = rng.uniform(0, 2 * np.pi, count)
        for k in range(-2, count + 2):
            steps = 7
            at = np.arange(-2 * steps, (other + 2) * steps + 1) / steps  # rang du croisement, en fraction
            up = np.array([(1 if sheet['dessus'](k % count, c % other) else -1) if axis == 0 else (-1 if sheet['dessus'](c % other, k % count) else 1) for c in range(-3, other + 4)], float)
            # D'un croisement à l'autre le fil monte ou descend en douceur ; sur un flotté il reste en haut.
            c = np.clip(at - .5 + 3, 0, len(up) - 1.001)
            i, f = c.astype(int), c % 1
            z = (up[i] * (1 - (f * f * (3 - 2 * f))) + up[i + 1] * f * f * (3 - 2 * f)) * high
            along, across = at / other, np.full(len(at), (k + .5) / count)
            across = across + pitch[axis] * .07 * np.sin(2 * np.pi * along + wave[k % count])
            path = np.stack([across, along, z] if axis == 0 else [along, across, z], 1)
            wide = pitch[axis] * .5 * sheet['gros'][axis] * slub[k % count]
            parts.append(twisted(path, wide, wide * sheet['plat'], other * 1.4, wave[k % count]))
    return joined(*parts), pitch.max()


def parted(flat, holes, push):
    """Écarte les fils autour de trous en quinconce : `holes` par côté, `push` leur rayon."""
    moved = flat.copy()
    for i in range(-2, holes + 2):
        for j in range(-2, holes + 2):
            away = flat - [(i + .25 + .5 * (j % 2)) / holes, (j + .5) / holes]
            far = np.maximum(np.linalg.norm(away, axis=1), 1e-6)
            moved += away / far[:, None] * (push * np.exp(-(far * holes / .42) ** 2))[:, None]
    return moved


def knitted(sheet):
    n, m = sheet['colonnes'], sheet['rangs']
    w, h, parts = 1 / n, 1 / m, []
    for row in range(-2, m + 2):
        t = np.arange(-2 * 28, (n + 2) * 28 + 1) / 28 * 2 * np.pi
        x = w * t / (2 * np.pi) + w * .21 * np.sin(2 * t)
        y = (row + .5) * h - h * .98 * np.cos(t)
        z = -w * .26 * np.cos(2 * t)
        path = np.stack([x, y, z], 1)
        if 'jour' in sheet:
            path[:, :2] = parted(path[:, :2], *sheet['jour'])
        parts.append(twisted(path, w * .205, w * .17, n * 2, 0))
    p, t = joined(*parts)
    if 'relief' in sheet:
        cells, deep = sheet['relief']
        a, b = 2 * np.pi * cells * p[:, 0], 2 * np.pi * cells * p[:, 1]
        p[:, 2] += deep * .5 * np.clip(np.cos(a) * np.cos(b) * 1.5, -1, .55)
    return (p, t), max(w, h)


def picture(volume, pitch):
    """Photographie : x et y de la normale, et part de ciel visible au fond du tissu."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    # Un fond noir sous les fils : dans un jour, on ne voit que de l'ombre.
    points, tris = joined(volume, ([[-1, -1, -.1], [2, -1, -.1], [2, 2, -.1], [-1, 2, -.1]], [[0, 1, 2], [0, 2, 3]]))
    mesh = bpy.data.meshes.new('fils')
    mesh.from_pydata(points.tolist(), [], tris.tolist())
    mesh.shade_smooth()
    thing = bpy.data.objects.new('fils', mesh)
    scene.collection.objects.link(thing)
    mat = bpy.data.materials.new('relevé')
    if not mat.node_tree:
        mat.use_nodes = True
    nodes, link = mat.node_tree.nodes, mat.node_tree.links.new
    nodes.clear()
    out, light, pack, cut, half, place = (nodes.new(f'ShaderNode{kind}') for kind in ('OutputMaterial', 'Emission', 'CombineXYZ', 'SeparateXYZ', 'VectorMath', 'NewGeometry'))
    sky = nodes.new('ShaderNodeAmbientOcclusion')
    sky.samples, sky.inputs['Distance'].default_value = 16, pitch * 1.6
    half.operation = 'MULTIPLY_ADD'
    half.inputs[1].default_value = half.inputs[2].default_value = (.5, .5, .5)
    link(place.outputs['Normal'], half.inputs[0])
    link(half.outputs[0], cut.inputs[0])
    link(cut.outputs[0], pack.inputs[0])
    link(cut.outputs[1], pack.inputs[1])
    link(sky.outputs['AO'], pack.inputs[2])
    link(pack.outputs[0], light.inputs['Color'])
    link(light.outputs[0], out.inputs['Surface'])
    dark = bpy.data.materials.new('fond')
    if not dark.node_tree:
        dark.use_nodes = True
    dark.node_tree.nodes.clear()
    glow, end = dark.node_tree.nodes.new('ShaderNodeEmission'), dark.node_tree.nodes.new('ShaderNodeOutputMaterial')
    glow.inputs['Color'].default_value = (.5, .5, 0, 1)
    dark.node_tree.links.new(glow.outputs[0], end.inputs['Surface'])
    mesh.materials.append(mat)
    mesh.materials.append(dark)
    for face in mesh.polygons[-2:]:
        face.material_index = 1
    camera = bpy.data.objects.new('vue', bpy.data.cameras.new('vue'))
    camera.data.type, camera.data.ortho_scale, camera.location = 'ORTHO', 1, (.5, .5, 2)
    scene.collection.objects.link(camera)
    scene.camera, scene.render.engine = camera, 'CYCLES'
    scene.cycles.samples, scene.cycles.use_denoising, scene.cycles.max_bounces = 48, False, 0
    scene.render.resolution_x = scene.render.resolution_y = SIDE
    scene.render.image_settings.file_format, scene.render.image_settings.color_depth = 'OPEN_EXR', '32'
    with tempfile.TemporaryDirectory() as folder:
        scene.render.filepath = os.path.join(folder, 'tuile.exr')
        bpy.ops.render.render(write_still=True)
        image = bpy.data.images.load(scene.render.filepath)
        image.colorspace_settings.name = 'Non-Color'
        raw = np.empty(SIDE * SIDE * 4, np.float32)
        image.pixels.foreach_get(raw)
        bpy.data.images.remove(image)
    return raw.reshape(-1, 4)[:, :3]


def weave(name):
    """Tuile d'une armure : trois octets par pixel, première rangée en bas."""
    rng = np.random.default_rng(ALL.index(name) + 7)
    volume, pitch = woven(TISSES[name], rng) if name in TISSES else knitted(TRICOTES[name])
    seen = picture(volume, pitch)
    seen[:, :2] -= seen[:, :2].mean(0) - .5  # à plat en moyenne : de loin, le tissu ne penche pas
    shade = seen[:, 2]
    spread = np.percentile(abs(shade - shade.mean()), 98)
    seen[:, 2] = MEAN + (shade - shade.mean()) / max(spread, 1e-6) * .40
    return dict(image=np.round(np.clip(seen, 0, 1) * 255).astype(np.uint8).ravel())
