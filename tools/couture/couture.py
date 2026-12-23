# De la pièce à plat au vêtement porté : maillage, assemblage autour du corps, couture et tombé par la simulation de tissu de Blender.
import bpy
import numpy as np
from mathutils.geometry import delaunay_2d_cdt

from patron import SEAM, length, sampled

LAID = 2  # image où le tissu prend les longueurs du patron : tout de suite, car à mi-chemin une pièce retournée n'aurait plus de largeur


def counted(edges, seams, name, step=SEAM):
    """Nombre de points de chaque bord. Deux bords cousus ensemble en ont autant l'un que l'autre."""
    return {edge: seams.get((name, edge)) or max(2, round(length(path) / step) + 1) for edge, path in edges}


def meshed(edges, counts, step=SEAM):
    """
    Maille une pièce : points réguliers sur le contour, quadrillage dans le droit-fil à l'intérieur, triangles entre les deux.
    Le biais du tissu n'existe pour Blender que sur des mailles carrées. Une colonne passe toujours par `u` = 0 : le pli repassé.
    Un bord compté `None` garde ses propres points.
    Rend les points, les triangles, les carrés (rangés deux triangles par carré en tête de liste) et les bords.
    """
    outline, marks = [], {}
    for edge, path in edges:
        points = path if counts[edge] is None else sampled(path, counts[edge])
        start = len(outline)
        outline.extend(points[:-1])
        marks.setdefault(edge, []).append(np.arange(start, start + len(points)))
    outline = np.array(outline)
    n = len(outline)
    marks = {edge: [m % n for m in runs] for edge, runs in marks.items()}
    lo, hi = np.floor(outline.min(0) / step).astype(int), np.ceil(outline.max(0) / step).astype(int)
    grid = np.stack(np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1), indexing='ij'), 2)
    inside = grid.reshape(-1, 2) * step
    a, b = outline, np.roll(outline, -1, 0)
    # Loin du bord d'au moins une demi-maille, et du bon côté (règle du nombre de croisements).
    d = b - a
    t = np.clip(((inside[:, None] - a) * d).sum(2) / (d * d).sum(1), 0, 1)
    away = np.linalg.norm(inside[:, None] - a - d * t[..., None], axis=2).min(1)
    crosses = ((a[:, 1] > inside[:, 1:2]) != (b[:, 1] > inside[:, 1:2])) & (inside[:, :1] < d[:, 0] * (inside[:, 1:2] - a[:, 1]) / np.where(d[:, 1] == 0, 1e-12, d[:, 1]) + a[:, 0])
    kept = (crosses.sum(1) % 2 == 1) & (away > step * .55)
    rank = np.full(len(inside), -1)
    rank[kept] = n + np.arange(kept.sum())
    rank = rank.reshape(grid.shape[:2])
    corners = np.stack([rank[:-1, :-1], rank[1:, :-1], rank[1:, 1:], rank[:-1, 1:]], 2).reshape(-1, 4)
    quads = corners[(corners >= 0).all(1)]
    points = np.concatenate([outline, inside[kept]])
    ties = [(i, (i + 1) % n) for i in range(n)] + [(q[k], q[(k + 1) % 4]) for q in quads.tolist() for k in range(4)]
    v, _, f, *_ = delaunay_2d_cdt([tuple(p) for p in points], ties, [], 1, 1e-7)
    if len(v) != len(points):
        raise RuntimeError(f'Contour croisé : {len(points)} points donnés, {len(v)} rendus.')
    v, f = np.array(v), np.array(f)
    e1, e2 = v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]
    turn = e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]
    f = np.where(turn[:, None] > 0, f, f[:, ::-1])
    # Les triangles tombés dans un carré cèdent la place à ses deux moitiés, coupées en alternance.
    halves = set()
    for q in quads.tolist():
        for k in range(4):
            halves.add(tuple(sorted(q[:k] + q[k + 1:])))
    rim = np.array([t for t in f.tolist() if tuple(sorted(t)) not in halves], int).reshape(-1, 3)
    odd = (np.round(v[quads[:, 0]] / step).astype(int).sum(1) % 2)[:, None] if len(quads) else np.zeros((0, 1), int)
    one, two = np.where(odd, quads[:, [0, 1, 2]], quads[:, [0, 1, 3]]), np.where(odd, quads[:, [0, 2, 3]], quads[:, [1, 2, 3]])
    return v, np.concatenate([np.stack([one, two], 1).reshape(-1, 3), rim]), quads, marks


