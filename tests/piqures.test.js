// Les coutures du bas mises en image pour le rendu réaliste et le fichier 3D.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { twillNormals } from '../src/body/bas.js';
import { laidOut, SHEET, stitched } from '../src/body/piqures.js';
import { tuckIn } from '../src/export/pieces.js';
import { resolveDesign } from '../src/garment/design.js';
import { CHEMISE } from './tenues.js';
import { geo } from './outils.js';

const parts = Object.entries(geo.bottoms).flatMap(([name, part]) => [[name, part], [`${name} sous un haut`, tuckIn(part, resolveDesign({ ...CHEMISE, bottom: name }))]]);
const spots = (uv) => Array.from({ length: uv.length / 2 }, (_, i) => [uv[2 * i], uv[2 * i + 1]]);

describe('planche des coutures', () => {
  it.each(parts)('pose %s sans rien couper ni étirer', (_, part) => {
    const place = spots(laidOut(part)), flat = spots(part.uv), edge = .004;
    place.forEach(([u, v]) => {
      expect(v).toBeGreaterThan(0); expect(v).toBeLessThan(1);
      const inside = (u * 3) % 1; // chaque pièce reste loin des bords de sa colonne
      expect(inside).toBeGreaterThan(edge); expect(inside).toBeLessThan(1 - edge);
    });
    for (let t = 0; t < part.index.length; t += 3) {
      const [a, b] = [part.index[t], part.index[t + 1]];
      expect((place[a][0] - place[b][0]) * SHEET.wide).toBeCloseTo(flat[a][0] - flat[b][0], 5);
      expect((place[a][1] - place[b][1]) * SHEET.high).toBeCloseTo(flat[a][1] - flat[b][1], 5);
    }
  });
  it('sépare la jambe gauche, la jambe droite et le dos', () => {
    const part = geo.bottoms.trousers, column = spots(laidOut(part)).map(([u]) => Math.floor(u * 3));
    expect(new Set(column)).toEqual(new Set([0, 1, 2]));
    column.forEach((c, i) => {
      expect(c === 2).toBe(part.trace[3 * i + 2] > .5);
      if (c < 2 && Math.abs(part.position[3 * i]) > .02) expect(c).toBe(part.position[3 * i] > 0 ? 0 : 1);
    });
  });
  it('garde la taille du sergé sur la planche', () => {
    const plain = twillNormals().repeat, laid = twillNormals(SHEET).repeat;
    expect(laid.x / plain.x).toBeCloseTo(SHEET.wide); expect(laid.y / plain.y).toBeCloseTo(SHEET.high);
  });
});

describe('photo des coutures', () => {
  afterEach(() => vi.unstubAllGlobals());
  const table = () => {
    const calls = [], state = { target: 'écran', color: 0x123456, alpha: .4 };
    const page = { putImageData: vi.fn() };
    vi.stubGlobal('ImageData', class { constructor(w, h) { this.data = new Uint8ClampedArray(w * h * 4); } });
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => page }) });
    const renderer = {
      autoClear: true, getRenderTarget: () => state.target, setRenderTarget: (t) => { state.target = t; }, clear: () => calls.push('efface'),
      getClearColor: (c) => c.set(state.color), getClearAlpha: () => state.alpha, setClearColor: (c, a) => { state.color = c.isColor ? c.getHex() : c; state.alpha = a; },
      render: (scene) => { const { uShift, uTailored } = scene.children[0].material.uniforms; calls.push([uShift.value.x + 0, uShift.value.y + 0, uTailored.value]); },
      readRenderTargetPixels: (_, x, y, w, h, out) => { out.fill(9, 0, w * 4); },
    };
    return { calls, state, page, renderer };
  };
  it('peint le pourtour avant la pièce, puis rend le moteur comme il était', () => {
    const { calls, state, page, renderer } = table(), { uv, map } = stitched(renderer, geo.bottoms.trousers, true);
    expect(uv).toEqual(laidOut(geo.bottoms.trousers));
    expect(calls[0]).toBe('efface'); expect(calls).toHaveLength(10); expect(calls.at(-1)).toEqual([0, 0, 1]);
    expect(state).toEqual({ target: 'écran', color: 0x123456, alpha: .4 }); expect(renderer.autoClear).toBe(true);
    // Le bas de la planche est la première ligne lue et la dernière de l'image.
    const [{ data }] = page.putImageData.mock.calls[0];
    expect(data.at(-1)).toBe(9); expect(data[0]).toBe(0); expect(map.colorSpace).toBe('srgb');
  });
  it('rend le moteur comme il était même si le dessin échoue', () => {
    const { state, renderer } = table();
    renderer.render = () => { throw new Error('contexte perdu'); };
    expect(() => stitched(renderer, geo.bottoms.shorts, false)).toThrow('contexte perdu');
    expect(state.target).toBe('écran'); expect(renderer.autoClear).toBe(true);
  });
});
