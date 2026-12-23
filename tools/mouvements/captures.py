# Les captures CMU (BVH), recalées sur le squelette du mannequin, puis mises en harmoniques : une marche sans couture, à n'importe quel tempo.
import math
import os

import numpy as np
from mathutils import Matrix, Quaternion, Vector

from rig import FPS

MOCAP = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'mocap')
WALK, SPAN = '82_09', (225, 300, 34, 44)  # capture, images où chercher la boucle, longueurs possibles
TURN_HZ = 0.5  # plus lent que cela, c'est un changement de cap et non un balancement
RANKS = 4  # au-delà, ce ne sont plus des gestes mais du tremblé
EVEN = 0.42  # part de l'autre côté dans chaque côté : 0,5 pour une marche tout à fait symétrique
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


def retarget(name):
    joints, data, dt = read_bvh(os.path.join(MOCAP, name + '.bvh'))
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
    heading = lowpass(yaw[:, None], TURN_HZ, 1 / dt)[:, 0]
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
    return {'q': flat[sl], 'x': lateral[sl], 'yaw': heading[sl], 'foot': {s: toe[s][sl] for s in 'LR'}, 'hip': hip[sl]}


def pose_gap(a, b):
    return float(np.mean(1 - np.abs(np.sum(a * b, axis=1))))


def best_loop(c, start, end, lo, hi):
    """Deux instants quasi identiques, pose et vitesse, séparés de `lo` à `hi` images."""
    q, best = c['q'], (1e9, 0, 0)
    for a in range(start + 3, end - lo):
        for b in range(a + lo, min(a + hi, end - 3)):
            gap = sum(pose_gap(q[a + o], q[b + o]) for o in (-2, 0, 2)) + abs(c['x'][a] - c['x'][b]) * 0.1
            best = min(best, (gap, a, b))
    return best


def waves(samples):
    """Moyenne et premières harmoniques d'un cycle : [moyenne, cosinus…, sinus…]."""
    n = len(samples)
    drift = np.linspace(0, 1, n, endpoint=False)[:, None] * (samples[-1] - samples[0]) * n / (n - 1)
    spectrum = np.fft.rfft(samples - drift, axis=0) / n
    return spectrum[0].real, 2 * spectrum[1:RANKS + 1].real, -2 * spectrum[1:RANKS + 1].imag


def at_phase(wave, phase, gain=1.0):
    mean, cos, sin = wave
    turns = 2 * np.pi * phase * np.arange(1, len(cos) + 1)
    return mean + gain * (np.cos(turns) @ cos + np.sin(turns) @ sin)


def vector(q):
    q = q if q.w >= 0 else -q
    return np.array(q.to_exponential_map())


class Marche:
    """La marche captée, vue comme un cycle : phase 0 quand le talon gauche se pose, 0,5 quand c'est le droit."""

    def __init__(self):
        c = retarget(WALK)
        _, a, b = best_loop(c, *SPAN)
        ahead = np.array([(c['foot']['L'][f] - c['hip'][f]) @ (math.sin(c['yaw'][f]), 0, math.cos(c['yaw'][f])) for f in range(a, b)])
        strike = (int(np.argmax(ahead)) + round(0.055 * (b - a))) % (b - a)  # le pied recule déjà un peu quand le talon touche
        order = [a + (strike + i) % (b - a) for i in range(b - a)]
        self.mean, self.wave = {}, {}
        for k, name in enumerate(BONES):
            q = [Quaternion((v[3], v[0], v[1], v[2])) for v in c['q'][order, k]]
            total = np.sum([np.array(p) * (1 if p.dot(q[0]) >= 0 else -1) for p in q], axis=0)
            self.mean[name] = Quaternion(total).normalized()
            self.wave[name] = waves(np.array([vector(self.mean[name].inverted() @ p) for p in q]))
        self.side = waves(c['x'][order][:, None])

    def bone(self, name, phase, gain=1.0):
        """Rotation d'un os à cette phase. `gain` : ampleur du geste autour de sa position moyenne, axe par axe si l'on veut."""
        twin = name[:-1] + {'L': 'R', 'R': 'L'}.get(name[-1], '') if name[-1] in 'LR' else name
        flip = np.array([1, -1, -1])
        own, other = at_phase(self.wave[name], phase), at_phase(self.wave[twin], phase + 0.5) * flip
        m = self.mean[twin]
        mean = self.mean[name].slerp(Quaternion((m.w, m.x, -m.y, -m.z)), EVEN)
        return mean @ Quaternion(Vector((own * (1 - EVEN) + other * EVEN) * gain))

    def shift(self, phase):
        """Écart du bassin vers la gauche, en mètres."""
        return float((at_phase(self.side, phase)[0] - self.side[0][0]) * (1 - EVEN) - (at_phase(self.side, phase + 0.5)[0] - self.side[0][0]) * EVEN)
