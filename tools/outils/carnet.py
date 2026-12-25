# Blender : le carnet de créations. Un cahier d'atelier ouvert, cousu au fil garance, avec ses outils autour ; puis une page qu'on tourne, posée en images clés et relevée avec ses ombres.
# Lancé par `node scripts/outils.mjs carnet`. Arguments : dossier de sortie, dossier de travail, police (inutile ici), dossier de vues ou « - », puis « images » ou « geste » pour n'en refaire qu'une moitié.
import json, math, os, shutil, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from mathutils import Matrix, Vector
from fabrique import graphics
from forme import TAU, moved, spin, spline, sweep
from gestes import RATE, curve
from matieres import Weaver, library, rgb
from petits import chalks, needles, shears, spools, tape

# Cotes en mètres. Le pli du cahier est à l'origine, x vers la droite, y vers le haut de la page, z vers l'œil.
WIDE, TALL = .21, .276          # une page
HUMP, LOW = .0118, .0072        # bosse près du pli, et bord des pages
EYE = 1.6                       # hauteur de l'œil
FRAME = (.753, .36)             # ce que voit l'image, au ras de la page
PICTURE = (2400, 1147)
LEAF = (900, 1800)              # la page seule des téléphones, en pixels
STRIPS, FRAMES, LAPSE = 20, 28, .92  # bandes d'une page, images relevées, durée du geste en secondes
SHADE = (720, 344)              # rendus d'où viennent les ombres
FLOOR = 48                      # colonnes où se lit l'ombre portée sur les deux pages


def rise(x):
    """Hauteur du papier à `x` mètres du pli : il plonge dans la couture, bombe, puis redescend vers son bord."""
    t = np.clip(np.asarray(x, float) / WIDE, 0, 1.06)
    dive = 1 - np.exp(-(t / .06) ** 1.05)
    return .0012 + dive * (LOW + (HUMP - LOW) * np.cos(np.clip(t, 0, 1) * math.pi / 2) ** 1.4)


