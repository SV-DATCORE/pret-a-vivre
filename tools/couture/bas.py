# Les bas : quatre demi-jambes cousues aux côtés, à l'entrejambe, à la fourche et aux pinces, tenues par la ceinture.
import numpy as np

from corps import BAND, Pelvis, TOP, WAIST, leg, smooth
from patron import half_leg

EASE = .0045  # la ceinture passe à cette distance de la peau


def cut(sheet, body):
    pelvis, pieces = Pelvis(body), {}
    for face, sign in (('devant', 1), ('dos', -1)):
        m = sheet[face]
        edges = half_leg(m, TOP)
        lines = dict(edges)
        # Bord intérieur : l'entrejambe, puis la fourche jusqu'à la taille. Bord extérieur : le côté.
        inner, outer = np.concatenate([lines['entrejambe'], lines['fourche']]), lines['cote'][::-1]
        low = m['taille'][1][1]
        dart = (m['pince'][0], m['pince'][1], low - m['pince'][2], low) if 'pince' in m else None
        for c, side in (('G', 1), ('D', -1)):
            pieces[face + c] = (edges, leg(side, sign, inner, outer, pelvis, EASE, dart), (side * sign) < 0)
    return pieces


def seams():
    legs = [((f'devant{c}', edge), (f'dos{c}', edge), True) for c in 'GD' for edge in ('cote', 'entrejambe')]
    darts = [((f'dos{c}', 'pinceG'), (f'dos{c}', 'pinceD'), False) for c in 'GD']
    return [*legs, *darts, *(((f'{face}G', 'fourche'), (f'{face}D', 'fourche'), True) for face in ('devant', 'dos'))]


def held(flat):
    """Points de la ceinture : ils ne bougent plus."""
    return (flat[:, 1] >= WAIST - BAND - 1e-6).astype(float)


def pressed(flat, spans, angle):
    """
    Forme au repos du tissu, chaque pièce tournée comme sur le corps. `angle` : ouverture du pli repassé, en radians,
    la même sur toute la hauteur : une pliure droite ne change aucune longueur. Vers la poche, c'est sa raideur qui s'efface.
    """
    out = np.zeros((len(flat), 3))
    for name, (start, end) in spans.items():
        u, y = flat[start:end].T
        side, front = 1 if name.endswith('G') else -1, 1 if name.startswith('devant') else -1
        bend = (np.pi - angle) / 2 if angle else 0
        out[start:end] = np.stack([side * u * np.cos(bend), y, -front * abs(u) * np.sin(bend)], 1)
    return out


def creased(sheet, flat):
    """Points du pli repassé : une colonne du maillage."""
    return (abs(flat[:, 0]) < 1e-6) & (flat[:, 1] < .90) if sheet['pli'] else None


def stiffened(sheet, flat, spans, marks):
    """Plus raide : le pli repassé, l'ourlet replié sur quatre centimètres, et les coutures, ouvertes au fer sur un centimètre."""
    u, y = flat.T
    sewn = np.zeros(len(flat))
    for name, (start, end) in spans.items():
        rim = flat[np.concatenate([marks[name][edge][0] for edge in ('cote', 'entrejambe')])]
        sewn[start:end] = np.linalg.norm(flat[start:end, None] - rim, axis=2).min(1) < .011
    crease = (abs(u) < 1e-6) * smooth(.95, .84, y) if sheet['pli'] else 0
    hem = y < sheet['devant']['ourlet'] + .035
    return np.round(np.maximum(np.maximum(crease, hem * .25), sewn * .15), 2)
