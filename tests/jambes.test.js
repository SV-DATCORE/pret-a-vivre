// La jambe sous un tissu figé : rien n'en sort, et le tissu qui ne la touche pas ne bouge pas.
import { describe, expect, it } from 'vitest';
import { createMannequin } from '../src/body/mannequin.js';
import { parseClips } from '../src/body/clips.js';
import { cycles } from '../src/body/motion.js';
import { clearedCloth, clearOf, depthIn, drapedOver, legsIn } from '../src/garment/jambes.js';
import { bytes, geo } from './outils.js';

const walk = cycles(parseClips(bytes('src/assets/mouvements.bin'))).AN_Marche;
const movesOf = (m) => m.bones.map((bone, i) => bone.matrixWorld.clone().multiply(m.skeleton.boneInverses[i]));
// Une jambe droite de 6 cm de rayon, faite de points serrés.
const RADIUS = 0.06, post = () => {
  const position = [], normal = [];
  for (let y = 0.3; y < 0.9; y += 0.008) for (let k = 0; k < 48; k++) { const t = (k / 48) * 2 * Math.PI; position.push(RADIUS * Math.cos(t), y, RADIUS * Math.sin(t)); normal.push(Math.cos(t), 0, Math.sin(t)); }
  return { position: Float32Array.from(position), normal: Float32Array.from(normal) };
};

describe('Jambes sous le tissu', () => {
  it('repousse devant la peau ce qui passait dedans, et laisse le reste où il est', () => {
    const cloth = Float32Array.from([0, 0.6, 0.045, 0, 0.6, 0.062, 0, 0.6, 0.2, 0.3, 0.6, 0, 0, 0.6, -0.05]), before = cloth.slice(), out = clearOf(cloth, post(), 0.005);
    expect(out[2]).toBeCloseTo(0.065, 3); expect(out[5]).toBeCloseTo(0.065, 3); expect(out[14]).toBeCloseTo(-0.065, 3);
    expect([...out.subarray(6, 12)]).toEqual([...before.subarray(6, 12)]);
    expect(cloth).toEqual(before); // l'original n'est pas touché
  });

  it('ne fait pas de marche au bord de la jambe', () => {
    const flat = Float32Array.from({ length: 3 * 81 }, (_, i) => [(Math.floor(i / 3) - 40) * 0.003, 0.6, 0.05][i % 3]), out = clearOf(flat, post(), 0.005), z = Array.from({ length: 81 }, (_, i) => out[3 * i + 2]);
    z.slice(1).forEach((v, i) => expect(Math.abs(v - z[i])).toBeLessThan(0.006));
    for (let i = 0; i < 81; i++) expect(Math.hypot(out[3 * i], out[3 * i + 2])).toBeGreaterThan(RADIUS + 0.003);
  });

  it('rend les jambes du mannequin dans sa pose, sans les bras ni le buste', () => {
    const mannequin = createMannequin(geo); mannequin.apply({ pose: walk.at(walk.duration * 0.35), yaw: 0, walk: 0 }); mannequin.root.updateMatrixWorld(true);
    const legs = legsIn(mannequin, movesOf(mannequin)), { position, normal } = legs, n = position.length / 3;
    expect(n).toBeGreaterThan(1500); expect(n).toBeLessThan(geo.body.figure.position.length / 3);
    for (let i = 0; i < n; i++) { expect(Math.abs(position[3 * i])).toBeLessThan(0.3); expect(position[3 * i + 1]).toBeLessThan(1.15); expect(Math.hypot(...normal.subarray(3 * i, 3 * i + 3))).toBeCloseTo(1, 3); }
    // Un genou avance : la marche se lit dans la profondeur des jambes.
    const deep = Array.from({ length: n }, (_, i) => position[3 * i + 2]); expect(Math.max(...deep) - Math.min(...deep)).toBeGreaterThan(0.35);
  });

  it('l’endroit et l’envers sortent ensemble : le tissu garde son épaisseur', () => {
    const pos = Float32Array.from([0, 0.6, 0.045]), garment = { cloth: { pos }, geo: { simIndex: [0, 0] }, mesh: { geometry: { attributes: { position: { array: Float32Array.from([0, 0.6, 0.0465, 0, 0.6, 0.0445]) } } } } }, { surface, points } = clearedCloth(garment, post(), 0.005);
    expect(points[2]).toBeCloseTo(0.065, 3); expect(surface[2] - surface[5]).toBeCloseTo(0.002, 5); expect(surface[2]).toBeCloseTo(0.0665, 3);
  });

  it('passe devant un genou l’ourlet qu’il a devancé, en tente, et laisse le reste de la jupe', () => {
    const legs = post(), front = (x, z) => [x, 0.5, z], away = legs.position.map((v, i) => (i % 3 === 2 && legs.position[i - 1] < 0.6 ? v + 0.25 : v)), stride = { position: away, normal: legs.normal }; // le bas de la jambe est parti devant
    const cloth = Float32Array.from([...front(0, 0.12), ...front(0.02, 0.12), ...front(0.2, 0.05), ...front(0, 0.5), 0, 0.85, 0.2]), out = drapedOver(cloth, stride, 0.005);
    expect(out[2]).toBeGreaterThan(0.305); expect(out[5]).toBeGreaterThan(0.29); expect([...out.subarray(6)]).toEqual([...cloth.subarray(6)]);
    expect(depthIn(out, stride)).toBeLessThan(0.002); expect(depthIn(Float32Array.from([0, 0.5, 0.27]), stride)).toBeGreaterThan(0.01);
  });

  it('un tissu sans jambe à côté revient tel quel', () => { const cloth = Float32Array.from([5, 5, 5]); expect(clearOf(cloth, post(), 0.005)).toEqual(cloth); });
});
