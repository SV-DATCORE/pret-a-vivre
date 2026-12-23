# Matières de l'atelier : décrites par des nœuds, cuites en textures qui se répètent sans raccord, puis données aux outils.
import math
import os
import bpy

SIZE = 1024
TAU = 2 * math.pi


class Weaver:
    """Petit atelier de nœuds : chaque appel pose un nœud et rend sa sortie."""

    def __init__(self, tree):
        self.tree = tree

    def node(self, kind, inputs=(), out=0, **options):
        n = self.tree.nodes.new(kind)
        for key, value in options.items():
            setattr(n, key, value)
        for key, value in (inputs.items() if isinstance(inputs, dict) else enumerate(inputs)):
            if isinstance(value, bpy.types.NodeSocket):
                self.tree.links.new(value, n.inputs[key])
            elif value is not None:
                n.inputs[key].default_value = value
        return n.outputs[out]

    def math(self, op, *values):
        return self.node('ShaderNodeMath', values, operation=op)

    def noise(self, across, along, detail=4., rough=.55, seed=0., stretch=0.):
        """Bruit en quatre dimensions, enroulé sur un tore : ses bords se raccordent exactement."""
        uv = self.node('ShaderNodeSeparateXYZ', [self.node('ShaderNodeTexCoord', out=2)])
        u, v = self.math('MULTIPLY', uv, TAU), self.math('MULTIPLY', uv.node.outputs[1], TAU)
        ru, rv = across / TAU, along / TAU
        x = self.math('ADD', self.math('MULTIPLY', self.math('COSINE', u), ru), seed)
        y, z = self.math('MULTIPLY', self.math('SINE', u), ru), self.math('MULTIPLY', self.math('COSINE', v), rv)
        w = self.math('ADD', self.math('MULTIPLY', self.math('SINE', v), rv), seed * 1.7)
        vector = self.node('ShaderNodeCombineXYZ', [x, y, z])
        return self.node('ShaderNodeTexNoise', {'Vector': vector, 'W': w, 'Scale': 1., 'Detail': detail, 'Roughness': rough, 'Distortion': stretch}, noise_dimensions='4D')

    def coord(self, axis):
        return self.node('ShaderNodeSeparateXYZ', [self.node('ShaderNodeTexCoord', out=2)], out=axis)

    def ramp(self, value, *stops, mode='LINEAR'):
        out = self.node('ShaderNodeValToRGB', [value])
        r = out.node.color_ramp
        r.interpolation = mode
        while len(r.elements) < len(stops):
            r.elements.new(.5)
        for e, (at, c) in zip(r.elements, sorted(stops)):
            e.position, e.color = at, (*rgb(c), 1) if isinstance(c, str) else (c, c, c, 1)
        return out

    def mix(self, k, a, b, blend='MIX'):
        n = self.node('ShaderNodeMix', data_type='RGBA', blend_type=blend, out=2)
        for key, value in zip((0, 6, 7), (k, a, b)):
            if isinstance(value, bpy.types.NodeSocket):
                self.tree.links.new(value, n.node.inputs[key])
            else:
                n.node.inputs[key].default_value = (*rgb(value), 1) if isinstance(value, str) else value if isinstance(value, (int, float)) and key == 0 else (value, value, value, 1)
        return n

    def level(self, value, low, high, floor=0., top=1.):
        return self.node('ShaderNodeMapRange', [value, low, high, floor, top], clamp=True)


def rgb(hexa):
    """Couleur « #rrggbb » en lumière linéaire, comme l'attendent les nœuds."""
    s = [int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in s)


# Chaque recette rend couleur, rugosité, relief et force du relief. U suit le fil du bois ou du métal.
def wood(w):
    """Bois de fil : des cernes presque parallèles, qui ondulent et se resserrent."""
    drift = w.math('ADD', w.math('MULTIPLY', w.noise(.9, 2.2, 3, .5, 3.1), 5.), w.math('MULTIPLY', w.noise(2.4, 9, 3, .5, 8), 1.1))
    rings = w.math('FRACT', w.math('ADD', w.math('MULTIPLY', w.coord(1), 11), drift))
    band = w.math('MULTIPLY', w.level(rings, 0, .8), w.level(rings, 1, .88))
    fibre = w.noise(5, 260, 4, .7, 1.3)
    pores = w.level(w.noise(16, 330, 2, .5, 5.2), .60, .72)
    tone = w.mix(w.math('MULTIPLY', band, .62), '#f3dfc2', '#c39a6b')
    tone = w.mix(w.level(fibre, .3, .75, 0, .5), tone, '#cfa77a')
    tone = w.mix(w.math('MULTIPLY', pores, .5), tone, '#7a5230')
    tone = w.mix(w.level(w.noise(1, 3, 3, .5, 12), .35, .7, 0, .28), tone, '#fbecd2')
    rough = w.math('ADD', w.level(fibre, .2, .8, .34, .52), w.math('MULTIPLY', pores, .2))
    relief = w.math('SUBTRACT', w.math('MULTIPLY', fibre, .35), w.math('ADD', pores, w.math('MULTIPLY', band, .12)))
    return tone, rough, relief, .22