def assembled(pieces, seams, step=SEAM, fixed=None):
    """
    Réunit les pièces en un seul maillage. `pieces` : {nom: (bords, pose, envers)} ; `pose` place un point à plat autour du corps.
    `seams` : [(pièce, bord), (pièce, bord), sens]. Rend points à plat, points posés, triangles, faces du tissu
    (carrés et triangles de bord), paires cousues et tranches. `fixed` : nombre de points imposé à certains bords.
    """
    shared = dict(fixed or {})
    for a, b, _ in seams:
        paths = [dict(pieces[p][0])[e] for p, e in (a, b)]
        n = max(2, round(max(map(length, paths)) / step) + 1)
        shared[a] = shared[b] = n
    flat, hung, tris, faces, spans, marks, start = [], [], [], [], {}, {}, 0
    for name, (edges, pose, wrong) in pieces.items():
        v, f, quads, m = meshed(edges, counted(edges, shared, name, step), step)
        flat.append(v)
        hung.append(pose(v))
        turned = lambda t: (t[:, ::-1] if wrong else t) + start
        tris.append(turned(f))
        faces += turned(quads).tolist() + turned(f[2 * len(quads):]).tolist()
        spans[name] = (start, start + len(v))
        marks[name] = {edge: [run + start for run in runs] for edge, runs in m.items()}
        start += len(v)
    pairs, names = [], []
    for (pa, ea), (pb, eb), same in seams:
        a, b = marks[pa][ea][0], marks[pb][eb][0]
        pairs.append(np.stack([a, b if same else b[::-1]], 1))
        names += [f'{pa} {ea} / {pb} {eb}'] * len(a)
    return dict(flat=np.concatenate(flat), hung=np.concatenate(hung), tris=np.concatenate(tris), faces=faces, pairs=np.concatenate(pairs), sewn=np.array(names), spans=spans, marks=marks)


def collider(name, points, triangles, thickness=.003, friction=1):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points.tolist(), [], triangles.tolist())
    o = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(o)
    o.modifiers.new('Collision', 'COLLISION')
    o.collision.thickness_outer, o.collision.thickness_inner, o.collision.cloth_friction = thickness, .02, friction
    return o


def weighted(o, name, weights):
    group = o.vertex_groups.new(name=name)
    for w in np.unique(weights[weights > 0]):
        group.add(np.where(weights == w)[0].tolist(), float(w), 'REPLACE')
    return name


def surface(points, triangles):
    e1, e2 = points[triangles[:, 1]] - points[triangles[:, 0]], points[triangles[:, 2]] - points[triangles[:, 0]]
    return float(np.linalg.norm(np.cross(e1, e2), axis=1).sum() / 2)


def cloth(name, start, rest, a, stuff, pins=None, stiff=None, light=0):
    """
    Objet tissu. `rest` : le patron, dont les longueurs font naître les plis ; `a` : assemblage, avec ses fils de couture.
    `pins` : points tenus en place ; `stiff` : points doublés d'une toile, plus raides. `light` : images sans pesanteur, le temps de coudre.
    `stuff` : matière ; `masse` en kilos par mètre carré.
    Le maillage de base passe de la mise en place au patron, et le tissu en prend les longueurs à l'image LAID,
    d'un seul coup : à mi-chemin entre les deux, une manche n'aurait plus aucune longueur juste. Le réglage prévu
    pour cela (forme de repos) est sans effet dans Blender 5.3. Un point tenu suivrait alors le patron : on l'attache donc
    par un fil à un point fixe.
    """
    n, anchored = len(start), np.where(pins > .5)[0] if pins is not None else np.zeros(0, int)
    threads = np.concatenate([a['pairs'], np.stack([anchored, n + np.arange(len(anchored))], 1)]).astype(int)
    rest = np.c_[rest, np.zeros((n, 3 - rest.shape[1]))]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(np.concatenate([start, start[anchored]]).tolist(), [tuple(p) for p in threads.tolist()], a['faces'])
    o = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(o)
    o['points'] = n
    o.shape_key_add(name='porté', from_mix=False)
    key = o.shape_key_add(name='patron', from_mix=False)
    key.data.foreach_set('co', np.concatenate([rest, start[anchored]]).ravel())
    for frame, value in ((1, 0), (LAID, 1)):
        key.value = value
        key.keyframe_insert('value', frame=frame)
    mod = o.modifiers.new('Tissu', 'CLOTH')
    s, c = mod.settings, mod.collision_settings
    s.use_dynamic_mesh = True
    # Dans Blender, la masse est celle d'un point, en grammes : elle dépend donc de la finesse du maillage.
    # Un tissu à son vrai poids est léger : sous 25 pas de calcul par image, il tremble sans jamais se poser.
    s.quality, s.mass, s.air_damping = stuff.get('qualite', 28), stuff['masse'] * 1000 * surface(rest, a['tris']) / n, 2
    s.bending_model = 'ANGULAR'
    s.tension_stiffness = s.compression_stiffness = stuff['tension']
    s.shear_stiffness, s.bending_stiffness = stuff['biais'], stuff['flexion']
    s.tension_damping = s.compression_damping = 12
    s.shear_damping, s.bending_damping = 4, .5
    s.use_sewing_springs, s.sewing_force_max = len(threads) > 0, stuff.get('couture', 2)
    c.use_collision, c.distance_min, c.collision_quality = True, .002, 4
    c.use_self_collision, c.self_distance_min = stuff.get('soi', False), .003
    if light:
        path = 'modifiers["Tissu"].settings.effector_weights.gravity'
        for frame, value in ((1, 0), (light, 0), (light * 2, 1)):
            s.effector_weights.gravity = value
            o.keyframe_insert(path, frame=frame)
    if len(anchored):
        s.vertex_group_mass = weighted(o, 'PIN_Cloth', np.r_[np.zeros(n), np.ones(len(anchored))])
    if stiff is not None:
        s.vertex_group_bending, s.bending_stiffness_max = weighted(o, 'STIFF_High', np.r_[stiff, np.zeros(len(anchored))]), stuff['flexion'] * 14
    return o