def sheet(name, xs, zs, tall, matter, rows=2, shift=0.):
    """Une feuille tendue le long d'un profil."""
    ys = np.linspace(-tall / 2, tall / 2, rows)
    verts = [(x, y + shift, z) for x, z in zip(xs, zs) for y in ys]
    faces = [(i * rows + j, (i + 1) * rows + j, (i + 1) * rows + j + 1, i * rows + j + 1) for i in range(len(xs) - 1) for j in range(rows - 1)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(matter)
    mesh.shade_smooth()
    o = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(o)
    return o


def surface(name, colour, rough, build=None, sheen=0.):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    skin = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    skin.inputs['Base Color'].default_value = (*rgb(colour), 1)
    skin.inputs['Roughness'].default_value = rough
    skin.inputs['Sheen Weight'].default_value = sheen
    if build:
        build(Weaver(mat.node_tree), skin, mat.node_tree)
    return mat


def paper():
    """Papier à patron : crème, fibreux, semé de petites croix tous les deux centimètres."""
    def build(w, skin, tree):
        at = w.node('ShaderNodeNewGeometry')
        split = w.node('ShaderNodeSeparateXYZ', [at])
        x, y = split, split.node.outputs[1]
        near = lambda v: w.math('ABSOLUTE', w.math('SUBTRACT', w.math('FRACT', w.math('ADD', w.math('DIVIDE', v, .02), 100.5)), .5))
        dx, dy = near(x), near(y)
        thin, arm = .0065, .075
        bar = lambda a, b: w.math('MULTIPLY', w.math('LESS_THAN', a, thin), w.math('LESS_THAN', b, arm))
        cross = w.math('MAXIMUM', bar(dx, dy), bar(dy, dx))
        fibre = w.node('ShaderNodeTexNoise', {'Vector': at, 'Scale': 900., 'Detail': 5., 'Roughness': .62})
        cloud = w.node('ShaderNodeTexNoise', {'Vector': at, 'Scale': 26., 'Detail': 3., 'Roughness': .5})
        tone = w.mix(w.math('MULTIPLY', w.math('SUBTRACT', cloud, .35), .5), '#fbf7f0', '#f3ebe0')
        inked = w.mix(w.math('MULTIPLY', cross, .3), tone, '#7f8fa6')
        tree.links.new(inked, skin.inputs['Base Color'])
        tree.links.new(w.node('ShaderNodeBump', {'Strength': .16, 'Distance': .00012, 'Height': fibre}), skin.inputs['Normal'])
    return surface('papier', '#f8f3ea', .92, build)


def wool():
    """Le drap garance de la table : un feutre dense, à peine irrégulier."""
    def build(w, skin, tree):
        at = w.node('ShaderNodeNewGeometry')
        nap = w.node('ShaderNodeTexNoise', {'Vector': at, 'Scale': 620., 'Detail': 8., 'Roughness': .78})
        drift = w.node('ShaderNodeTexNoise', {'Vector': at, 'Scale': 14., 'Detail': 4., 'Roughness': .55})
        tree.links.new(w.mix(drift, '#5e0610', '#860b19'), skin.inputs['Base Color'])
        tree.links.new(w.node('ShaderNodeBump', {'Strength': .9, 'Distance': .0016, 'Height': nap}), skin.inputs['Normal'])
    return surface('drap', '#83091a', .95, build, .35)


def linen(colour):
    """La toile de la couverture : deux fils croisés, au demi-millimètre."""
    def build(w, skin, tree):
        split = w.node('ShaderNodeSeparateXYZ', [w.node('ShaderNodeNewGeometry')])
        wave = lambda v, turn: w.math('ADD', w.math('MULTIPLY', w.math('SINE', w.math('ADD', w.math('MULTIPLY', v, TAU / .0009), turn)), .5), .5)
        weave = w.math('MULTIPLY', wave(split, 0.), wave(split.node.outputs[1], 1.2))
        tree.links.new(w.mix(w.math('MULTIPLY', weave, .22), colour, '#ffffff'), skin.inputs['Base Color'])
        tree.links.new(w.node('ShaderNodeBump', {'Strength': .5, 'Distance': .0003, 'Height': weave}), skin.inputs['Normal'])
    return surface('toile', colour, .85, build, .2)


def notebook(m, tall, both=True):
    """Le cahier ouvert : couverture de toile, cahiers empilés en éventail, et couture au fil garance dans le pli."""
    made = []
    for s in ((-1, 1) if both else (1,)):
        board = sheet('couverture', [s * x for x in (0, .006, WIDE + .0052)], [.0004, .0009, .0009], tall + .0105, m['toile'])
        board.modifiers.new('epaisseur', 'SOLIDIFY').thickness = .0022
        made.append(board)
        # Les feuilles du dessous dépassent un peu : le bord d'un cahier ouvert est en biseau.
        for k in range(9, -1, -1):
            xs = np.concatenate([np.linspace(0, .03, 22), np.linspace(.034, WIDE + .00034 * k, 30)])
            down = (LOW - .0012) * k / 10 * np.clip(xs / .02, 0, 1)
            jitter = .00016 * math.sin(k * 2.3 + s)
            made.append(sheet('feuille', s * xs, rise(xs) - down, tall - .0002 * (k % 3), m['papier'], shift=jitter))
    thread, top = m['fil'], tall / 2
    holes = np.linspace(-top + .022, top - .022, 7)
    for a, b in zip(holes[::2], holes[1::2]):
        line = [(0, a, -.0006), (0, a + .0009, .0021), *[(.00012 * math.sin(k * 2.1), a + (b - a) * k / 8, .00265) for k in range(1, 8)], (0, b - .0009, .0021), (0, b, -.0006)]
        made.append(sweep('point', spline(line, 5), lambda t: (.00062, .00058), thread, tile=(.004, .008)))
    return made


def tail(m):
    """Le fil sort de la couture, passe par-dessus le cahier et court jusqu'à sa bobine."""
    y = TALL / 2
    path = [(0, y - .022, .0022), (-.002, y - .008, .0035), (-.006, y + .006, .0042), (-.03, y + .0165, .0012), (-.09, y + .012, .0008), (-.15, y + .021, .0008), (-.205, y + .013, .0008), (-.238, y - .004, .0008), (-.25, y - .034, .002), (-.2535, y - .054, .012), (-.2545, y - .066, .0265)]
    return sweep('fil_libre', spline(path, 14), lambda t: (.00055, .00055), m['fil'], tile=(.004, .008))


def laid(objects, scale, turn, at):
    """Pose un groupe d'outils sur le drap : mis à l'échelle, tourné, puis descendu jusqu'à toucher."""
    frame = turn @ Matrix.Scale(scale, 4)
    low = min((frame @ v.co).z for o in objects for v in o.data.vertices)
    for o in objects:
        o.matrix_world = Matrix.Translation((*at, -low)) @ frame
    return objects


def tools(m):
    """Ce qu'une main a laissé autour du cahier."""
    flat, on_side = spin('X', 90).to_4x4(), spin('Y', 90).to_4x4()
    turn = lambda a: spin('Z', a).to_4x4()
    blades = shears(m)
    for o, a in zip(blades[:2], (-7, 7)):  # entrouverts
        moved(o, (0, 0, 0), spin('Y', a))
    laid(blades, .25, turn(-162) @ flat, (.302, .052))
    laid(spools(m), .036, turn(-14) @ on_side, (-.262, .062))
    laid(tape(m), .056, turn(38), (-.292, -.104))
    white, pink = chalks(m)
    laid([white], .1, turn(24), (.268, -.112))
    laid([pink], .085, turn(-51), (.288, -.139))
    needle, head, pin = needles(m)
    laid([needle], .052, turn(63) @ on_side, (-.29, .001))
    for k, (x, y, a) in enumerate(((.335, -.07, 31), (.318, -.092, 74), (.352, -.115, 118))):
        pair = [head, pin] if not k else [o.copy() for o in (head, pin)]
        for o in pair:
            if k:
                bpy.context.scene.collection.objects.link(o)
        laid(pair, .034, turn(a) @ on_side, (x, y))


def swatches(m):
    """Deux échantillons coupés aux ciseaux à cranter, l'un sur l'autre."""
    for name, colour, side, at, turn, lift in (('nuit', '#1a1f3c', .062, (-.318, -.006), 14, 0), ('perle', '#e9dfd2', .05, (-.336, .016), -9, .0034)):
        n, teeth = 26, 17
        rim = lambda u: .0016 * (2 * abs((u * teeth) % 1 - .5) - .5)
        grid = [((u - .5) * side * (1 + 2 * rim(v) / side) if i in (0, n) else (u - .5) * side, (v - .5) * side * (1 + 2 * rim(u) / side) if j in (0, n) else (v - .5) * side) for i, u in enumerate(np.linspace(0, 1, n + 1)) for j, v in enumerate(np.linspace(0, 1, n + 1))]
        verts = [(x, y, lift + .0006 + .0014 * (abs(x * y) / (side * side / 4)) ** 1.5 + .0004 * math.sin(x * 190 + y * 80)) for x, y in grid]
        mesh = bpy.data.meshes.new('echantillon')
        mesh.from_pydata(verts, [], [(i * (n + 1) + j, (i + 1) * (n + 1) + j, (i + 1) * (n + 1) + j + 1, i * (n + 1) + j + 1) for i in range(n) for j in range(n)])
        mesh.materials.append(linen(colour))
        mesh.shade_smooth()
        o = bpy.data.objects.new('echantillon', mesh)
        o.matrix_world = Matrix.Translation((*at, 0)) @ spin('Z', turn).to_4x4()
        bpy.context.scene.collection.objects.link(o)


def lights():
    """Une grande fenêtre en haut à gauche, un renvoi clair en face, et l'ambiance de la pièce."""
    scene = bpy.context.scene
    for name, at, size, power, tint in (('LGT_Key', (-.8, .66, .8), .5, 6.6, (1, .965, .92)), ('LGT_Fill', (.9, -.5, 1.1), 1.1, 1.9, (.93, .95, 1)), ('LGT_Top', (0, .1, 1.9), 1.4, 2.2, (1, 1, 1))):
        lamp = bpy.data.lights.new(name, 'AREA')
        lamp.size, lamp.energy, lamp.color = size, power, tint
        o = bpy.data.objects.new(name, lamp)
        o.location = at
        o.rotation_euler = (-Vector(at)).to_track_quat('-Z', 'Y').to_euler()
        scene.collection.objects.link(o)
    scene.world = bpy.data.worlds.new('piece')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.36, .34, .335, 1)
    scene.view_settings.view_transform, scene.view_settings.exposure = 'Standard', .38


