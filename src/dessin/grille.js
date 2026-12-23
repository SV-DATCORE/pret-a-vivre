// Petites opérations sur un masque : une case par pixel, 1 dedans, 0 dehors.

/** Agrandit (`grow` > 0) ou rétrécit (`grow` < 0) un masque de `|grow|` pixels, en carré. */
export function grown(mask, w, h, grow) {
  const r = Math.abs(Math.round(grow));
  if (!r) return mask;
  const on = grow > 0 ? 1 : 0, pass = (from, along, across, stepAlong, stepAcross) => {
    const to = Uint8Array.from(from);
    for (let j = 0; j < across; j++) {
      let last = -Infinity, next = -1;
      for (let i = 0; i < along; i++) {
        if (next < i) { next = i; while (next < along && from[j * stepAcross + next * stepAlong] !== on) next++; }
        if (from[j * stepAcross + i * stepAlong] === on) last = i;
        if (i - last <= r || next - i <= r) to[j * stepAcross + i * stepAlong] = on;
      }
    }
    return to;
  };
  return pass(pass(mask, w, h, 1, w), h, w, w, 1);
}

/** Cases atteintes depuis `seeds` sans traverser `walls`, de proche en proche. */
export function flooded(walls, w, h, seeds) {
  const seen = new Uint8Array(w * h), stack = seeds.filter((i) => !walls[i]);
  stack.forEach((i) => { seen[i] = 1; });
  while (stack.length) {
    const i = stack.pop(), x = i % w;
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < seen.length && !seen[j] && !walls[j]) { seen[j] = 1; stack.push(j); }
  }
  return seen;
}

/** Pixels du bord de l'image. */
export const frameOf = (w, h) => [...Array.from({ length: w }, (_, x) => [x, (h - 1) * w + x]), ...Array.from({ length: h }, (_, y) => [y * w, y * w + w - 1])].flat();

/** Morceaux séparés d'un masque, du plus grand au plus petit : `{ area, box: [x0, y0, x1, y1], mask }`, bornes comprises. */
export function pieces(mask, w, h) {
  const seen = new Uint8Array(mask.length), out = [];
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue;
    const own = [start], box = [w, h, -1, -1];
    seen[start] = 1;
    for (let k = 0; k < own.length; k++) {
      const i = own[k], x = i % w, y = (i - x) / w;
      box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < mask.length && mask[j] && !seen[j]) { seen[j] = 1; own.push(j); }
    }
    out.push({ area: own.length, box, cells: own });
  }
  // Une photo granuleuse fait des milliers de morceaux : le masque de chacun n'est tracé que si on le demande.
  return out.sort((a, b) => b.area - a.area).map(({ area, box, cells }) => {
    let own = null;
    return { area, box, get mask() { if (!own) { own = new Uint8Array(mask.length); for (const i of cells) own[i] = 1; } return own; } };
  });
}

/** Part commune de deux masques : 1 s'ils se recouvrent exactement, 0 s'ils ne se touchent pas. */
export function overlap(a, b) {
  let both = 0, any = 0;
  for (let i = 0; i < a.length; i++) { both += a[i] & b[i]; any += a[i] | b[i]; }
  return any ? both / any : 1;
}

/** Place de masques dans leur image, en parts : `[gauche, haut, droite, bas]`. */
export function boxOf(masks, w, h) {
  let [x0, y0, x1, y1] = [w, h, 0, 0];
  masks.forEach((mask) => mask.forEach((v, i) => { if (!v) return; const x = i % w, y = (i - x) / w; x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }));
  return [x0 / w, y0 / h, x1 / w, y1 / h];
}
