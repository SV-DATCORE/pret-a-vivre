# Blender : façonne le mannequin de vitrine à partir d'un corps humain libre de droits (MakeHuman, CC0).
# Lancé par `node scripts/mannequin.mjs`, qui fournit les os du studio. Sortie : tools/mannequin/mannequin.bin.
import json, os, struct, sys
import bpy, bmesh
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from champ import FAR, ball, blur, field_of, normals, smin, soothed, step, surface, window
from planche import picture
from pose import ARM, make, posed
from source import compose

BODY = dict(slim=.6, tall=.95, ideal=1., cup=.85, stature=1.807)
ANKLE = .07


def curve(pairs):
    """Interpolation monotone (Fritsch-Carlson) : passe par chaque repère sans dépasser ni marquer d'arête."""
    xs, ys = np.array(pairs, float).T
    h = np.diff(xs)
    d = np.diff(ys) / h
    inner = [0 if a * b <= 0 else 3 * (p + q) / ((2 * q + p) / a + (q + 2 * p) / b) for a, b, p, q in zip(d, d[1:], h, h[1:])]
    m = np.array([d[0], *inner, d[-1]])

    def f(x):
        i = np.clip(np.searchsorted(xs, x) - 1, 0, len(h) - 1)
        t = (x - xs[i]) / h[i]
        y = ys[i] * (1 + 2 * t) * (1 - t) ** 2 + h[i] * m[i] * t * (1 - t) ** 2 + ys[i + 1] * t * t * (3 - 2 * t) + h[i] * m[i + 1] * t * t * (t - 1)
        return np.where(x < xs[0], ys[0] + m[0] * (x - xs[0]), np.where(x > xs[-1], ys[-1] + m[-1] * (x - xs[-1]), y))
    return f


def settled(p, joints, rest, arms):
    """Amène les articulations du corps humain sur celles du studio. Le tronc recule pour se centrer dans les vêtements."""
    side, q = np.sign(p[:, 0]), np.abs(p) * [1, 0, 0] + p * [0, 1, 1]
    a0, e0, w0 = joints['arm'], joints['fore'], joints['hand']
    a1, e1, w1 = (np.array(rest[k]) for k in ('armL', 'foreL', 'handL'))
    size = np.linalg.norm
    upper0, fore0, upper1, fore1 = size(e0 - a0), size(w0 - e0), size(e1 - a1), size(w1 - e1)
    t = (q[:, :2] - a0[:2]) @ ARM[:2]
    longer = curve([(-.2, -.2), (0, 0), (upper0, upper1), (upper0 + fore0, upper1 + fore1), (upper0 + fore0 + .3, upper1 + fore1 + .3)])(t) - t
    drop = a1[1] - a0[1]
    height = curve([(0, 0), (joints['foot'][1], rest['footL'][1]), (joints['shin'][1], rest['shinL'][1]), (joints['thigh'][1], rest['thighL'][1] - .002),
                    (1.1, 1.1), (1.3, 1.3), (a0[1], a1[1]), (1.6, 1.6 + drop * .3), (1.9, 1.9)])
    depth = curve([(0, -.0145), (.55, -.0145), (.75, -.024), (.87, -.029), (.99, -.02), (1.08, -.026), (1.14, -.034), (1.2, -.036), (1.32, -.034),
                   (1.4, -.0285), (a0[1], -.028), (1.56, -.024), (1.8, -.024)])
    # Les jambes se rapprochent un peu, les épaules s'écartent jusqu'à la carrure du studio.
    closer = .007 * step(.95, .72, q[:, 1]) * step(0, .035, q[:, 0])
    wide = step(.03, a0[0], q[:, 0]) * step(1.2, 1.4, q[:, 1]) * step(1.58, 1.5, q[:, 1]) * (a1[0] - a0[0])
    y, z = height(q[:, 1]), q[:, 2] + depth(q[:, 1])
    # Un cou de mannequin : sept pour cent plus fin que le vrai.
    fine, axis = 1 - .075 * step(1.475, 1.525, y), curve([(1.45, -.022), (1.55, -.006), (1.62, .004)])(y)
    body = np.stack([(q[:, 0] - closer + wide) * fine, y, axis + (z - axis) * fine], 1)
    arm = np.stack([q[:, 0] + a1[0] - a0[0] + ARM[0] * longer, q[:, 1] + drop + ARM[1] * longer, q[:, 2] + a1[2] - a0[2]], 1)
    return (body + (arm - body) * arms[:, None]) * np.stack([side, np.ones_like(side), np.ones_like(side)], 1)


def subdivided(points, faces):
    """La vraie surface lisse du modèle, une subdivision plus loin."""
    o = make('fin', points, faces)
    o.modifiers.new('s', 'SUBSURF').levels = 1
    mesh = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    return np.array([v.co[:] for v in mesh.vertices]), [list(f.vertices) for f in mesh.polygons]


