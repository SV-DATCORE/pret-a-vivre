# Les vignettes du choix de silhouette : une image, un corps par case, sur fond transparent.
# blender --background --python vignettes.py -- os.json geometrie.bin dossier-des-silhouettes image.webp [noms dans l'ordre des cases…]
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, '..', 'couture')]
import bpy
import numpy as np
from fichier import read
from planche import camera
from vitrine import lit, stood

CELL, TALL, TURN, LOWER = (120, 240), 1.94, -24, 27  # case en pixels, hauteur vue en mètres, corps tourné, bras rapprochés (degrés)
FINE = 1e-5  # même valeur dans silhouettes.py


def lowered(p, part, bones, joints):
    """Bras rapprochés du corps, avec les poids du mannequin livré : la vignette est plus étroite."""
    index, weight, out = part['skinIndex'].reshape(-1, 4), part['skinWeight'].reshape(-1, 4) / 255, p.copy()
    for side, sign in (('L', 1), ('R', -1)):
        arm = [bones.index(name + side) for name in ('arm', 'fore', 'hand')]
        share = (weight * np.isin(index, arm)).sum(1)[:, None]
        a, shoulder = np.radians(-sign * LOWER), np.array(joints['armL']) * (sign, 1, 1)
        turn = np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]])
        out += share * ((p - shoulder) @ turn.T + shoulder - p)
    return out


def body(geo, joints, file=None):
    figure, hands = (geo['body'][k]['position'].reshape(-1, 3).astype(float) for k in ('figure', 'hands'))
    if file is None:
        return figure, hands, joints
    side = np.sign(hands[:, :1]) * [1, 0, 0] + [0, 1, 1]
    return figure + file['shift'].reshape(-1, 3) * FINE, side * ((hands * side - joints['handL']) * file['hand'] + file['joints']['handL']), file['joints']


def main(rest_file, geometry, folder, path, *names):
    with open(rest_file, encoding='utf-8') as f:
        joints = json.load(f)
    geo, scene, wide = read(geometry), lit(), TALL * CELL[0] / CELL[1]
    parts, bones = [geo['body'][k] for k in ('figure', 'hands')], list(joints)
    faces = [part['index'].reshape(-1, 3).astype(int) for part in parts]
    for i, name in enumerate(names):
        file = os.path.join(folder, f'{name}.bin')
        *points, own = body(geo, joints, read(file) if os.path.exists(file) else None)
        stood([lowered(p, part, bones, own) for p, part in zip(points, parts)], faces, TURN, [i * wide, 0, 0])
    render = scene.render
    render.resolution_x, render.resolution_y, render.film_transparent = len(names) * CELL[0], CELL[1], True
    scene.camera = camera(((len(names) - 1) * wide / 2, .955, 0), 0, TALL)
    scene.camera.data.sensor_fit = 'VERTICAL'
    render.image_settings.file_format, render.image_settings.color_mode, render.image_settings.quality = 'WEBP', 'RGBA', 88
    render.filepath = path
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    main(*sys.argv[sys.argv.index('--') + 1:])