def positions(o):
    evaluated = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    out = np.empty(len(evaluated.data.vertices) * 3)
    evaluated.data.vertices.foreach_get('co', out)
    return out.reshape(-1, 3)[:o['points']]


def fallen(o, least, most, calm=.0004):
    """Joue la simulation jusqu'à ce que presque plus rien ne bouge, entre `least` et `most` images. Rend les points, l'image d'arrêt, l'allure des plus rapides, et s'ils se sont posés."""
    scene, cache, last, pace = bpy.context.scene, o.modifiers['Tissu'].point_cache, None, 0
    scene.frame_start, scene.frame_end = 1, most
    cache.frame_start, cache.frame_end = 1, most
    # L'air s'épaissit une fois le tissu tombé : il finit de se poser sans osciller.
    for frame, value in ((least - 10, 2), (least, 8)):
        o.modifiers['Tissu'].settings.air_damping = value
        o.keyframe_insert('modifiers["Tissu"].settings.air_damping', frame=frame)
    for f in range(1, most + 1):
        scene.frame_set(f)
        now = positions(o)
        if f >= least:
            pace = float(np.percentile(np.linalg.norm(now - last, axis=1), 98))
            if pace < calm:
                break
        last = now
    return now, f, pace, pace < calm


def settled(tris, pairs, points, ridge=None, rounds=3, k=.5):
    """
    Ferme les coutures et efface le tremblement de la simulation sans rétrécir le vêtement (lissage aller-retour).
    `ridge` : points d'une arête vive, qui ne se lissent que le long d'elle.
    """
    def joined(p):
        root = np.arange(len(p))
        for i, j in pairs:
            while root[i] != i: i = root[i]
            while root[j] != j: j = root[j]
            root[max(i, j)] = min(i, j)
        for i in range(len(root)):
            root[i] = root[root[i]]
        return root
    root = joined(points)
    ids, weld = np.unique(root, return_inverse=True)
    count = np.bincount(weld)[:, None]
    mean = lambda v: np.stack([np.bincount(weld, v[:, c]) for c in range(3)], 1) / count
    p, w = mean(points), weld[tris]
    links = np.unique(np.sort(np.concatenate([w[:, [0, 1]], w[:, [1, 2]], w[:, [2, 0]]]), axis=1), axis=0)
    links = links[links[:, 0] != links[:, 1]]
    sharp = np.zeros(len(ids), bool)
    if ridge is not None:
        sharp[weld[ridge]] = True
    ways = [(a[ok], b[ok]) for a, b in (links.T, links.T[::-1]) for ok in [~sharp[a] | sharp[b]]]
    degree = np.maximum(sum(np.bincount(a, minlength=len(ids)) for a, _ in ways), 1)[:, None]
    def drawn(v, by):
        s = np.zeros_like(v)
        for a, b in ways:
            for c in range(3):
                s[:, c] += np.bincount(a, v[b, c], len(ids))
        return v + by * (s / degree - v)
    for _ in range(rounds):
        p = drawn(drawn(p, k), -k * 1.04)
    return p, weld