def powers(d, order=6):
    """Polynômes sur la sphère, pairs en x : assez pour un crâne lisse, trop peu pour un visage."""
    x, y, z = d.T
    return np.stack([x ** i * y ** j * z ** k for i in range(0, order + 1, 2) for j in range(order + 1) for k in range(order + 1) if i + j + k <= order], 1)


def skull(p, part):
    """Le crâne du modèle sans oreilles, nez ni lèvres : centre, rayon dans chaque direction et enveloppe."""
    q = p[part > .5]
    top = q[:, 1].max()
    temple, below = abs(q[q[:, 1] > top - .075, 0]).max(), top - q[:, 1]
    ear = (abs(q[:, 0]) > temple * .9) & (below > .07) & (below < .165)
    face = (abs(q[:, 0]) < .032) & (below > .095) & (below < .2) & (q[:, 2] > q[:, 2].mean())
    bm = bmesh.new()
    for c in q[~ear & ~face]:
        bm.verts.new(c)
    bmesh.ops.convex_hull(bm, input=bm.verts)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=5, use_grid_fill=True)
    hull = np.array([v.co[:] for v in bm.verts])
    bm.free()
    center = np.array([0, *(hull.max(0) + hull.min(0))[1:] / 2])
    d = np.concatenate([hull - center, (hull - center) * [-1, 1, 1]])
    away = np.linalg.norm(d, axis=1)
    d /= away[:, None]
    # Chaque direction compte autant, quelle que soit la densité du maillage.
    _, cell, count = np.unique(np.round(d * 7).astype(int), axis=0, return_inverse=True, return_counts=True)
    w = 1 / np.sqrt(count[cell.ravel()])
    a = powers(d) * w[:, None]
    k = np.linalg.solve(a.T @ a + 1e-3 * np.eye(a.shape[1]), a.T @ (away * w))
    return center, lambda u: powers(u) @ k, hull


def beheaded(points, faces, at, normal):
    """Corps sans tête, refermé à l'intérieur du cou. Bouche et paupières partent avec la tête."""
    mesh = bpy.data.meshes.new('tronc')
    mesh.from_pydata([tuple(p) for p in points], [], faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=at, plane_no=normal, clear_outer=True)
    seen, stack = set(), [min(bm.verts, key=lambda v: v.co.y)]
    while stack:
        v = stack.pop()
        if v not in seen:
            seen.add(v)
            stack += [e.other_vert(v) for e in v.link_edges]
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v not in seen], context='VERTS')
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.verts.index_update()
    if any(e.is_boundary for e in bm.edges):
        raise RuntimeError('Le tronc reste ouvert : la coupe du cou est à revoir.')
    out = np.array([v.co[:] for v in bm.verts]), [[v.index for v in f.verts] for f in bm.faces]
    bm.free()
    return out


def with_head(a, center, radius, hull):
    """Fond dans le cou une tête sans visage : le profil du vrai crâne, la largeur d'un œuf."""
    chin, top, back, brow = hull[:, 1].min(), hull[:, 1].max(), hull[:, 2].min(), hull[:, 2].max()
    s, grid = window(np.array([-.13, chin - .06, -.2]), np.array([.13, 1.855, .2]))
    q = np.stack(grid, -1).reshape(-1, 3) - center
    away = np.linalg.norm(q, axis=1)
    real = ((away - radius(q / np.maximum(away, 1e-6)[:, None])) * .96).reshape(grid[0].shape)
    oval = smin(ball((0, top - .0855, (back + brow) / 2 - .008), (.0765, .087, (brow - back) / 2 + .001), grid), ball((0, chin + .066, brow - .062), (.0535, .0735, .0625), grid), .075)
    out = a.copy()
    out[s] = smin(a[s], np.clip(.4 * real + .6 * oval, -FAR, FAR).astype(np.float32), .034)
    for at, r, sigma in (([0, chin + .01, center[2] - .01], .075, .0075), ([0, chin + .055, back + .03], .075, .010), ([0, chin + .03, back + .045], .07, .008)):
        out = soothed(out, at, r, sigma)
    return out