def metal(w):
    brushed = w.noise(4, 420, 5, .75, 2.4)
    scratch = w.level(w.noise(9, 150, 2, .5, 7.7, .4), .66, .71)
    stain = w.noise(5, 5, 5, .6, 9.4)
    tone = w.mix(w.level(stain, .35, .75, 0, .5), '#ffffff', '#cfc6b6')
    rough = w.math('ADD', w.level(stain, .25, .8, .15, .34), w.math('ADD', w.level(brushed, .3, .75, -.03, .07), w.math('MULTIPLY', scratch, .16)))
    return tone, rough, w.math('SUBTRACT', w.math('MULTIPLY', brushed, .5), w.math('MULTIPLY', scratch, .7)), .05


def enamel(w):
    """Laque cuite au four : léger peau d'orange, poussière et micro-rayures."""
    peel, dust = w.noise(46, 46, 2, .4, 4.4), w.level(w.noise(240, 240, 2, .5, 6), .69, .74)
    stain = w.noise(4, 4, 5, .6, 2.2)
    tone = w.mix(w.level(stain, .4, .8, 0, .35), '#ffffff', '#c3c6c2')
    return tone, w.math('ADD', w.level(stain, .3, .75, .09, .24), w.math('MULTIPLY', dust, .2)), w.math('ADD', peel, w.math('MULTIPLY', dust, .3)), .07


def velvet(w):
    pile, crush = w.noise(300, 300, 3, .7, 3.3), w.noise(5, 7, 5, .62, 6.1, .6)
    tone = w.mix(w.level(crush, .3, .72), '#b4b4b4', '#ffffff')
    tone = w.mix(w.level(pile, .3, .7, 0, .5), tone, '#9c9c9c')
    return tone, w.level(crush, .3, .7, .95, .72), w.math('ADD', w.math('MULTIPLY', pile, .8), crush), .5


def thread(w):
    """Fil enroulé : spires serrées, chacune torsadée."""
    u, v = w.coord(0), w.coord(1)
    wander = w.math('MULTIPLY', w.math('SUBTRACT', w.noise(3, 3, 2, .5, 1), .5), .1)
    turn = w.math('FRACT', w.math('ADD', w.math('MULTIPLY', v, 18), wander))
    across = w.math('SUBTRACT', w.math('MULTIPLY', turn, 2), 1)
    bulge = w.math('SQRT', w.math('MAXIMUM', w.math('SUBTRACT', 1, w.math('MULTIPLY', across, across)), .001))
    twist = w.math('SINE', w.math('MULTIPLY', w.math('ADD', w.math('MULTIPLY', u, 34), w.math('MULTIPLY', turn, 1.1)), TAU))
    fuzz = w.noise(120, 420, 3, .7, 8)
    relief = w.math('ADD', bulge, w.math('ADD', w.math('MULTIPLY', twist, .13), w.math('MULTIPLY', fuzz, .2)))
    tone = w.mix(w.level(bulge, .15, .9), '#707070', '#ffffff')
    tone = w.mix(w.level(twist, -1, 1, .22, 0), tone, '#8f8f8f')
    return tone, w.level(fuzz, .3, .7, .48, .68), relief, .85


def cloth(w):
    """Toile de coton : une armure unie, fil dessus, fil dessous."""
    u, v = w.math('MULTIPLY', w.coord(0), 64), w.math('MULTIPLY', w.coord(1), 64)
    lift = w.math('MULTIPLY', w.math('SINE', w.math('MULTIPLY', u, math.pi)), w.math('SINE', w.math('MULTIPLY', v, math.pi)))
    warp = w.math('ABSOLUTE', w.math('SINE', w.math('MULTIPLY', u, math.pi)))
    weft = w.math('ABSOLUTE', w.math('SINE', w.math('MULTIPLY', v, math.pi)))
    over = w.level(lift, -.2, .2)
    relief = w.math('ADD', w.math('MULTIPLY', warp, over), w.math('MULTIPLY', weft, w.math('SUBTRACT', 1, over)))
    slub = w.noise(6, 60, 4, .6, 4)
    tone = w.mix(w.level(relief, .1, .9), '#a9a9a9', '#ffffff')
    return w.mix(w.level(slub, .4, .75, 0, .35), tone, '#cfcfcf'), .86, relief, .6


