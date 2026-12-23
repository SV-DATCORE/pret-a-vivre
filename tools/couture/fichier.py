# Même format que src/core/geometry.js : une en-tête JSON, puis les tableaux bout à bout, calés sur quatre octets.
import json
import struct
import numpy as np

KINDS = {'Float32Array': '<f4', 'Uint32Array': '<u4', 'Uint16Array': '<u2', 'Uint8Array': 'u1', 'Int8Array': 'i1', 'Int16Array': '<i2'}
NAMES = {np.dtype(kind): name for name, kind in KINDS.items()}


def read(path):
    with open(path, 'rb') as f:
        data = f.read()
    size = struct.unpack('<I', data[:4])[0]

    def unpack(node):
        if isinstance(node, dict) and node.get('type') in KINDS:
            return np.frombuffer(data, KINDS[node['type']], node['length'], 4 + size + node['offset'])
        return {k: unpack(v) for k, v in node.items()} if isinstance(node, dict) else node
    return unpack(json.loads(data[4:4 + size]))


def write(path, tree):
    blocks, offset = [], 0

    def pack(node):
        nonlocal offset
        if isinstance(node, dict):
            return {k: pack(v) for k, v in node.items()}
        if not isinstance(node, np.ndarray):
            return node
        raw = node.tobytes()
        ref = dict(type=NAMES[node.dtype], offset=offset, length=int(node.size))
        blocks.append(raw + b'\0' * (-len(raw) % 4))
        offset += len(blocks[-1])
        return ref
    text = json.dumps(pack(tree)).encode()
    text += b' ' * (-len(text) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<I', len(text)) + text + b''.join(blocks))


def mesh(part):
    return part['position'].reshape(-1, 3).astype(float), part['index'].reshape(-1, 3)