def eye(at, wide):
    lens = bpy.data.cameras.new('CAM_Carnet')
    lens.sensor_fit, lens.sensor_width = 'HORIZONTAL', 36
    lens.lens = 36 * (EYE - LOW) / wide
    o = bpy.data.objects.new('CAM_Carnet', lens)
    o.location = (*at, EYE)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.scene.camera = o


def shoot(path, size, samples):
    scene = bpy.context.scene
    scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = *size, 100
    scene.cycles.samples, scene.cycles.use_denoising = samples, True
    webp = path.endswith('.webp')
    scene.render.image_settings.file_format = 'WEBP' if webp else 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.image_settings.quality = 82
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def seen(p, at=(0, 0)):
    """Un point du cahier tel que l'œil le voit : en largeurs et en hauteurs de page, depuis le pli."""
    k = (EYE - LOW) / (EYE - p[2])
    return at[0] + (p[0] - at[0]) * k, at[1] + (p[1] - at[1]) * k


# --- La page qu'on tourne. Des clés d'angle à cinq endroits de la feuille, du pli au bord : la main lève le coin, la feuille se cambre, retombe et s'étale sur l'air.
TIMES = (0, .11, .24, .39, .54, .68, .8, .92)
KEYS = {0: (0, 1, 14, 62, 118, 158, 175, 180), .25: (0, 6, 36, 88, 128, 157, 174, 180), .5: (0, 19, 64, 108, 134, 154, 171, 180), .75: (0, 40, 88, 120, 134, 147, 165, 180), 1: (0, 58, 101, 122, 128, 139, 158, 180)}
LAG = .05  # le haut de la page suit le coin que la main tient


