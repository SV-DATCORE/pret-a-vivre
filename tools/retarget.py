# Blender : recale des captures CMU (BVH) sur le squelette du mannequin.
# Usage : blender -b --factory-startup -P tools/retarget.py
# Sorties : src/assets/mouvements.bin (application) et tools/mouvements.json (index lisible).
import json, math, os, struct
import numpy as np
from mathutils import Matrix, Quaternion, Vector

ROOT = os.getcwd()
FPS = 30
MAP = {'hips': 'Hips', 'spine': 'LowerBack', 'chest': 'Spine1', 'neck': 'Neck1', 'head': 'Head'}
for s, side in (('L', 'Left'), ('R', 'Right')):
    MAP.update({f'clav{s}': f'{side}Shoulder', f'arm{s}': f'{side}Arm', f'fore{s}': f'{side}ForeArm', f'hand{s}': f'{side}Hand',
                f'thigh{s}': f'{side}UpLeg', f'shin{s}': f'{side}Leg', f'foot{s}': f'{side}Foot', f'toe{s}': f'{side}ToeBase'})
CENTER = ['hips', 'spine', 'chest', 'neck', 'head']
LEFT = ['clav', 'arm', 'fore', 'hand', 'thigh', 'shin', 'foot', 'toe']
BONES = CENTER + [b + 'L' for b in LEFT] + [b + 'R' for b in LEFT]
PARENT = {'hips': None, 'spine': 'hips', 'chest': 'spine', 'neck': 'chest', 'head': 'neck'}
for s in 'LR':
    PARENT.update({f'clav{s}': 'chest', f'arm{s}': f'clav{s}', f'fore{s}': f'arm{s}', f'hand{s}': f'fore{s}', f'thigh{s}': 'hips', f'shin{s}': f'thigh{s}', f'foot{s}': f'shin{s}', f'toe{s}': f'foot{s}'})


def read_bvh(path):
    with open(path) as f:
        lines = f.read().split('\n')
    joints, stack, i = [], [], 0
    while not lines[i].startswith('MOTION'):
        w = lines[i].split()
        if w and w[0] in ('ROOT', 'JOINT'):
            joints.append({'name': w[1], 'parent': stack[-1] if stack else None, 'channels': []})
            stack.append(len(joints) - 1)
        elif w and w[0] == 'End':
            stack.append(None)
        elif w and w[0] == 'OFFSET' and stack[-1] is not None:
            joints[stack[-1]]['offset'] = np.array([float(v) for v in w[1:4]])
        elif w and w[0] == 'CHANNELS':
            joints[stack[-1]]['channels'] = w[2:]
        elif w and w[0] == '}':
            stack.pop()
        i += 1
    n, dt = int(lines[i + 1].split()[-1]), float(lines[i + 2].split()[-1])
    return joints, np.array([[float(v) for v in l.split()] for l in lines[i + 3:i + 3 + n]]), dt


def axis_rot(axis, deg):
    a = np.radians(deg); c, s = np.cos(a), np.sin(a); o, z = np.ones_like(a), np.zeros_like(a)
    m = {'X': [[o, z, z], [z, c, -s], [z, s, c]], 'Y': [[c, z, s], [z, o, z], [-s, z, c]], 'Z': [[c, -s, z], [s, c, z], [z, z, o]]}[axis]
    return np.moveaxis(np.array(m), 2, 0)


def world(joints, data):
    k, rots, pos = 0, [], []
    for j in joints:
        local, t = np.tile(np.eye(3), (len(data), 1, 1)), np.tile(j['offset'], (len(data), 1))
        for ch in j['channels']:
            v = data[:, k]; k += 1
            if ch.endswith('position'):
                t[:, 'XYZ'.index(ch[0])] = v
            else:
                local = local @ axis_rot(ch[0], v)
        p = j['parent']
        rots.append(local if p is None else rots[p] @ local)
        pos.append(t if p is None else pos[p] + np.einsum('nij,nj->ni', rots[p], t))
    return np.array(rots), np.array(pos)


