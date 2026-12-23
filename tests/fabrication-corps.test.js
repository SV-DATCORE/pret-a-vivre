// Le mannequin livré est bien celui que Blender a sculpté et que le code habille de ses poids.
import { expect, it } from 'vitest';
import { forgeBody } from '../src/forge/index.js';
import { geo, sculpted } from './outils.js';

it('refait le mannequin livré à l’identique', () => {
  const body = forgeBody(sculpted()), same = (a, b) => Buffer.compare(Buffer.from(a.buffer, a.byteOffset, a.byteLength), Buffer.from(b.buffer, b.byteOffset, b.byteLength)) === 0;
  expect(Object.keys(body)).toEqual(Object.keys(geo.body));
  for (const [name, part] of Object.entries(body)) for (const key of Object.keys(part)) expect([name, key, same(part[key], geo.body[name][key])]).toEqual([name, key, true]);
}, 60000);
