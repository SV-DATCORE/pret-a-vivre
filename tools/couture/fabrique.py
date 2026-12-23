# Coud les vêtements dans Blender et les écrit dans un fichier.   blender --background --python fabrique.py -- commande.json
# Commande : { corps, os, connu, sortie, piece: "hauts/tee", vues }. Lancer plutôt `node scripts/couture.mjs`.
# Une seule pièce par Blender : les volumes que le tissu heurte dépendent d'elle.
import json
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

import bas
import bustier
import ceinture
import haut
import jupes
import manches
import robe
import toile
import vestes
from cols import collar
from corps import BAND, Pelvis, Ring, WAIST
from couture import assembled, cloth, collider, fallen, meshed, settled
from escarpin import court
from fiches import BAS, COUPES, HAUTS, ROBE, TOILES
from etoffes import swatch
from fiches_vestiaire import BUSTIER, HAUTS_PLUS, JUPES, MAINS, MAINS_PROPRES, PANTALONS, VESTES
from fichier import mesh, read, write
from objets import shaded, wrapped
from passementerie import trimming
from souliers import MIDDLE, shoe
from tissus import weave

FRAMES = {'hauts': (40, 60), 'coupe': (25, 40), 'rentre': (30, 50), 'bas': (40, 60), 'veste': (50, 80), 'robe': (60, 90), 'jupe': (70, 110)}  # au moins, au plus
OPEN = .004  # une couture plus ouverte que cela, en mètres, est une couture ratée
STEP = 2e-5  # pas des écarts entre deux façons de porter un haut, en mètres : même valeur dans src/garment/tailoring.js

FINE = 5e-6  # pas des places d'une chaussure, en mètres : même valeur dans src/body/souliers.js
WIDE = 1e-5  # la même chose pour la ceinture, plus large : même valeur dans src/body/belt.js


def packed(a, points, weld):
    """Vêtement prêt pour src/forge/garment.js : points cousus, et pour chaque point du patron sa pièce et sa place à plat."""
    tris = weld[a['tris']]
    kept = (tris[:, 0] != tris[:, 1]) & (tris[:, 1] != tris[:, 2]) & (tris[:, 0] != tris[:, 2])
    piece = np.zeros(len(a['flat']), np.uint8)
    for rank, (start, end) in enumerate(a['spans'].values()):
        piece[start:end] = rank
    return dict(position=points.astype('<f4').ravel(), simTris=tris[kept].astype('<u4').ravel(), simIndex=weld.astype('<u4'),
                index=a['tris'][kept].astype('<u4').ravel(), pattern=a['flat'].astype('<f4').ravel(), piece=piece)


def under(flat, tris, spot):
    """Triangle du patron qui contient un point."""
    a, b, c = (flat[tris[:, k]] for k in range(3))
    side = lambda p, q: (q[:, 0] - p[:, 0]) * (spot[1] - p[:, 1]) - (q[:, 1] - p[:, 1]) * (spot[0] - p[:, 0])
    s = np.stack([side(a, b), side(b, c), side(c, a)], 1)
    hit = np.where((s >= 0).all(1) | (s <= 0).all(1))[0]
    if not len(hit):
        raise RuntimeError(f'Bouton hors du devant : {spot}')
    return tris[hit[0]]


def flattened(tree, a, points):
    """Reporte des points de l'espace sur le patron : pièce et coordonnées à plat de l'endroit du tissu le plus proche."""
    out, piece, rank = [], [], {name: i for i, name in enumerate(a['spans'])}
    for p in points:
        near, _, face, _ = tree.find_nearest(p.tolist())
        corners = a['tris'][face]
        q = a['worn'][corners]
        w = np.linalg.lstsq(np.vstack([q.T, np.ones(3)]), np.r_[np.array(near), 1], rcond=None)[0]
        out.append(w @ a['flat'][corners])
        piece.append(next(rank[n] for n, (s, e) in a['spans'].items() if s <= corners[0] < e))
    return np.array(out, '<f4').ravel(), np.array(piece, np.uint8)


