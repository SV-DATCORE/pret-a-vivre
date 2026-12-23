# Le fichier des mouvements, lu par src/body/clips.js : une en-tête JSON, puis les images de chaque geste.
import json
import struct

import numpy as np

from rig import FPS

FIELDS = {'q': (32767, '<i2'), 'x': (20000, '<i2'), 'z': (20000, '<i2')}  # rotations, puis écart du bassin en vingt-millièmes de mètre
LIMIT = {'q': 1, 'x': 1.6, 'z': 1.6}


def write(path, bones, clips):
    header, blob = {}, b''
    for name, clip in clips.items():
        entry = {k: v for k, v in clip.items() if k not in ('q', 'x', 'z', 'yaw', 'gap')} | {'frames': len(clip['q'])}
        packed = {k: np.round(np.clip(clip[k], -LIMIT[k], LIMIT[k]) * scale).astype(kind) for k, (scale, kind) in FIELDS.items()}
        for key, data in (packed | {'yaw': np.asarray(clip['yaw'], '<f4')}).items():
            blob += b'\0' * (-len(blob) % 4)
            entry[key] = len(blob)
            blob += data.tobytes()
        header[name] = entry
    head = json.dumps({'fps': FPS, 'bones': bones, 'clips': header}).encode()
    head += b' ' * (-len(head) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<I', len(head)) + head + blob)
