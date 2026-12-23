# Blender : la lumière d'un atelier de couture, calculée par Cycles en panorama à grande dynamique (EXR). Hautes fenêtres au nord, appliques de laiton, tentures sombres.
# Arguments : sortie.exr, aperçu.png facultatif. L'image est orientée comme three.js l'attend : son centre regarde +X.
import math, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from matieres import rgb
from forme import block

WIDTH, SAMPLES = 1024, 192
HALF, TALL, EYE = 5., 4.7, 1.25


def paint(name, tint, rough=.8, metal=0., glow=0.):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    skin = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    skin.inputs['Base Color'].default_value = (*rgb(tint), 1)
    skin.inputs['Roughness'].default_value, skin.inputs['Metallic'].default_value = rough, metal
    if glow:
        skin.inputs['Emission Color'].default_value, skin.inputs['Emission Strength'].default_value = (*rgb(tint), 1), glow
    return mat


def shell(m):
    """Les murs, le parquet, le plafond et leurs moulures."""
    wide = 2 * HALF
    block('parquet', (wide, wide, .1), m['chene'], (0, 0, -.05), .001, 1)
    block('plafond', (wide, wide, .1), m['platre'], (0, 0, TALL + .05), .001, 1)
    for s in (-1, 1):
        block('mur', (.1, wide, TALL), m['platre'], (s * (HALF + .05), 0, TALL / 2), .001, 1)
        block('mur', (wide, .1, TALL), m['platre'], (0, s * (HALF + .05), TALL / 2), .001, 1)
        for z, d in ((.12, .24), (1.05, .05), (TALL - .12, .22)):
            block('moulure', (.05, wide, d), m['platre'], (s * (HALF - .02), 0, z), .015, 2)
            block('moulure', (wide, .05, d), m['platre'], (0, s * (HALF - .02), z), .015, 2)


def window(m, side, at, width=1.25, low=.75, high=3.95):
    """Fenêtre à petits bois. `side` : mur de droite (x) ou de façade (y)."""
    def put(name, w, h, along, z, depth, thick, matter):
        size = (thick, w, h) if side == 'x' else (w, thick, h)
        spot = (HALF - depth, along, z) if side == 'x' else (along, -HALF + depth, z)
        block(name, size, matter, spot, .004, 1)
    mid, tall = (low + high) / 2, high - low
    put('LGT_Fenetre', width, tall, at, mid, .02, .01, m['jour'])
    for k in (-1, 0, 1):
        put('montant', .07 if k else .05, tall + .1, at + k * width / 2, mid, .06, .06, m['laque'])
    for k in range(5):
        put('traverse', width, .05, at, low + tall * k / 4, .06, .05, m['laque'])
    for k in (-1, 1):  # tentures : le noir qui dessine les reflets
        for i in range(4):
            put('tenture', .1, TALL - .35, at + k * (width / 2 + .12 + i * .085), TALL / 2 - .1, .16 + .05 * (i % 2), .12, m['velours'])


def furnish(m):
    """Rayonnage de rouleaux, miroir, appliques et rampes : des reflets variés, jamais un studio vide."""
    for i in range(4):
        block('etagere', (.4, 5.6, .05), m['noyer'], (-HALF + .22, -.4, .7 + i * .72), .006, 1)
    rolls = [m[k] for k in ('ivoire', 'rouge', 'velours', 'laiton', 'bleu', 'ivoire', 'rose')]
    for i in range(3):
        for k in range(17):
            block('rouleau', (.34, .24, .3 + .14 * ((k * 5 + i * 3) % 4) / 3), rolls[(k * 3 + i * 2) % 7], (-HALF + .24, -3.05 + k * .33, .9 + i * .72), .07, 4)
    block('miroir', (1.5, .03, 2.7), m['miroir'], (-1.1, HALF - .06, 1.6), .004, 1)
    block('cadre', (1.66, .02, 2.86), m['laiton'], (-1.1, HALF - .035, 1.6), .004, 1)
    for x in (-3.3, .9, 3.2):
        block('LGT_Applique', (.16, .1, .42), m['lampe'], (x, HALF - .14, 2.25), .04, 3)
        block('platine', (.1, .05, .7), m['laiton'], (x, HALF - .05, 2.1), .01, 2)
    for x in (-1.5, 1.5):
        block('LGT_Rampe', (.26, 5.2, .04), m['rampe'], (x, 0, TALL - .28), .01, 1)
        block('carter', (.34, 5.3, .06), m['laque'], (x, 0, TALL - .22), .01, 1)
    block('table', (2.6, 1.1, .08), m['noyer'], (-2.4, -3.3, .9), .01, 2)
    block('toile', (1.3, .9, .02), m['ivoire'], (-2.2, -3.25, .95), .01, 2)


def main(out, preview=None):
    start = time.time()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    from fabrique import graphics
    scene = bpy.context.scene
    print('lumière : calcul sur', graphics(scene))
    m = dict(platre=paint('platre', '#d2cabd', .9), chene=paint('chene', '#74604c', .4), noyer=paint('noyer', '#4a2a17', .4), laque=paint('laque', '#171a18', .35), velours=paint('velours', '#0b3a2b', .9),
             laiton=paint('laiton', '#d8a24a', .25, 1.), miroir=paint('miroir', '#f2f4f2', .02, 1.), ivoire=paint('ivoire', '#efe4d0'), rouge=paint('rouge', '#a50f24'), bleu=paint('bleu', '#22325e'), rose=paint('rose', '#e59bac'),
             jour=paint('jour', '#eaf2ff', glow=17.), lampe=paint('lampe', '#ffcf8f', glow=26.), rampe=paint('rampe', '#fff4e4', glow=6.))
    shell(m)
    for at in (-3.3, -.9, 1.5):
        window(m, 'x', at)
    for at in (3.2, .8):
        window(m, 'y', at)
    furnish(m)
    lens = bpy.data.cameras.new('CAM_Panorama')
    lens.type, lens.panorama_type = 'PANO', 'EQUIRECTANGULAR'
    eye = bpy.data.objects.new('CAM_Panorama', lens)
    eye.location, eye.rotation_euler = (0, 0, EYE), (math.pi / 2, 0, -math.pi / 2)
    scene.collection.objects.link(eye)
    scene.camera = eye
    scene.render.resolution_x, scene.render.resolution_y = WIDTH, WIDTH // 2
    scene.cycles.samples, scene.cycles.use_denoising, scene.cycles.max_bounces = SAMPLES, True, 6
    bpy.ops.render.render()
    shot, picture = bpy.data.images['Render Result'], scene.render.image_settings
    picture.file_format, picture.color_mode, picture.color_depth, picture.exr_codec = 'OPEN_EXR', 'RGB', '16', 'DWAA'
    shot.save_render(out, scene=scene)
    if preview:
        picture.file_format, picture.color_depth = 'PNG', '8'
        shot.save_render(preview, scene=scene)
    print(f'lumière : {os.path.getsize(out) / 1e3:.0f} Ko en {time.time() - start:.0f} s')


main(*sys.argv[sys.argv.index('--') + 1:])