def lowpass(x, cutoff, rate, passes=2):
    # Filtre gaussien symétrique : adoucit sans décaler le geste dans le temps.
    sigma = rate / (2 * math.pi * cutoff)
    r = int(4 * sigma) + 1
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2); k /= k.sum()
    for _ in range(passes):
        x = np.apply_along_axis(lambda c: np.convolve(np.pad(c, r, mode='edge'), k, 'valid'), 0, x)
    return x


def retarget(name, window=None, turn_hz=0.5):
    # `window` (s) : clip sur place, cap constant mesuré sur cet intervalle ; sinon le cap est extrait en continu.
    joints, data, dt = read_bvh(os.path.join(ROOT, 'tools/mocap', name + '.bvh'))
    R, P = world(joints, data)
    idx = {j['name']: i for i, j in enumerate(joints)}
    step = int(round(1 / (FPS * dt)))
    up = {s: P[idx[side + 'ForeArm'], 0] - P[idx[side + 'Arm'], 0] for s, side in (('L', 'Left'), ('R', 'Right'))}
    fix = {}
    for b in BONES:
        fix[b] = np.eye(3)
        if b[:-1] in ('arm', 'fore', 'hand'):
            s = 1 if b[-1] == 'L' else -1
            a = math.radians(40)
            src, dst = Vector((s * math.sin(a), -math.cos(a), 0)), Vector(up[b[-1]]).normalized()
            fix[b] = np.array(src.rotation_difference(dst).to_matrix())
    W = {b: R[idx[MAP[b]]] @ R[idx[MAP[b]], 0].T @ fix[b] for b in BONES}
    # Cap du corps : direction du bassin, lissée ; on l'extrait pour que l'application dirige elle-même la marche.
    fwd = W['hips'][:, :, 2]
    yaw = np.unwrap(np.arctan2(fwd[:, 0], fwd[:, 2]))
    heading = lowpass(yaw[:, None], turn_hz, 1 / dt)[:, 0]
    if window:
        a, b = (int(t / dt) for t in window)
        heading = np.full_like(heading, np.median(yaw[a:b]))
    H = axis_rot('Y', -np.degrees(heading))
    W = {b: H @ W[b] for b in BONES}
    local = {b: W[b] if PARENT[b] is None else np.transpose(W[PARENT[b]], (0, 2, 1)) @ W[b] for b in BONES}
    quats = np.zeros((len(data), len(BONES), 4))
    for k, b in enumerate(BONES):
        prev = None
        for f in range(len(data)):
            q = Matrix(local[b][f]).to_quaternion()
            if prev is not None and q.dot(prev) < 0:
                q.negate()
            quats[f, k] = (q.x, q.y, q.z, q.w); prev = q
    flat = lowpass(quats.reshape(len(data), -1), 7, 1 / dt).reshape(quats.shape)
    flat /= np.linalg.norm(flat, axis=2, keepdims=True)
    scale = 0.965 / P[idx['Hips'], 0, 1]
    hip = P[idx['Hips']] * scale
    slow = np.stack([lowpass(hip[:, [0]], 0.45, 1 / dt)[:, 0], lowpass(hip[:, [2]], 0.45, 1 / dt)[:, 0]], 1)
    d = np.stack([hip[:, 0] - slow[:, 0], hip[:, 2] - slow[:, 1]], 1)
    lateral = d[:, 0] * np.cos(heading) - d[:, 1] * np.sin(heading)
    lateral = lowpass(lateral[:, None], 6, 1 / dt)[:, 0]
    toe = {s: P[idx[side + 'Foot']] * scale for s, side in (('L', 'Left'), ('R', 'Right'))}
    sl = slice(step, None, step)
    speed = np.linalg.norm(np.diff(slow, axis=0), axis=1) / dt
    return {'q': flat[sl], 'x': lateral[sl], 'yaw': heading[sl], 'speed': np.append(speed, speed[-1])[sl], 'foot': {s: toe[s][sl] for s in 'LR'}, 'hip': hip[sl]}


