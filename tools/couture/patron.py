# Patrons à plat, en mètres. Chaque pièce est un contour fermé fait de bords nommés : c'est par leur nom qu'on les coud.
# Repère d'une pièce : `u` en travers (0 au milieu), `y` en hauteur sur le devant et le dos, `t` le long du bras sur une manche.
import numpy as np

SEAM = .0125  # pas du maillage : écart entre deux points sur un bord


def bezier(a, b, c, d, n=60):
    t = np.linspace(0, 1, n)[:, None]
    a, b, c, d = (np.array(p, float) for p in (a, b, c, d))
    return a * (1 - t) ** 3 + 3 * b * t * (1 - t) ** 2 + 3 * c * t * t * (1 - t) + d * t ** 3


def line(*points):
    return np.array(points, float)


def length(path):
    return float(np.linalg.norm(np.diff(path, axis=0), axis=1).sum())


def sampled(path, n):
    """`n` points à intervalles égaux le long d'un bord, extrémités comprises."""
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    at = np.linspace(0, run[-1], n)
    return np.stack([np.interp(at, run, path[:, k]) for k in range(2)], 1)


def flipped(path):
    """Le même bord de l'autre côté du milieu, parcouru en sens inverse pour garder le contour dans l'ordre."""
    return path[::-1] * [-1, 1]


def torso(m, face):
    """
    Devant ou dos : encolure, épaules, emmanchures, côtés et ourlet.
    `m` : mesures de la fiche ; `face` : 'devant' ou 'dos'.
    """
    front = face == 'devant'
    neck, tip, under, hem = (m['encolure'], m['haut']), m['epaule'], m['aisselle'], m['ourlet']
    slit = m.get('fente') if front else None
    base = m['haut'] - (m['creux'] if front else m['nuque'])
    inward = m['carrure'] if front else m['carrure'] + .008
    slope = np.array(tip, float) - neck
    start = (slit[0], base) if slit else (0, base)
    hollow = bezier(start, (start[0] + (neck[0] - start[0]) * .62, base), (neck[0] - (neck[1] - base) * .12, base + (neck[1] - base) * .45), neck)
    shoulder = line(neck, tip)
    square = np.array([slope[1], -slope[0]]) / np.linalg.norm(slope)  # l'emmanchure part d'équerre avec l'épaule
    height = tip[1] - under[1]
    hole = bezier(tip, np.array(tip) + square * height * .42, (inward, under[1] + height * .02), under)
    side = bezier(under, *m.get('flanc', [(m['taille'][0], m['taille'][1] + .07), (m['taille'][0], m['taille'][1] - .07)]), hem)
    left = [('encolureG', hollow), ('epauleG', shoulder), ('emmanchureG', hole), ('coteG', side)]
    right = [('coteD', flipped(side)), ('emmanchureD', flipped(hole)), ('epauleD', flipped(shoulder)), ('encolureD', flipped(hollow))]
    low = hem[1] - m.get('arrondi', 0) - (0 if front else m.get('dos', 0))
    half = bezier(hem, (hem[0] * .72, hem[1] - (hem[1] - low) * .55), (hem[0] * .5, low), (0, low), 24)
    bottom = np.concatenate([half, flipped(half)[1:]])
    gap = [('fenteG', line((0, slit[1]), start))] if slit else []
    return [*gap, *left, ('ourlet', bottom), *right, *([('fenteD', line((-start[0], start[1]), (0, slit[1])))] if slit else [])]


def half_leg(m, top):
    """
    Demi-jambe : taille, côté, ourlet, entrejambe et fourche. Le pli repassé est sur `u` = 0, l'entrejambe du côté négatif.
    Tracé de tailleur : genou et bas centrés sur le pli, courbe de fourche en quatre points, pince au dos.
    `top` : bord supérieur de la ceinture, taillée d'une pièce avec la jambe.
    """
    (mid, mid_y), (out, out_y) = m['taille']
    k = m['resserre']  # le corps est un cône : le haut de la ceinture est plus étroit que son bas
    high_mid, high_out = (mid * k, top), (out * k, top)
    crotch = np.concatenate([bezier(*m['fourche'])[::-1], line((mid, mid_y), high_mid)])
    fork = m['fourche'][-1]
    hem = (m['bas'], m['ourlet'])
    inside = (-m.get('basDedans', m['bas']), m['ourlet'] - m.get('plonge', 0))
    if 'genou' in m:
        side = np.concatenate([line(high_out, (out, out_y)), bezier((out, out_y), *m['hanche'])[1:], bezier(m['hanche'][-1], *m['cuisse'])[1:], line(hem)])
        inseam = np.concatenate([line(inside), bezier(*m['entrejambe'])[::-1]])
    else:
        side = np.concatenate([line(high_out, (out, out_y)), bezier((out, out_y), *m['hanche'])[1:], line(hem)])  # un short tombe droit depuis la hanche
        inseam = bezier(inside, (inside[0] + .003, inside[1] + .045), (fork[0] + .008, fork[1] - .045), fork)
    arch = m.get('cambre', 0)  # l'ourlet remonte devant, sur le cou-de-pied, et descend derrière, sur le talon
    foot = bezier(hem, (hem[0] * .45, hem[1] + arch), (inside[0] * .45, inside[1] + arch), inside, 24)
    if 'pince' not in m:
        return [('taille', line(high_mid, high_out)), ('cote', side), ('bas', foot), ('entrejambe', inseam), ('fourche', crotch)]
    at, wide, deep = m['pince']
    a, b, low = at - wide / 2, at + wide / 2, m['taille'][1][1]
    return [('tailleMilieu', line(high_mid, (a * k, top))), ('pinceG', line((a * k, top), (a, low), (at, low - deep))), ('pinceD', line((at, low - deep), (b, low), (b * k, top))),
            ('tailleCote', line((b * k, top), high_out)), ('cote', side), ('bas', foot), ('entrejambe', inseam), ('fourche', crotch)]


def cap(half, height, top):
    """Tête de manche : une cloche, creusée devant plus que derrière."""
    front = bezier((-half, top + height), (-half * .55, top + height * 1.02), (-half * .5, top), (0, top))
    back = bezier((0, top), (half * .56, top), (half * .52, top + height * .94), (half, top + height))
    return front, back


def sleeve(m, armhole):
    """
    Manche à plat. La hauteur de tête est cherchée pour que la cloche ait la longueur de l'emmanchure, plus l'embu.
    `armhole` : longueurs de l'emmanchure du devant et du dos.
    """
    half, top, goal = m['bras'], m['tete'], sum(armhole) * (1 + m.get('embu', .015))
    low, high = .02, .24
    for _ in range(40):
        mid = (low + high) / 2
        if sum(length(p) for p in cap(half, mid, top)) < goal:
            low = mid
        else:
            high = mid
    front, back = cap(half, low, top)
    if abs(length(front) + length(back) - goal) > .002:
        raise ValueError(f"Aucune tête de manche ne ferme cette emmanchure de {goal:.3f} m avec un bras de {2 * half:.3f} m.")
    under, end = top + low, m['manche']
    if end < under + .02:
        raise ValueError(f"Manche trop courte : elle s'arrête à {end:.3f} m, l'aisselle est à {under:.3f} m.")
    inner = line((half, under), *m.get('coude', []), (m['poignet'], end))
    return [('teteDevant', front), ('teteDos', back), ('dessousDos', inner), ('bas', line((m['poignet'], end), (-m['poignet'], end))), ('dessousDevant', flipped(inner))]