def shifted(points, base):
    """Écart à la première façon de porter la pièce, en pas entiers."""
    steps = ((points - base) / STEP).round()
    if abs(steps).max() > 32767:
        raise RuntimeError(f'Un point est parti à {abs(points - base).max():.2f} m : la simulation a divergé.')
    return steps.astype('<i2').ravel()


def dressed(name, a, start, rest, stuff, frames, ridge=None, rounds=3, **held):
    """Une séance de simulation. Rend les points cousus et le rang de chaque point du patron parmi eux."""
    o = cloth(name, start, rest, a, stuff, **held)
    q, last, pace, calm = fallen(o, *frames)
    bpy.data.objects.remove(o)
    loose = held['pins'][a['pairs']].min(1) < .5 if 'pins' in held else slice(None)  # deux bords épinglés, sous la ceinture, ne se rejoignent qu'après
    gaps = np.r_[0, np.linalg.norm(q[a['pairs'][:, 0]] - q[a['pairs'][:, 1]], axis=1)[loose]] if np.isfinite(q).all() else np.full(1, np.inf)
    gap, apart = gaps.max(), (gaps > OPEN).sum()
    print(f'  {name} : {"calme" if calm else "bouge encore"} à l\'image {last}, {pace * 1000:.2f} mm par image, coutures à {gap * 1000:.1f} mm', flush=True)
    if gap > 2 * OPEN or apart > 2:  # un point seul, pincé sous un bras, est refermé par la soudure
        where = {str(seam): f'{gaps[1:][a["sewn"][loose] == seam].max() * 1000:.0f} mm' for seam in np.unique(a['sewn'][loose][gaps[1:] > OPEN])} if np.isfinite(gap) else 'le tissu a explosé'
        raise RuntimeError(f'{name} : une couture reste ouverte, la pièce n\'est pas gardée. {where}')
    return settled(a['tris'], a['pairs'], q, ridge, rounds)


def drapes(name, sheet, a, points, weld, body, lower):
    """Les autres coupes et le porté rentré, sur le même maillage : seuls les points changent de place. `lower` : points et triangles du bas déjà cousu."""
    flat, spans = a['flat'], a['spans']
    stiff, pelvis, skin = haut.stiffened(sheet, flat, spans), Pelvis(body[0], .84, 1.24), BVHTree.FromPolygons(body[0].tolist(), body[1].tolist())
    neck, belt, out = haut.tied(a['marks'], spans, flat), Ring(lower[0], WAIST + BAND - .006), {}
    trunk = np.zeros(len(flat), bool)
    for face in ('devant', 'dos'):
        trunk[slice(*spans[face])] = True
    # Une coupe moulée prend les longueurs de sa forme de départ, rentrée comprise ; les autres, et toutes les manches, celles du patron à plat.
    lengths = lambda ease, shape, belted: np.where(trunk[:, None] & ('moule' in ease), shape, np.c_[haut.eased(sheet, ease, flat, spans, belted), np.zeros(len(flat))])
    for cut, ease in COUPES.items():
        loose = points
        if cut != 'droite':
            shape = haut.moulded(points[weld], spans, a['pairs'], ease['moule'], skin) if 'moule' in ease else points[weld]
            loose, _ = dressed(f'{name} {cut}', a, shape, lengths(ease, shape, False), sheet['tissu'], FRAMES['coupe'], pins=neck, stiff=stiff)
            out[f'{cut}-libre'] = loose
        # Rentré, le haut passe dans le bas : celui-ci s'efface le temps de la séance, sinon il repousse le pan au-dehors.
        bpy.data.objects.remove(bpy.data.objects['bas'])
        start, held = haut.tucked(loose[weld], flat, spans, pelvis, ease['rentre']['blouson'])
        tight, rank = dressed(f'{name} {cut} rentré', a, start, lengths(ease, start, True), sheet['tissu'], FRAMES['rentre'], pins=np.maximum(held, neck), stiff=stiff)
        collider('bas', *lower, .002)
        tied = np.zeros(len(tight), bool)
        tied[rank[held]] = True
        out[f'{cut}-rentre'] = haut.lifted(tight, tied, belt, skin)
    return out