def thimble(w):
    """Coque du dé : alvéoles en quinconce, puis une frise gravée au bord. V va du sommet au bord."""
    u, v = w.coord(0), w.coord(1)
    row = w.math('MULTIPLY', v, 26)
    shift = w.math('MULTIPLY', w.math('MODULO', w.math('FLOOR', row), 2), .5)
    x = w.math('SUBTRACT', w.math('FRACT', w.math('ADD', w.math('MULTIPLY', u, 34), shift)), .5)
    y = w.math('SUBTRACT', w.math('FRACT', row), .5)
    d = w.math('SQRT', w.math('ADD', w.math('MULTIPLY', x, x), w.math('MULTIPLY', y, y)))
    pit = w.math('MULTIPLY', w.level(d, .42, .1), w.math('MULTIPLY', w.level(v, .7, .69), w.level(v, .04, .05)))
    leaf = w.math('ABSOLUTE', w.math('SINE', w.math('ADD', w.math('MULTIPLY', u, 24 * math.pi), w.math('MULTIPLY', v, 60))))
    band = w.math('MULTIPLY', w.level(v, .75, .755), w.level(v, .855, .85))
    line = w.math('MULTIPLY', w.level(leaf, .35, .2), band)
    tone, rough, relief, force = metal(w)
    hollow = w.math('MAXIMUM', pit, line)
    return w.mix(w.math('MULTIPLY', hollow, .45), tone, '#6f6a62'), w.math('ADD', rough, w.math('MULTIPLY', hollow, .12)), w.math('SUBTRACT', w.math('MULTIPLY', relief, .05), hollow), .9


def tape(w):
    """Mètre de couturière : une division par carreau, chiffrée par sa longueur de trait."""
    u, v = w.coord(0), w.coord(1)
    side = w.math('MINIMUM', v, w.math('SUBTRACT', 1, v))
    near = lambda n, wide: w.level(w.math('ABSOLUTE', w.math('SUBTRACT', w.math('FRACT', w.math('ADD', w.math('MULTIPLY', u, n), .5)), .5)), wide * 1.4, wide)
    marks = w.math('MAXIMUM', w.math('MULTIPLY', near(10, .07), w.level(side, .16, .15)), w.math('MULTIPLY', near(2, .02), w.level(side, .32, .31)))
    edge = w.level(side, .035, .03)
    weave = cloth(w)
    tone = w.mix(w.math('MAXIMUM', marks, edge), '#efe0c2', '#5b1c16')
    return tone, .55, weave[2], .12


RECIPES = {'de': thimble, 'metre': tape, 'bois': wood, 'metal': metal, 'email': enamel, 'velours': velvet, 'fil': thread}


def baked(name, folder):
    """Cuit une recette sur un carreau et rend ses trois images : couleur, rugosité et métal, relief. Un carreau déjà cuit est repris."""
    paths = {key: f'{folder}/{name}_{key}.png' for key in ('couleur', 'orm', 'relief')}
    if all(os.path.exists(p) for p in paths.values()):
        ready = {key: bpy.data.images.load(p) for key, p in paths.items()}
        ready['orm'].colorspace_settings.name = ready['relief'].colorspace_settings.name = 'Non-Color'
        return ready
    mat = bpy.data.materials.new(f'recette_{name}')
    mat.use_nodes = True
    tree = mat.node_tree
    tree.nodes.clear()
    w = Weaver(tree)
    color, rough, height, force = RECIPES[name](w)
    out = tree.nodes.new('ShaderNodeOutputMaterial')
    glow = tree.nodes.new('ShaderNodeEmission')
    orm = w.node('ShaderNodeCombineColor', [1., rough, 1. if name in ('metal', 'de') else 0.])
    bump = w.node('ShaderNodeBump', {'Strength': force, 'Distance': .012, 'Height': height})
    skin = tree.nodes.new('ShaderNodeBsdfDiffuse')
    tree.links.new(bump, skin.inputs['Normal'])
    bpy.ops.mesh.primitive_plane_add(size=1)
    tile = bpy.context.object
    tile.data.materials.append(mat)
    scene = bpy.context.scene
    images = {}
    for key, source, kind in (('couleur', color, 'EMIT'), ('orm', orm, 'EMIT'), ('relief', None, 'NORMAL')):
        image = bpy.data.images.new(f'{name}_{key}', SIZE, SIZE, float_buffer=False, is_data=key != 'couleur')
        target = tree.nodes.new('ShaderNodeTexImage')
        target.image = image
        tree.nodes.active = target
        if source:
            tree.links.new(source, glow.inputs[0])
            tree.links.new(glow.outputs[0], out.inputs[0])
        else:
            tree.links.new(skin.outputs[0], out.inputs[0])
        scene.cycles.samples = 16 if source else 24
        bpy.ops.object.bake(type=kind, margin=0, use_clear=True)
        image.filepath_raw = paths[key]
        image.file_format = 'PNG'
        image.save()
        images[key] = image
    bpy.data.objects.remove(tile)
    bpy.data.materials.remove(mat)
    return images