def sculpted(rest):
    """Champ de distance du mannequin, et surface humaine posée d'où viennent les mains."""
    points, faces, joints = compose(**BODY)
    p, at, arms, headed = posed(points, faces, joints, rest)
    p = settled(p, at, rest, arms)
    fine, quads = subdivided(p, faces)
    center, radius, hull = skull(p, headed)
    v, t = beheaded(fine, quads, (0, hull[:, 1].min() + .026, .02), (0, .80, .60))
    a = field_of(v, t)
    a = blur(np.minimum(a, a[::-1]), .003)
    # Une peau de vitrine : ni mamelons, ni nombril, ni plis. Les repères suivent le corps.
    x, y, z = v.T
    bust = v[(x > .03) & (x < .16) & (y > 1.2) & (y < 1.42)]
    tip, crotch = bust[bust[:, 2].argmax()], y[(abs(x) < .004) & (y > .7) & (y < 1)].min()
    belly = z[(abs(x) < .01) & (y > 1.02) & (y < 1.16)].max()
    for s in (1, -1):
        for where, r, sigma in ((tip * [s, 1, 1], .085, .015), (tip * [s, 1, 1], .06, .013), ([s * .175, 1.36, .02], .06, .008)):
            a = soothed(a, where, r, sigma)
    for where, r, sigma in (([0, 1.09, belly], .06, .009), ([0, crotch + .03, .02], .075, .010), ([0, crotch + .07, -.085], .085, .012), ([0, crotch + .02, -.04], .06, .009),
                            ([0, 1.46, .02], .07, .006), ([0, 1.2, .09], .15, .008), ([0, 1.0, .09], .13, .008), ([0, 1.15, -.09], .16, .007)):
        a = soothed(a, where, r, sigma)
    return with_head(a, center, radius, hull), fine, quads


def cut(o, at, normal, among=lambda c: True):
    """Coupe franche : retire ce qui dépasse du plan du côté de `normal`, parmi les sommets choisis."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    ok = {v for v in bm.verts if among(v.co)}
    geom = [*ok, *(e for e in bm.edges if ok.issuperset(e.verts)), *(f for f in bm.faces if ok.issuperset(f.verts))]
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=at, plane_no=normal, clear_outer=True)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()


def arrays(o):
    return np.array([v.co[:] for v in o.data.vertices], np.float32), np.array([f.vertices[:] for f in o.data.polygons], np.uint32)


def twinned(o):
    """Recopie la moitié gauche à droite et soude le milieu : le corps est symétrique au sommet près."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    for v in bm.verts:
        v.co.x = 0 if v.co.x < 4e-4 else v.co.x
    twin = bmesh.ops.duplicate(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:])['geom']
    for v in twin:
        if isinstance(v, bmesh.types.BMVert):
            v.co.x *= -1
    bmesh.ops.reverse_faces(bm, faces=[f for f in twin if isinstance(f, bmesh.types.BMFace)])
    bmesh.ops.remove_doubles(bm, verts=[v for v in bm.verts if v.co.x == 0], dist=2e-4)
    if any(e.is_boundary and abs(e.verts[0].co.x) < .3 and e.verts[0].co.y > ANKLE + .01 for e in bm.edges):
        raise RuntimeError('La peau du mannequin est percée.')
    bm.to_mesh(o.data)
    bm.free()


def skin(a, wrist):
    o = make('peau', *surface(a))
    cut(o, (0, 0, 0), (-1, 0, 0))
    cut(o, wrist - ARM * .001, ARM, lambda c: c.x > .3)
    cut(o, (0, ANKLE, 0), (0, -1, 0))
    twinned(o)
    v, t = arrays(o)
    off, n = normals(a, v.astype(float))
    print('peau', len(v), 'sommets,', len(t), 'triangles, écart', round(float(abs(off).max()) * 1000, 2), 'mm')
    return v, n, t


def hands(fine, quads, wrist):
    o = make('mains', fine, quads)
    cut(o, wrist + ARM * .001, -ARM)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if (np.array(v.co) - wrist) @ ARM < 0 or v.co.x < .3], context='VERTS')
    bm.to_mesh(o.data)
    bm.free()
    v, t = arrays(o)
    n = np.array([w.normal[:] for w in o.data.vertices])
    return np.concatenate([v, v * [-1, 1, 1]]), np.concatenate([n, n * [-1, 1, 1]]), np.concatenate([t, t[:, ::-1] + len(v)])


def write(path, parts):
    """Même format que src/core/geometry.js : une en-tête JSON, puis les tableaux bout à bout."""
    header, blocks, offset = {}, [], 0
    for name, (v, n, t) in parts.items():
        header[name] = {}
        for key, data, kind in (('position', v, 'Float32Array'), ('normal', n, 'Float32Array'), ('index', t, 'Uint32Array')):
            raw = np.asarray(data, np.float32 if kind == 'Float32Array' else np.uint32).tobytes()
            header[name][key] = dict(type=kind, offset=offset, length=int(np.size(data)))
            blocks.append(raw)
            offset += len(raw)
    text = json.dumps(header).encode()
    text += b' ' * (-len(text) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<I', len(text)) + text + b''.join(blocks))


def main(rest_file, out, sheet=None):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    with open(rest_file, encoding='utf-8') as f:
        rest = json.load(f)
    a, fine, quads = sculpted(rest)
    wrist = np.array(rest['handL'])
    parts = dict(figure=skin(a, wrist), hands=hands(fine, quads, wrist))
    write(out, parts)
    if sheet:
        picture(parts, sheet, wrist)


if __name__ == '__main__':
    main(*sys.argv[sys.argv.index('--') + 1:])