def turning():
    """Profil de la page à chaque image : ses deux bords, bas puis haut. @returns [images, 2, bandes + 1, 3]"""
    lines = {s: curve(f'page_{s}', list(zip(TIMES, keys)))[0] for s, keys in KEYS.items()}
    n = STRIPS * 4  # la feuille se courbe plus finement que ses bandes
    mid, step = (np.arange(n) + .5) / n, WIDE / n
    rest = np.diff(rise(np.linspace(0, WIDE, n + 1))) / step
    slope = np.degrees(np.arctan(rest))

    def edge(t):
        t = min(max(t, 0), LAPSE)
        angle = np.interp(mid, list(lines), [line.evaluate(t * RATE) for line in lines.values()])
        k = angle / 180
        # Posée, la page épouse celle qu'elle recouvre ; en vol, elle est à elle-même.
        a = np.radians(angle + slope * (1 - k) - slope * k)
        x = np.concatenate([[0], np.cumsum(np.cos(a) * step)])
        z = np.concatenate([[0], np.cumsum(np.sin(a) * step)]) + rise(0) + .0004
        return x, np.maximum(z, rise(np.abs(x)) + .0003)

    out = []
    for i in range(FRAMES + 1):
        t = i / FRAMES * (LAPSE + LAG)
        out.append([np.stack([x, np.full(n + 1, y), z], 1) for (x, z), y in ((edge(t), -TALL / 2), (edge(t - LAG), TALL / 2))])
    return np.array(out)


def pixels(path):
    image = bpy.data.images.load(path)
    w, h = image.size
    flat = np.empty(w * h * 4, 'f')
    image.pixels.foreach_get(flat)
    bpy.data.images.remove(image)
    return flat.reshape(h, w, 4)[..., :3].mean(2)


def sampled(light, x, y):
    """Clarté de l'image à un point vu, moyennée sur quelques pixels. Les croix du papier s'y noient."""
    h, w = light.shape
    u, v = int((x / FRAME[0] + .5) * w), int((y / FRAME[1] + .5) * h)
    patch = light[max(0, v - 2):v + 3, max(0, u - 2):u + 3]
    return float(np.percentile(patch, 70)) if patch.size else 1.