def make_top(name, joints, body, lower):
    sheet = HAUTS.get(name) or HAUTS_PLUS[name]
    a = assembled(haut.cut(sheet, joints), haut.seams(sheet))
    cuffs = dict(pins=haut.cuffed(a['spans'], a['flat'])) if 'tourPoignet' in sheet['manche'] else {}
    if 'bourre' in sheet['manche']:
        collider('bourre', *manches.stuffing(sheet['manche'], joints), .002, .2)
    points, weld = dressed(name, a, a['hung'], haut.eased(sheet, COUPES['droite'], a['flat'], a['spans']), sheet['tissu'], FRAMES['hauts'], stiff=haut.stiffened(sheet, a['flat'], a['spans']), light=12, **cuffs)
    a['worn'], tris = points[weld], a['tris']
    made = collar(sheet['col'], points[weld[haut.neckline(a['marks'])]], (a['worn'], tris), body)
    border, where = flattened(made['tree'], a, made['border'])
    front = slice(*a['spans']['devant'])
    ahead = tris[(tris >= front.start).all(1) & (tris < front.stop).all(1)]
    buttons = [weld[under(a['flat'], ahead, spot)] for spot in sheet.get('boutons', [])]
    part = packed(a, points, weld)
    if name in HAUTS_PLUS:
        part['piece'], place = haut.on_sheet(sheet, a['flat'], a['spans'])
        part['pattern'] = place.astype('<f4').ravel()
    if 'cran' in sheet['manche']:
        part['membre'] = limbs(sheet, joints, a)
    part['collar'] = dict(position=made['points'].astype('<f4').ravel(), index=made['tris'].astype('<u4').ravel(), lay=made['lay'].astype('<f4').ravel())
    part['border'] = dict(pattern=border, piece=where)
    part['buttons'] = np.array(buttons, '<u4').ravel()
    part['drapes'] = {key: shifted(p, points) for key, p in drapes(name, sheet, a, points, weld, body, lower).items()}
    return part


def make_jacket(name, joints, body, shirt):
    """Une veste, posée sur la chemise rentrée et le pantalon ; son col se rabat ensuite sur elle."""
    sheet = VESTES[name]
    worn = shirt['position'].reshape(-1, 3) + shirt['drapes']['droite-rentre'].reshape(-1, 3) * STEP
    collider('chemise', worn.astype(float), shirt['simTris'].reshape(-1, 3), .002)
    collider('col', shirt['collar']['position'].reshape(-1, 3).astype(float), shirt['collar']['index'].reshape(-1, 3), .001)
    a = assembled(vestes.cut(sheet, joints), haut.seams(sheet), sheet['maille'])
    points, weld = dressed(name, a, a['hung'], a['flat'], sheet['tissu'], FRAMES['veste'], light=14, rounds=6)
    a['worn'], tris = points[weld], a['tris']
    made = vestes.folded(sheet, points[weld[haut.neckline(a['marks'])]], (a['worn'], tris))
    front = slice(*a['spans']['devant'])
    ahead = tris[(tris >= front.start).all(1) & (tris < front.stop).all(1)]
    part = packed(a, points, weld)
    part['collar'] = dict(position=made['points'].astype('<f4').ravel(), index=made['tris'].astype('<u4').ravel(), lay=made['lay'].astype('<f4').ravel())
    part['border'] = dict(zip(('pattern', 'piece'), flattened(made['tree'], a, made['border'])))
    part['buttons'] = np.array([weld[under(a['flat'], ahead, spot)] for spot in sheet['boutons']], '<u4').ravel()
    return part


