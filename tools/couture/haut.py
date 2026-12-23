# Les hauts : devant, dos et deux manches, cousus aux épaules, aux côtés et aux emmanchures.
import numpy as np

import manches
from cols import pushed
from corps import BAND, RIM, SIDE, WAIST, along, around, smooth
from patron import length, sleeve, torso

NAPE = .016  # demi-pince de nuque, en mètres
BLADE = 1.31  # hauteur des omoplates, où la pince s'annule, dans le repère du patron
BELT = .93  # hauteur de la ceinture dans le même repère
FLAT = .5  # part du devant et du dos qui reste plate quand le haut est rentré
REINS, AXIS = 1.20, -.010  # hauteur réelle du creux des reins, et profondeur de l'axe du buste
RELEASE = .16  # hauteur au-dessus de la ceinture où le tissu redevient libre
BEHIND = .004  # de combien le pan tenu passe derrière la ceinture


def cut(sheet, joints):
    """Pièces à plat et leur mise en place. `sheet` : fiche de coupe ; `joints` : articulations du squelette."""
    m, s = sheet['buste'], sheet['manche']
    if 'cran' in s:
        return manches.raglan(sheet, joints)[0]
    front, back = torso(m, 'devant'), torso(m, 'dos')
    arm = sleeve(s, [length(dict(face)['emmanchureG']) for face in (front, back)])
    widths = [(t, u) for u, t in s.get('coude', [])] + [(s['manche'], s['poignet'])]
    half = m['aisselle'][0]
    posed = lambda side: along(side, joints, s['bras'], widths)
    if 'tourPoignet' in s:
        posed = lambda side: manches.gathered(along(side, joints, s['bras'], widths), s, s['manche'])
    return {  # dans cet ordre : src/forge/garment.js range les pièces par leur rang
        'devant': (front, around(1, half), False), 'dos': (back, around(-1, half), True),
        'mancheG': (arm, posed(1), True), 'mancheD': (arm, posed(-1), False), **(manches.cut_cuffs(s, joints) if 'tourPoignet' in s else {}),
    }


def seams(sheet):
    """Coutures : (bord, bord, même sens). Les bords de droite sont parcourus à l'envers de ceux de gauche."""
    if 'cran' in sheet['manche']:
        return manches.raglan_seams()
    body = [(('devant', edge), ('dos', edge), True) for edge in ('epauleG', 'epauleD', 'coteG', 'coteD')]
    arms = [seam for c in 'GD' for seam in (
        ((f'manche{c}', 'teteDevant'), ('devant', f'emmanchure{c}'), c == 'D'),
        ((f'manche{c}', 'teteDos'), ('dos', f'emmanchure{c}'), c == 'G'),
        ((f'manche{c}', 'dessousDos'), (f'manche{c}', 'dessousDevant'), False))]
    return body + arms + (manches.cuff_seams() if 'tourPoignet' in sheet['manche'] else [])


def neckline(marks):
    """Points de l'encolure, du devant gauche au devant droit en passant par le dos."""
    run = lambda piece, edge: marks[piece][edge][0]
    left, right = [run('devant', 'encolureG'), run('dos', 'encolureG')[::-1]], [run('dos', 'encolureD')[::-1], run('devant', 'encolureD')]
    if 'encolureDevant' in marks['mancheG']:  # une manche raglan monte jusqu'au col
        across = lambda name: [run(name, 'encolureDevant'), run(name, 'encolureDos')]
        left, right = [left[0], *across('mancheG'), left[1]], [right[0], *(edge[::-1] for edge in across('mancheD')[::-1]), right[1]]
    path = np.concatenate(left + right)
    return path[np.r_[True, np.diff(path) != 0]]


def lifted(points, held, ring, skin):
    """
    Le tissu qui blouse est remonté sur le bord de la ceinture, au lieu de pendre devant le cuir ; ce qu'elle tient passe derrière.
    `held` : points serrés sous la ceinture ; `ring` : tour du pantalon à cette hauteur ; `skin` : le corps, où rien n'entre.
    """
    out, soft, beyond, trunk = points.copy(), .002, ring.beyond(points), abs(points[:, 0]) < .24
    front = trunk & ~held & (beyond > -.001) & (points[:, 1] < RIM + 5 * soft)
    out[front, 1] = RIM + soft * np.logaddexp(0, (points[front, 1] - RIM) / soft)
    # Derrière le cuir, le pan ne se voit pas : on l'éloigne assez pour qu'aucun triangle ne le traverse.
    back = trunk & held & (beyond > -BEHIND) & (points[:, 1] > WAIST - BAND)
    way = points[back][:, [0, 2]] - [0, ring.z]
    far = np.hypot(*way.T)
    out[np.ix_(back, [0, 2])] = way * ((far - beyond[back] - BEHIND) / far)[:, None] + [0, ring.z]
    out[trunk & held] = [pushed(skin, q, 0) for q in out[trunk & held]]
    return out


def tied(marks, spans, flat):
    """Points qui ne bougent plus quand on change de coupe : l'encolure, où le col est monté, et les poignets rapportés."""
    out = np.zeros(len(flat))
    out[neckline(marks)] = 1
    return np.maximum(out, cuffed(spans, flat))


def cuffed(spans, flat):
    """Poignets rapportés : posés autour du bras, ils y restent pendant que la manche tombe."""
    out = np.zeros(len(flat))
    for name, run in spans.items():
        out[slice(*run)] = name.startswith('poignet')
    return out


