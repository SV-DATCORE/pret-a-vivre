# Les toiles : deux robes de base que l'atelier retaille dans le navigateur d'après un dessin (src/dessin). Comme en couture,
# une toile n'est pas un vêtement fini : manches longues, encolure au ras du cou et ourlet aux chevilles, pour pouvoir couper partout.
import numpy as np

import haut
from corps import smooth
from couture import assembled, meshed
from patron import length
from robe import arc

PLAIN = dict(manche=0, cambre=.006, rentre={})  # la coupe droite de haut.py, sans ampleur
STEEP, WAVES = .76, 10  # ouverture du cône de départ d'une jupe, en part d'un disque plat ; plis de départ d'une jupe plus ample
FLAT = .10  # hauteur au-dessus de la taille où le corsage est remis de niveau


def straight(sheet, joints):
    return assembled(haut.cut(sheet, joints), haut.seams(), sheet['maille'])


def bodice(sheet, joints):
    """Le corsage : un haut coupé à la taille. Son dos a un point au milieu, où s'ouvre la jupe."""
    pieces = haut.cut(sheet, joints)
    odd = round(length(dict(pieces['dos'][0])['ourlet']) / sheet['maille']) // 2 * 2 + 1
    return assembled(pieces, haut.seams(), sheet['maille'], {('dos', 'ourlet'): odd})


def lengths(sheet, a, shape=None, flare=0):
    """
    Longueurs que prend le tissu. `shape` : devant et dos moulés, dont la forme donne les longueurs ; `flare` : largeur gagnée
    à l'ourlet, en part de la largeur droite, depuis l'aisselle comme dans une robe trapèze.
    """
    flat, spans, m = a['flat'], a['spans'], sheet['buste']
    out = np.c_[haut.eased(sheet, PLAIN, flat, spans), np.zeros(len(flat))]
    for name in ('devant', 'dos'):
        run = slice(*spans[name])
        if shape is not None:
            out[run] = shape[run]
        else:
            low = m['aisselle'][1]
            out[run, 0] *= 1 + flare * np.clip((low - flat[run, 1]) / (low - m['ourlet'][1]), 0, 1)
    return out


def waistline(a):
    """Points du bas du corsage, du milieu du dos au milieu du dos en passant par le côté droit, le devant et le côté gauche."""
    front, back = a['marks']['devant']['ourlet'][0], a['marks']['dos']['ourlet'][0]
    half = len(back) // 2
    return np.concatenate([back[half:], front[::-1], back[:half + 1]])


def levelled(points, a, height):
    """Remet le bas du corsage à la hauteur de la taille : le tissu au-dessus suit, de moins en moins."""
    out = points.copy()
    for name in ('devant', 'dos'):
        run, rim = slice(*a['spans'][name]), a['marks'][name]['ourlet'][0]
        u, h = a['flat'][run].T
        order = np.argsort(a['flat'][rim, 0])
        lift = np.interp(u, a['flat'][rim, 0][order], (height - points[rim, 1])[order])
        out[run, 1] += lift * (1 - smooth(0, FLAT, h - a['flat'][rim, 1].min()))
    return out


class Skirt:
    """La jupe en arc de cercle, cousue point pour point à la taille d'un corsage déjà porté."""

    def __init__(self, sheet, worn, ring):
        ring = ring[np.r_[True, np.diff(ring) != 0]]  # aux coutures de côté, devant et dos partagent un point
        self.sheet, self.worn, self.ring, self.path = sheet, worn, ring, worn[ring]
        run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(self.path, axis=0), axis=1))]
        self.tour, self.share = run[-1], run / run[-1] - .5  # part du tour : 0 devant, ±.5 au dos
        middle = (self.path.min(0) + self.path.max(0)) / 2
        way = (self.path - middle)[:, [0, 2]]
        self.out = way / np.linalg.norm(way, axis=1)[:, None]

    def radius(self, turn):
        return self.tour / turn

    def around(self, share, offset):
        """Point au large de la taille, à la part `share` du tour."""
        x, z = (np.interp(share, self.share, self.path[:, k]) + offset * np.interp(share, self.share, self.out[:, i]) for i, k in enumerate((0, 2)))
        return x, z

    def joined(self, a, weld):
        """
        Corsage et jupe en un seul maillage à simuler. `known` : pour chaque point du patron, son rang dans ce maillage ;
        `held` : le corsage, qui ne bouge plus ; `same` : le dos de la jupe, fermé d'avance (voir robe.py).
        """
        turn, step = self.sheet['jupe']['droite'], self.sheet['mailleJupe']
        near, far, half = self.radius(turn), self.radius(turn) + self.sheet['longueur'], turn / 2
        at = self.share * turn
        side = lambda way, a, b: np.array([arc(r, way, way, 1)[0] for r in (a, b)])
        edges = [('taille', np.stack([near * np.sin(at), -near * np.cos(at)], 1)), ('dosG', side(half, near, far)), ('bas', arc(far, half, -half, 400)), ('dosD', side(-half, far, near))]
        counts = {'taille': None, **{e: round(length(path) / step) + 1 for e, path in edges[1:]}}
        flat, tris, quads, marks = meshed(edges, counts, step)
        n, first = len(self.worn), len(a['flat'])
        same = np.arange(n + len(flat))
        same[marks['dosD'][0][::-1] + n] = marks['dosG'][0] + n
        body = weld[a['tris']]
        solid = lambda faces: [f for f in ([*dict.fromkeys(int(weld[i]) for i in face)] for face in faces) if len(f) > 2]
        kept = (body[:, 0] != body[:, 1]) & (body[:, 1] != body[:, 2]) & (body[:, 0] != body[:, 2])
        faces = solid(a['faces']) + (quads + n).tolist() + (tris[2 * len(quads):] + n).tolist()
        return dict(
            tris=np.concatenate([body[kept], tris + n]), faces=faces, pairs=np.stack([self.ring, marks['taille'][0] + n], 1), same=same, skirt=flat,
            held=np.r_[np.ones(n), np.zeros(len(flat))], known=np.r_[weld, np.arange(len(flat)) + n],
            sheet=dict(flat=np.concatenate([a['flat'], flat]), tris=np.concatenate([a['tris'], tris + first]), spans={**a['spans'], 'jupe': (first, first + len(flat))}))

    def opened(self, b, turn):
        """
        Départ et longueurs d'une jupe dont le patron ouvre `turn` radians. Elle part en cône autour de la taille, dos fermé. Un cône
        trop ouvert se poserait sur les mains : au-delà de STEEP, le tissu en trop part déjà en vagues.
        """
        base, flat = self.sheet['jupe']['droite'], b['skirt']
        share, down = np.arctan2(flat[:, 0], -flat[:, 1]) / base, np.linalg.norm(flat, axis=1) - self.radius(base)
        full, lean = turn / (2 * np.pi), min(STEEP, turn / (2 * np.pi))
        # Une vague de hauteur a, répétée n fois autour du corps, allonge le tour de (a·n)²/4.
        swing = 2 * np.sqrt(max(0, full / lean - 1)) / WAVES
        x, z = self.around(share, down * lean * (1 + swing * np.cos(share * 2 * np.pi * WAVES)))
        way, far = share * 2 * np.pi, down + self.radius(turn)
        rest = np.stack([far * full * np.sin(way), -far * np.sqrt(max(0, 1 - full * full)), far * full * np.cos(way)], 1)
        return np.concatenate([self.worn, np.stack([x, self.sheet['taille'] - down * np.sqrt(1 - lean * lean), z], 1)]), np.concatenate([self.worn, rest])