def limbs(sheet, joints, a):
    """Points de la manche qui bougent avec le bras. L'épaule d'une manche raglan, elle, suit le buste."""
    out, on_shoulder = np.zeros(len(a['flat']), np.uint8), manches.raglan(sheet, joints)[1]
    for name in ('mancheG', 'mancheD'):
        run = slice(*a['spans'][name])
        out[run] = ~on_shoulder(a['flat'][run])
    return out


def make_bustier(name, body, lower):
    """Le bustier : relevé sur le corps et sur le bas, comme un moulage. Il n'y a rien à faire tomber."""
    a = bustier.assembled(bustier.Bustier(BUSTIER, body[0], lower[0]))
    points, weld = settled(a['tris'], a['pairs'], a['hung'], None, 2)
    print(f'  {name} : moulé, {len(points)} points', flush=True)
    return packed(a, points, weld)


def make_dress(name, joints, body):
    """La robe : son corsage est moulé sur le corps, sa jupe tombe de la taille. Une séance par ampleur de jupe."""
    form = robe.Dress(ROBE, body[0])
    a = robe.assembled(form, meshed)
    whole, kept, rank = robe.closed(a)
    held, worn = robe.held(a)[kept], {}
    for cut, turn in ROBE['jupe'].items():
        start, rest = robe.reopened(form, a, turn)
        worn[cut], weld = dressed(f'{name} {cut}', whole, start[kept], rest[kept], ROBE['tissu'], FRAMES['robe'], pins=held, stiff=held, rounds=10)
    part = packed(a, worn['droite'], weld[rank])
    part['pattern'] = a['sheet'].astype('<f4').ravel()
    part['drapes'] = {f'{cut}-libre': shifted(p, worn['droite']) for cut, p in worn.items() if cut != 'droite'}
    return part


def make_straight(name, joints, body):
    """La toile droite : d'un seul tenant des épaules aux chevilles, une séance par coupe."""
    sheet = TOILES[name]
    a, skin, worn = toile.straight(sheet, joints), BVHTree.FromPolygons(body[0].tolist(), body[1].tolist()), {}
    for cut, ease in sheet['coupes'].items():
        if 'moule' in ease:
            start = haut.moulded(worn['droite'][weld], a['spans'], a['pairs'], ease['moule'], skin)
            rest = toile.lengths(sheet, a, start)
        else:
            start, rest = a['hung'], toile.lengths(sheet, a, None, ease['evase'])
        worn[cut], weld = dressed(f'{name} {cut}', a, start, rest, sheet['tissu'], FRAMES['robe'], light=0 if 'moule' in ease else 12)
    part = packed(a, worn['droite'], weld)
    part['drapes'] = {cut: shifted(p, worn['droite']) for cut, p in worn.items() if cut != 'droite'}
    return part


def make_flared(name, joints, body):
    """La toile évasée : un corsage moulé sur le mannequin, puis une jupe cousue à sa taille, une séance par ampleur."""
    sheet, skin = TOILES[name], BVHTree.FromPolygons(body[0].tolist(), body[1].tolist())
    a = toile.bodice(sheet, joints)
    points, weld = dressed(f'{name} corsage', a, a['hung'], toile.lengths(sheet, a), sheet['tissu'], FRAMES['hauts'], light=12)
    shape = haut.moulded(toile.levelled(points[weld], a, sheet['taille']), a['spans'], a['pairs'], sheet['moule'], skin)
    ring = np.zeros(len(shape))
    ring[toile.waistline(a)] = 1
    points, weld = dressed(f'{name} corsage moulé', a, shape, toile.lengths(sheet, a, shape), sheet['tissu'], FRAMES['coupe'], pins=ring)
    form = toile.Skirt(sheet, points, weld[toile.waistline(a)])
    b = form.joined(a, weld)
    whole, kept, rank = robe.closed(b)
    held, worn = b['held'][kept], {}
    for cut, turn in sheet['jupe'].items():
        start, rest = form.opened(b, turn)
        worn[cut], sewn = dressed(f'{name} {cut}', whole, start[kept], rest[kept], sheet['tissu'], FRAMES['jupe'], pins=held, stiff=held, rounds=10)
    part = packed(b['sheet'], worn['droite'], sewn[rank][b['known']])
    part['drapes'] = {cut: shifted(p, worn['droite']) for cut, p in worn.items() if cut != 'droite'}
    return part