def on_sheet(sheet, flat, spans):
    """Rang de chaque pièce et sa place sur la feuille de patron. Un poignet se range avec sa manche, à côté de la tête."""
    piece, place, arm, order = np.zeros(len(flat), np.uint8), flat.copy(), sheet['manche'], ('devant', 'dos', 'mancheG', 'mancheD')
    for name, run in spans.items():
        s = slice(*run)
        piece[s] = order.index(name.replace('poignet', 'manche'))
        if name.startswith('poignet'):
            place[s] += np.array(manches.CUFF_SPOT) - [0, arm['poignetHaut']]
        elif name.startswith('manche'):
            place[s, 1] += arm.get('decale', 0)
    return piece, place


def stiffened(sheet, flat, spans):
    """Raideur de chaque point, de 0 à 1 : patte de boutonnage et poignets, doublés dans la réalité."""
    firm, stiff = sheet.get('raide'), np.zeros(len(flat))
    if not firm:
        return None
    (x, low), cuff, end = firm['patte'], firm['bas'], sheet['manche']['manche']
    for name, (a, b) in spans.items():
        u, v = flat[a:b].T
        stiff[a:b] = ((abs(u - x) < .02) & (v > low)) if name == 'devant' else (v > end - cuff) if name.startswith('manche') else float(name.startswith('poignet'))
    return stiff


def eased(sheet, ease, flat, spans, belted=False):
    """
    Longueurs du tissu dans une coupe : les côtés et les manches bougent, l'emmanchure, l'épaule et le col restent.
    La pince de nuque, que le montage du col résorbe, est répartie le long de l'encolure du dos : sans elle, le dos fait un bec.
    `belted` : le haut est rentré, son ampleur est resserrée à la ceinture.
    """
    m, squeeze = sheet['buste'], ease['rentre'].get('serre', 0) if belted else 0
    out, waist, hem = flat.copy(), m['taille'][1], m['ourlet'][1]
    for name, (a, b) in spans.items():
        h = flat[a:b, 1]
        if name.startswith('manche'):
            grow = ease['manche'] * smooth(.05, .15, h)
        else:
            chest, belt, low = smooth(1.31, 1.22, h), np.exp(-((h - waist) / .10) ** 2), smooth(waist, hem, h)
            grow = chest * (ease.get('taille', 0) * belt + (1 - belt) * (ease.get('ourlet', 0) * low + ease.get('buste', 0) * (1 - low)) + squeeze * np.exp(-((h - BELT) / .13) ** 2))
        out[a:b, 0] *= 1 + grow
        if name == 'dos':
            u = flat[a:b, 0]
            out[a:b, 0] -= np.sign(u) * NAPE * np.minimum(abs(u) / m['encolure'], 1) * smooth(BLADE, BLADE + .10, h)
            # Le creux des reins : un coin retiré en travers, nul aux côtés pour que les coutures gardent leur longueur.
            out[a:b, 1] += ease.get('cambre', 0) * np.clip(1 - (u / m['taille'][0]) ** 2, 0, 1) * smooth(waist + .10, waist - .04, h)
    return out


def moulded(points, spans, pairs, pinch, skin):
    """
    Moulage : le devant et le dos, déjà portés, sont épinglés vers le corps à la taille, comme une toile sur un mannequin.
    Leur tissu prend les longueurs de cette forme, ce que des pinces feraient. Rétréci à plat, un dos sans pinces plisserait en travers des reins.
    """
    out = points.copy()
    for name in ('devant', 'dos'):
        a, b = spans[name]
        p, y = points[a:b], points[a:b, 1]
        waist = pinch['taille'] * np.exp(-((y - REINS) / np.where(y > REINS, .085, .080)) ** 2)
        close = 1 - np.maximum(waist, pinch['buste'] * smooth(1.42, 1.34, y) * smooth(1.06, REINS, y))
        near = np.stack([p[:, 0] * close, y, AXIS + (p[:, 2] - AXIS) * close], 1)
        out[a:b] = [pushed(skin, q, .006) for q in near]
    # La manche suit l'emmanchure : la couture part fermée.
    trunk = np.zeros(len(points), bool)
    trunk[[i for name in ('devant', 'dos') for i in range(*spans[name])]] = True
    for ends in (pairs, pairs[:, ::-1]):
        sleeve = ends[trunk[ends[:, 0]] & ~trunk[ends[:, 1]]]
        out[sleeve[:, 1]] = out[sleeve[:, 0]]
    return out


def tucked(points, flat, spans, pelvis, blouse):
    """
    Haut rentré : le pan est serré contre la taille, sous la ceinture, et remonté de `blouse` pour garder de quoi blouser.
    Le milieu du devant et du dos reste plat ; l'ampleur se range vers les côtés.
    Rend les points de départ et ceux que la ceinture tient.
    """
    level, out, held = WAIST + BAND - .002, points.copy(), np.zeros(len(points), bool)
    tour = pelvis.tour(level)
    for name, quarter in (('devant', SIDE), ('dos', .5 - SIDE)):
        a, b = spans[name]
        (u, h), y = flat[a:b].T, points[a:b, 1]
        rows = np.arange(h.min(), h.max() + .02, .02)
        half = np.interp(h, rows, [abs(u[abs(h - row) < .02]).max() for row in rows])
        run, extra = abs(u) / half, np.maximum(half / (quarter * tour), 1)
        share = quarter * np.where(run < FLAT, extra * run, extra * FLAT + (1 - extra * FLAT) * (run - FLAT) / (1 - FLAT)) * np.sign(u)
        share = share if name == 'devant' else .5 - share
        belted = y + blouse <= level
        close = np.where(belted, 1, (1 - np.clip((y + blouse - level) / RELEASE, 0, 1)) ** 2)[:, None]
        snug = pelvis.wrap(share, np.maximum(y + blouse, .88), .0015)
        snug[:, 1] = y + blouse
        out[a:b] = points[a:b] * (1 - close) + snug * close
        held[a:b] = belted
    return out, held