# Matières finies : trame cuite, teinte, métal, et propriétés que le navigateur sait lire (vernis, duvet).
FINISH = {
    'bois': ('bois', '#d9a066', dict(coat=.35, coat_rough=.3)), 'hetre': ('bois', '#f0cf9f', dict(coat=.25, coat_rough=.35)), 'hetre_fonce': ('bois', '#c08a52', dict(coat=.35, coat_rough=.3)),
    'noyer': ('bois', '#7a4526', dict(coat=.55, coat_rough=.18)),
    'acier': ('metal', '#dfe3e8', {}), 'laiton': ('metal', '#e0ae52', {}), 'fonte': ('metal', '#2b2d2c', dict(rough=1.9)),
    'email': ('email', '#04382a', dict(coat=1., coat_rough=.05)), 'laque': ('email', '#8f0a1a', dict(coat=1., coat_rough=.05)), 'bouton': ('email', '#f7bd16', dict(coat=.8, coat_rough=.12)),
    'tete': ('email', '#e2382d', dict(coat=1., coat_rough=.04)),
    'de': ('de', '#d9dce0', {}), 'metre': ('metre', '#ffffff', dict(coat=.3, coat_rough=.35)), 'perle': ('email', '#ffffff', dict(coat=1., coat_rough=.04)),
    'velours': ('velours', '#0a7a55', dict(sheen=1., sheen_tint='#a6f0d2')), 'fil': ('fil', '#e2382d', dict(sheen=.5, sheen_tint='#ffffff')),
    'craie': ('email', '#fbf7f0', dict(rough=5.)), 'gomme': ('velours', '#1a2230', {}),
}


def finished(name, sets):
    """Assemble une matière prête à exporter : images cuites multipliées par sa teinte."""
    weave, tint, extra = FINISH[name]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = mat.use_backface_culling = True
    tree = mat.node_tree
    skin = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
    w = Weaver(tree)
    pictures = {k: w.node('ShaderNodeTexImage') for k in ('couleur', 'orm', 'relief')}
    for key, socket in pictures.items():
        socket.node.image = sets[weave][key]
    shade = w.mix(1., pictures['couleur'], tint, blend='MULTIPLY')
    tree.links.new(shade, skin.inputs['Base Color'])
    split = w.node('ShaderNodeSeparateColor', [pictures['orm']])
    rough = split.node.outputs[1]
    if 'rough' in extra:
        rough, mat['rugosite'] = w.math('MULTIPLY', rough, extra['rough']), extra['rough']
    tree.links.new(rough, skin.inputs['Roughness'])
    tree.links.new(split.node.outputs[2], skin.inputs['Metallic'])
    tree.links.new(w.node('ShaderNodeNormalMap', {'Color': pictures['relief']}), skin.inputs['Normal'])
    for key, socket in (('coat', 'Coat Weight'), ('coat_rough', 'Coat Roughness'), ('sheen', 'Sheen Weight')):
        if key in extra:
            skin.inputs[socket].default_value = extra[key]
    if 'sheen_tint' in extra:
        skin.inputs['Sheen Tint'].default_value = (*rgb(extra['sheen_tint']), 1)
        skin.inputs['Sheen Roughness'].default_value = .35
    return mat


def library(folder):
    sets = {name: baked(name, folder) for name in RECIPES}
    return {name: finished(name, sets) for name in FINISH}