def make_bottom(name, joints, body, stuff=None):
    sheet = BAS.get(name) or PANTALONS[name]
    sheet = dict(sheet, tissu=dict(stuff, soi=True)) if stuff else sheet
    a = assembled(bas.cut(sheet, body[0]), bas.seams())
    rest, held = bas.pressed(a['flat'], a['spans'], sheet['pli']), bas.held(a['flat'])
    points, weld = dressed(name, a, a['hung'], rest, sheet['tissu'], FRAMES['bas'], bas.creased(sheet, a['flat']), pins=held, stiff=bas.stiffened(sheet, a['flat'], a['spans'], a['marks']), light=12)
    return packed(a, points, weld)


def make_skirt(name, joints, body, stuff=None):
    """Une jupe : ses panneaux ou ses volants, tenus par la ceinture. Une traîne se pose sur le sol."""
    sheet = dict(JUPES[name], **(dict(tissu=stuff) if stuff else {}))
    a = jupes.sewn(sheet, body[0])
    if a['hung'][:, 1].min() < .12:
        collider('sol', *jupes.ground(), .001, 2)
    held, stiff = jupes.held(a), jupes.stiffened(a, sheet)
    whole, kept, rank = jupes.closed(a)
    points, weld = dressed(name, whole, a['hung'][kept], a['rest'][kept], sheet['tissu'], FRAMES['jupe'], pins=held[kept], stiff=stiff[kept], rounds=6)
    return packed(a, points, weld[rank])


def make_hand(name, joints, known, body):
    """
    Le tombé d'une pièce dans une autre main (`godets-fluide`) : mêmes patrons, même maillage, autre tissu. On ne garde que l'écart avec la première.
    """
    kind, hand = name.rsplit('-', 1)
    stuff = MAINS_PROPRES.get(name, MAINS[hand])
    if kind == 'robe':
        base, form = sewn_before(known, 'hauts/robe', 'Une main se mesure sur la robe'), robe.Dress(ROBE, body[0])
        a = robe.assembled(form, meshed)
        whole, kept, _ = robe.closed(a)
        held, first, out = robe.held(a)[kept], base['position'].reshape(-1, 3), {}
        for cut, turn in ROBE['jupe'].items():
            start, rest = robe.reopened(form, a, turn)
            worn, _ = dressed(f'{name} {cut}', whole, start[kept], rest[kept], dict(stuff), FRAMES['robe'], pins=held, stiff=held, rounds=10)
            out[f'{cut}-libre'] = shifted(matched(worn, first), first)
        return out
    family = 'jupes' if kind in JUPES else 'pantalons'
    base = sewn_before(known, f'{family}/{kind}', 'Une main se mesure sur la pièce')
    made = (make_skirt if family == 'jupes' else make_bottom)(kind, joints, body, stuff)
    if not np.array_equal(made['simIndex'], base['simIndex']):
        raise RuntimeError(f'{name} : le maillage a changé, recoudre {family}/{kind} avant.')
    first = base['position'].reshape(-1, 3)
    return {'droite-libre': shifted(matched(made['position'].reshape(-1, 3), first), first)}


def matched(points, first):
    if len(points) != len(first):
        raise RuntimeError(f'{len(points)} points au lieu de {len(first)} : le maillage a changé.')
    return points