def gesture(m, work, views=None):
    """Rend la page à chaque image et relève ce que le site rejouera : ses bandes, leur clarté, et l'ombre qu'elle porte."""
    poses, rows = turning(), 9
    shoot(f'{work}/repos.png', SHADE, 48)
    base = pixels(f'{work}/repos.png')
    plain = np.percentile([sampled(base, WIDE * u, 0) for u in np.linspace(.35, .85, 12)], 60)
    heights = np.linspace(-.42, .42, rows)
    spread = [(k + .5) / FLOOR * 2 - 1 for k in range(FLOOR)]
    record = []
    for i, (low, high) in enumerate(poses):
        ruled = [low + (high - low) * r for r in np.linspace(0, 1, rows)]
        verts, n = np.concatenate(ruled), len(low)
        faces = [(r * n + c, r * n + c + 1, (r + 1) * n + c + 1, (r + 1) * n + c) for r in range(rows - 1) for c in range(n - 1)]
        mesh = bpy.data.meshes.new('page')
        mesh.from_pydata([tuple(v) for v in verts], [], faces)
        mesh.materials.append(m['papier'])
        mesh.shade_smooth()
        page = bpy.data.objects.new('page', mesh)
        bpy.context.scene.collection.objects.link(page)
        shoot(f'{work}/page.png', SHADE, 32)
        light = pixels(f'{work}/page.png')
        if views and i % 4 == 2:
            shutil.copyfile(f'{work}/page.png', f'{views}/tourne-{i:02}.png')
        bpy.data.objects.remove(page)
        cuts = np.arange(0, STRIPS + 1) * 4
        ends = [[seen(p) for p in line[cuts]] for line in (low, high)]
        middle = [[((ends[0][k][a] + ends[0][k + 1][a]) / 2, (ends[1][k][a] + ends[1][k + 1][a]) / 2) for a in (0, 1)] for k in range(STRIPS)]
        shade = [np.mean([sampled(light, mx[0] + (mx[1] - mx[0]) * r, my[0] + (my[1] - my[0]) * r) for r in (.2, .35, .5, .65, .8)]) / plain for mx, my in middle]
        xs = [p[0] for line in ends for p in line]
        ground = []
        for u in spread:
            hidden = min(xs) - .002 < u * WIDE < max(xs) + .002
            own = np.mean([sampled(light, u * WIDE, h * TALL) for h in heights]) / np.mean([sampled(base, u * WIDE, h * TALL) for h in heights])
            ground.append(None if hidden else min(1., own))
        # Sous la page, l'ombre se prolonge de proche en proche : la page la couvre, mais ses bords la laissent voir.
        known = [(k, v) for k, v in enumerate(ground) if v is not None]
        ground = np.interp(range(FLOOR), *zip(*known)) if known else np.ones(FLOOR)
        record.append({'bas': [[round(x / WIDE, 4), round(y / TALL, 4)] for x, y in ends[0]], 'haut': [[round(x / WIDE, 4), round(y / TALL, 4)] for x, y in ends[1]], 'clair': [round(min(1.15, v), 3) for v in shade], 'sol': [round(float(v), 3) for v in ground]})
    return record


def clean():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    print('outils : calcul sur', graphics(bpy.context.scene))


def matters(work):
    m = library(work)
    return {**m, 'papier': paper(), 'drap': wool(), 'toile': linen('#2a1620')}


def main(out, work, _font, views='-', part=None):
    start, views = time.time(), None if views == '-' else views
    clean()
    m = matters(work)
    table = sheet('drap', np.linspace(-.8, .8, 3), np.zeros(3), 1.2, m['drap'])
    notebook(m, TALL)
    tail(m)
    tools(m)
    swatches(m)
    lights()
    eye((0, 0), FRAME[0])
    print(f'outils : cahier façonné à {time.time() - start:.0f} s')
    if part != 'images':
        record = gesture(m, work, views)
        with open(f'{out}/tourne.json', 'w', encoding='utf-8') as f:
            json.dump({'duree': LAPSE + LAG, 'bandes': STRIPS, 'images': record}, f, separators=(',', ':'))
        print(f'outils : page tournée relevée à {time.time() - start:.0f} s, {os.path.getsize(f"{out}/tourne.json") / 1e3:.0f} Ko')
    if part == 'geste':
        return
    shoot(f'{out}/carnet.webp', PICTURE, 160)
    print(f'outils : cahier rendu à {time.time() - start:.0f} s, {os.path.getsize(f"{out}/carnet.webp") / 1e3:.0f} Ko')
    # Les téléphones n'ont la place que d'une page : elle est plus haute, et touche les bords de l'écran.
    for o in [o for o in bpy.data.objects if o.type == 'MESH' and o is not table]:
        bpy.data.objects.remove(o)
    notebook(m, WIDE * LEAF[1] / LEAF[0] * 1.02)
    bpy.data.objects.remove(bpy.context.scene.camera)
    eye((WIDE / 2 - .0015, 0), WIDE - .001)
    shoot(f'{out}/feuille.webp', LEAF, 96)
    print(f'outils : page seule rendue à {time.time() - start:.0f} s, {os.path.getsize(f"{out}/feuille.webp") / 1e3:.0f} Ko')


if __name__ == '__main__':
    main(*sys.argv[sys.argv.index('--') + 1:])