def pose_gap(a, b):
    return float(np.mean(1 - np.abs(np.sum(a * b, axis=1))))


def best_loop(c, lo, hi, start=0, end=None):
    # Cherche deux instants quasi identiques (pose et vitesse) séparés de lo à hi images.
    q, n = c['q'], end or len(c['q']) - 4
    best = (1e9, 0, 0)
    for a in range(start + 3, n - lo):
        for b in range(a + lo, min(a + hi, n - 3)):
            gap = sum(pose_gap(q[a + o], q[b + o]) for o in (-2, 0, 2)) + abs(c['x'][a] - c['x'][b]) * 0.1
            if gap < best[0]:
                best = (gap, a, b)
    return best


def loop_clip(c, a, b, blend):
    # Boucle invisible : la fin se fond dans ce qui précède le début.
    n = b - a
    q, x = c['q'][a:b].copy(), c['x'][a:b].copy()
    blend = min(blend, a)
    for i in range(blend):
        t = (i + 1) / (blend + 1); t = t * t * (3 - 2 * t)
        other = c['q'][a - blend + i]
        sign = np.sign(np.sum(q[n - blend + i] * other, axis=1, keepdims=True))
        m = q[n - blend + i] * (1 - t) + other * sign * t
        q[n - blend + i] = m / np.linalg.norm(m, axis=1, keepdims=True)
        x[n - blend + i] = x[n - blend + i] * (1 - t) + c['x'][a - blend + i] * t
    return {'q': q, 'x': x}


def write_bin(path, clips):
    # En-tête JSON puis quaternions (int16) et décalages latéraux (int16, 1/20000 m) et cap (float32).
    header, blob = {}, b''
    for name, c in clips.items():
        q = np.round(np.clip(c['q'], -1, 1) * 32767).astype('<i2').tobytes()
        x = np.round(np.clip(c['x'], -1, 1) * 20000).astype('<i2').tobytes()
        y = np.asarray(c.get('yaw', np.zeros(len(c['q'])))).astype('<f4').tobytes()
        entry = {'frames': len(c['q']), 'loop': c.get('loop', True), 'source': c['source']}
        for key, data in (('q', q), ('x', x), ('yaw', y)):
            blob += b'\0' * (-len(blob) % 4)
            entry[key] = len(blob); blob += data
        header[name] = entry
    head = json.dumps({'fps': FPS, 'bones': BONES, 'clips': header}).encode()
    head += b' ' * (-len(head) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<I', len(head)) + head + blob)
    print(os.path.basename(path), round((4 + len(head) + len(blob)) / 1e3), 'Ko')


def cut(c, a, b):
    return {'q': c['q'][a:b], 'x': c['x'][a:b] - c['x'][a], 'yaw': c['yaw'][a:b] - c['yaw'][a], 'loop': False}


def main():
    walk, turn, still = retarget('82_09'), retarget('69_16', None, 1.2), retarget('82_09', (0.5, 4.5))
    clips = {}
    gap, a, b = best_loop(walk, 34, 44, 225, 300)
    clips['AN_Marche'] = {**loop_clip(walk, a, b, 10), 'source': '82_09'}
    print('marche', a, b, round(gap, 4), 'vitesse', round(float(np.mean(walk['speed'][a:b])), 2))
    gap, a, b = best_loop(still, 80, 140, 12, 165)
    clips['AN_Repos'] = {**loop_clip(still, a, b, 26), 'source': '82_09'}
    print('repos', a, b, round(gap, 4))
    y = np.degrees(turn['yaw'] - turn['yaw'][0])
    a, b = int(np.argmax(y > 24)), int(np.argmax(y > 204))
    clips['AN_DemiTour'] = {**cut(turn, a, b), 'source': '69_16'}
    print('demi-tour', a, b, 'degrés', round(y[b] - y[a], 1))
    write_bin(os.path.join(ROOT, 'src/assets/mouvements.bin'), clips)


if __name__ == '__main__':
    main()