def make_shoe(name, body):
    """Une chaussure gauche ; l'application en tire la droite."""
    return {part: shaded(volume, 38, MIDDLE, FINE) for part, volume in (court(body) if name == 'escarpin' else shoe(name)).items()}


def make_belt(trousers):
    """La ceinture, serrée sur le pantalon déjà cousu."""
    points = trousers['position'].reshape(-1, 3).astype(float)
    return {part: shaded(volume, 38, ceinture.MIDDLE, WIDE) for part, volume in ceinture.belt(points).items()}


def shod(made):
    """Les deux pieds chaussés, pour que l'ourlet se pose dessus."""
    points, tris = wrapped(np.concatenate([made[part]['position'].reshape(-1, 3) for part in ('dessus', 'semelle')]) * FINE + MIDDLE)
    collider('piedG', points, tris, .001, 0)
    collider('piedD', points * [-1, 1, 1], tris[:, ::-1], .001, 0)


def sewn_before(known, address, why):
    """Une pièce déjà cousue, dont la suivante a besoin."""
    family, name = address.split('/')
    if name not in known.get(family, {}):
        raise RuntimeError(f'{why} : coudre {address} avant.')
    return known[family][name]


def make(address, joints, known, body):
    family, name = address.split('/')
    if family == 'tissus':
        return weave(name)
    if family == 'etoffes':
        return swatch(name)
    if family == 'passementerie':
        return trimming(name)
    if family == 'mains':
        if name.startswith('large'):
            shod(sewn_before(known, 'souliers/derby', 'Le pantalon tombe sur la chaussure'))
        return make_hand(name, joints, known, body)
    if family == 'souliers':
        return make_shoe(name, body)
    if family == 'toiles':
        return (make_straight if name == 'droite' else make_flared)(name, joints, body)
    if family == 'jupes':
        return make_skirt(name, joints, body)
    if family == 'ceinture':
        return make_belt(sewn_before(known, 'bas/trousers', 'La ceinture se mesure sur le pantalon'))
    if name in ('trousers', 'large'):
        shod(sewn_before(known, 'souliers/derby', 'Le pantalon tombe sur la chaussure'))
    if family in ('bas', 'pantalons'):
        return make_bottom(name, joints, body)
    if name == 'robe':
        return make_dress(name, joints, body)
    lower = sewn_before(known, 'bas/shorts' if name == 'maillot' else 'bas/trousers', 'Le haut tombe par-dessus le bas')
    worn = lower['position'].reshape(-1, 3).astype(float), lower['simTris'].reshape(-1, 3)
    if name == 'bustier':
        return make_bustier(name, body, worn)
    collider('bas', *worn, .002)
    if family == 'vestes':
        return make_jacket(name, joints, body, sewn_before(known, 'hauts/chemise', 'La veste se pose sur la chemise'))
    return make_top(name, joints, body, worn)


def main(order):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.gravity = (0, -9.81, 0)
    started, address, skin = time.time(), order['piece'], read(order['corps'])
    family, name = address.split('/')
    body = mesh(skin['figure'])
    if family != 'passementerie':  # un nœud ou un volant se coud à part, loin du mannequin
        collider('corps', *body)
        collider('mains', *mesh(skin['hands']))
    part = make(address, order['os'], read(order['connu']) if order.get('connu') else {}, body)
    write(order['sortie'], {family: {name: part}})
    print(f'cousu {address} : {time.time() - started:.0f} s', flush=True)
    if family in ('bas', 'hauts', 'jupes', 'pantalons', 'toiles', 'vestes') and order.get('vues'):
        from vues import picture
        try:
            picture(part, name, order['vues'], STEP)
        except Exception as trouble:  # la pièce est déjà écrite : une photo ratée, quelle qu'en soit la raison, ne la fait pas perdre
            print(f'photos de {address} ratées : {trouble}', flush=True)


if __name__ == '__main__':
    with open(sys.argv[sys.argv.index('--') + 1], encoding='utf-8') as f:
        main(json.load(f))
