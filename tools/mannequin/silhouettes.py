# Blender : les autres silhouettes du mannequin, femmes et hommes. Chacune déplace le corps de base (mannequin.bin) sommet par
# sommet : les vêtements déjà cousus la suivent. Lancé par `node scripts/silhouettes.mjs`.
import json, os, sys
import bpy
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, '..', 'couture')]
from fichier import read, write
from mesures import apart, girths, opening
from pose import ARM
from transfert import Transfer
from vitrine import sheet

FINE = 1e-5  # pas des déplacements, en mètres : même valeur dans src/body/silhouettes.js
# `calm` : passes de lissage. Peu pour garder le dessin des muscles, beaucoup pour des volumes ronds et sans plis.
SHAPES = {
    'naturelle': dict(stature=1.74, calm=8, sex='female', muscle=.5, weight=.75, tall=.4, ideal=.4),
    'sablier': dict(stature=1.76, calm=12, sex='female', muscle=.55, weight=.6, tall=.5, ideal=.8, cup=.6,
                    details={'measure-waist-circ-decr': .5, 'measure-hips-circ-incr': .5, 'buttocks-volume-incr': .4}),
    'ronde': dict(stature=1.72, calm=45, sex='female', muscle=.4, weight=1.6, tall=.3, ideal=0, cup=.7,
                  details={'stomach-pregnant-incr': .22, 'measure-waist-circ-incr': .35, 'measure-bust-circ-incr': .35, 'measure-hips-circ-incr': .25}),
    'athletique': dict(stature=1.78, calm=4, sex='female', muscle=1.15, weight=.55, tall=.7, ideal=.5, cup=-.5),
    'elance': dict(stature=1.86, calm=14, sex='male', muscle=.5, weight=.2, tall=.8, ideal=.8),
    'classique': dict(stature=1.83, calm=14, sex='male', muscle=.6, weight=.6, tall=.5, ideal=.4),
    'muscle': dict(stature=1.84, calm=5, sex='male', muscle=1.12, weight=.8, tall=.5, ideal=.7),
    'costaud': dict(stature=1.81, calm=45, sex='male', muscle=.6, weight=1.75, tall=.4, ideal=0,
                    details={'stomach-pregnant-incr': .45, 'measure-waist-circ-incr': .6, 'measure-bust-circ-incr': .4, 'measure-hips-circ-incr': .45}),
}


def shaped(transfer, hands, shape):
    """Une silhouette complète : la peau, les mains, les articulations, et de quoi ajuster les poses."""
    d, rest, foot, hand = transfer.carry(**shape)
    skin, side = transfer.skin + d, np.sign(hands[:, :1]) * [1, 0, 0] + [0, 1, 1]
    wrist = transfer.rest['handL']
    palms = side * ((hands * side - wrist) * hand + rest['handL'])
    return dict(skin=skin, hands=palms, rest=rest, foot=foot, hand=hand, shift=d,
                open=opening(transfer, skin, rest), apart=apart(transfer, skin, rest), girths=girths(transfer.skin, d))


def main(rest_file, base_file, out, pictures=None, *names):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    with open(rest_file, encoding='utf-8') as f:
        rest = json.load(f)
    body = read(base_file)
    points, faces = ([body[part][key].reshape(-1, 3) for part in ('figure', 'hands')] for key in ('position', 'index'))
    points, faces = [p.astype(float) for p in points], [f.astype(int) for f in faces]
    transfer, made = Transfer(rest, points[0], faces[0]), {}
    for name in names or SHAPES:
        s = made[name] = shaped(transfer, points[1], SHAPES[name])
        write(os.path.join(out, f'{name}.bin'), dict(
            shift=np.round(s['shift'] / FINE).astype('<i2').ravel(), joints={k: [round(float(c), 5) for c in p] for k, p in s['rest'].items()},
            foot=round(float(s['foot']), 4), hand=round(float(s['hand']), 4), open=s['open'], apart=s['apart'], measures=s['girths'], points=len(points[0])))
        print('silhouette', name, json.dumps(dict(s['girths'], open=s['open'], apart=s['apart'], foot=round(float(s['foot']), 3), hand=round(float(s['hand']), 3))), 'écart', int(abs(s['shift']).max() * 1000), 'mm')
    views = {'elancee': (*points, transfer.rest)} | {name: (s['skin'], s['hands'], s['rest']) for name, s in made.items()}
    if not names:
        measures = {'elancee': girths(points[0], np.zeros_like(points[0]))} | {name: s['girths'] for name, s in made.items()}
        with open(os.path.join(out, 'mesures.json'), 'w', encoding='utf-8', newline='\n') as f:
            f.write(json.dumps(measures, indent=2) + '\n')
    if pictures:
        sheet(views, faces, pictures)


if __name__ == '__main__':
    main(*sys.argv[sys.argv.index('--') + 1:])
