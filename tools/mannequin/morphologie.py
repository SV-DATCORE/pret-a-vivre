# Compose un corps MakeHuman de n'importe quelle silhouette : femme ou homme, plus ou moins musclé, plus ou moins corpulent.
from source import base, target

ORIGINS = ('african', 'asian', 'caucasian')


def shares(value, low, middle, high):
    """
    Mélange de trois réglages : 0 donne le premier, .5 celui du milieu, 1 le dernier. Au-delà de 1, l'écart avec le milieu
    est prolongé : MakeHuman s'arrête à une corpulence moyenne. Les parts nulles sont omises.
    """
    parts = {low: max(0, 1 - 2 * value), middle: 1 - abs(2 * value - 1), high: max(0, 2 * value - 1)}
    return {name: part for name, part in parts.items() if abs(part) > 1e-6}


def recipe(sex, muscle, weight, tall, ideal, cup=0, details=()):
    """
    Réglages MakeHuman et part de chacun. `muscle`, `weight` : 0 à 1, .5 pour la moyenne ; `tall` : allongement ; `ideal` : proportions
    régulières ; `cup` : -1 buste menu, 1 buste généreux ; `details` : retouches locales {réglage: part}.
    """
    out = {f'{origin}-{sex}-young': 1 / 3 for origin in ORIGINS}
    for m, a in shares(muscle, 'minmuscle', 'averagemuscle', 'maxmuscle').items():
        for w, b in shares(weight, 'minweight', 'averageweight', 'maxweight').items():
            kind = f'{sex}-young-{m}-{w}'
            out |= {f'universal-{kind}': a * b, f'{kind}-maxheight': a * b * tall, f'{kind}-idealproportions': a * b * ideal}
            if cup:
                out[f'{kind}-{"max" if cup > 0 else "min"}cup-maxfirmness'] = a * b * abs(cup)
    return {name: part for name, part in (out | dict(details)).items() if part}


def composed(stature, targets):
    """Même sortie que `source.compose` : sommets, faces du corps, centres d'articulation. Les pieds sont au sol."""
    v, groups = base()
    out = v + sum(part * target(name, len(v)) for name, part in targets.items())
    skin = sorted({i for f in groups['body'] for i in f})
    out[:, 1] -= out[skin, 1].min()
    out *= stature / out[skin, 1].max()
    joints = {g[6:]: out[sorted({i for f in fs for i in f})].mean(0) for g, fs in groups.items() if g.startswith('joint-')}
    return out, groups['body'], joints
