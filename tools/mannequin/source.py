# Lit le corps de base MakeHuman (CC0, dossier makehuman/) et le compose. Unités : mètres, Y vers le haut, regard vers +Z.
import gzip, json, os
import numpy as np

SOURCES = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'makehuman')


def opened(name):
    return gzip.open(os.path.join(SOURCES, name + '.gz'), 'rt', encoding='utf-8')


def read_json(name):
    with opened(name) as f:
        return json.load(f)


def base():
    points, groups, faces = [], {}, None
    with opened('base.obj') as f:
        for line in f:
            w = line.split()
            if not w:
                continue
            if w[0] == 'v':
                points.append([float(c) for c in w[1:4]])
            elif w[0] == 'g':
                faces = groups.setdefault(w[1], [])
            elif w[0] == 'f':
                faces.append([int(c.split('/')[0]) - 1 for c in w[1:]])
    return np.array(points), groups


def target(name, n):
    """Un réglage de morphologie : le déplacement de chaque sommet."""
    d = np.zeros((n, 3))
    with opened(name + '.target') as f:
        for line in f:
            if line.strip() and not line.startswith('#'):
                i, x, y, z = line.split()[:4]
                d[int(i)] += [float(x), float(y), float(z)]
    return d


def compose(slim, tall, ideal, cup, stature):
    """
    Corps adulte féminin, mélange égal des trois origines du modèle.
    `slim` : minceur ; `tall` : allongement ; `ideal` : proportions régulières ; `cup` : buste menu ; de 0 à 1.
    Rend les sommets, les faces du corps et les centres d'articulation.
    """
    v, groups = base()
    n, out = len(v), v.copy()
    for origin in ('african', 'asian', 'caucasian'):
        out += target(f'{origin}-female-young', n) / 3
    for weight, share in (('averageweight', 1 - slim), ('minweight', slim)):
        kind = f'female-young-averagemuscle-{weight}'
        out += share * (target(f'universal-{kind}', n) + tall * target(f'{kind}-maxheight', n)
                        + ideal * target(f'{kind}-idealproportions', n) + cup * target(f'{kind}-mincup-maxfirmness', n))
    skin = sorted({i for f in groups['body'] for i in f})
    out[:, 1] -= out[skin, 1].min()
    out *= stature / out[skin, 1].max()
    joints = {g[6:]: out[sorted({i for f in fs for i in f})].mean(0) for g, fs in groups.items() if g.startswith('joint-')}
    return out, groups['body'], joints
