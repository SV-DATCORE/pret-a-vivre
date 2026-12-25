// Le geste à l'écran : la page affichée est découpée en bandes, et chaque bande suit la feuille relevée dans Blender.
import data from '../assets/carnet/tourne.json';
import { h } from '../ui/dom.js';
import { AT_ONCE } from './feuillets.js';
import { onto, poseAt, readTurn } from './tourne.js';

const INK = [26, 8, 13]; // l'ombre, teintée par le drap
const OVER = 0.12; // en vol, la feuille dépasse du cahier de cette part de sa hauteur
const LAP = 2; // les triangles se recouvrent de deux pixels : la feuille ne laisse pas voir de fentes

/** Copie une page telle qu'on la voit : ce qui y est écrit et l'endroit où on l'a fait défiler. @param {HTMLElement} page */
function printed(page) {
  const copy = page.cloneNode(true), fields = (node) => node.querySelectorAll('input, textarea'), made = fields(copy);
  fields(page).forEach((field, i) => { if (field.type !== 'file') made[i].value = field.value; made[i].removeAttribute('id'); });
  copy.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
  // D'un long sommaire, on ne copie que ce qui se voit : le reste garde sa place, vide.
  const box = page.isConnected && page.getBoundingClientRect(), items = [...page.querySelectorAll('.cn-grille > li')].map((item) => box && item.getBoundingClientRect());
  copy.querySelectorAll('.cn-grille > li').forEach((item, i) => { if (!box ? i < AT_ONCE : items[i].bottom > box.top && items[i].top < box.bottom) return; item.replaceChildren(); if (box) item.style.height = `${items[i].height}px`; });
  if (page.scrollTop) copy.style.setProperty('--descente', `${-page.scrollTop}px`);
  return copy;
}

/** Recule d'un pixel le bord d'une bande qui touche la précédente, du côté du pli. */
function biting([a, b, c, d], right) {
  const back = ([x, y], [u, v]) => { const l = Math.hypot(u - x, v - y) || 1; return [x - (u - x) / l, y - (v - y) / l]; };
  return right ? [back(a, b), b, c, back(d, c)] : [a, back(b, a), back(c, d), d];
}

/** Les ombres : celle que la feuille porte sur le cahier, puis le modelé de la feuille elle-même. Des calques peints : les bandes n'ont plus qu'à se déplacer. */
function createShades(host, columns) {
  const floor = h('canvas', { class: 'cn-ombre', width: columns, height: 1, 'aria-hidden': 'true', hidden: true }), relief = h('canvas', { class: 'cn-modele', 'aria-hidden': 'true', hidden: true });
  const ink = floor.getContext('2d'), row = ink.createImageData(columns, 1), brush = relief.getContext('2d');
  const shape = ([a, b, c, d]) => { brush.beginPath(); brush.moveTo(...a); brush.lineTo(...b); brush.lineTo(...c); brush.lineTo(...d); brush.closePath(); };
  return {
    floor, relief,
    size(wide, tall) { Object.assign(relief, { width: Math.ceil(wide), height: Math.ceil(tall * (1 + 2 * OVER)) }); },
    show(on) { floor.hidden = relief.hidden = !on; },
    /** @param {number[]} ground clarté du cahier, de gauche à droite @param {{ corners: number[][], light: number }[]} strips en pixels, dans l'ordre où elles se recouvrent */
    paint(ground, strips, tall) {
      ground.forEach((v, i) => { row.data.set([...INK, Math.round((1 - v) * 255)], i * 4); }); ink.putImageData(row, 0, 0);
      brush.setTransform(1, 0, 0, 1, 0, 0); brush.clearRect(0, 0, relief.width, relief.height); brush.translate(0, tall * OVER);
      strips.forEach(({ corners, light, right }) => {
        // Chaque bande mord d'un pixel sur la précédente et efface d'abord ce qu'elle recouvre : ni fente, ni ombre comptée deux fois.
        shape(biting(corners, right)); brush.globalCompositeOperation = 'destination-out'; brush.fillStyle = '#000'; brush.fill();
        brush.globalCompositeOperation = 'source-over'; brush.fillStyle = `rgb(${INK.join(' ')} / ${Math.max(0, 1 - light).toFixed(3)})`; brush.fill();
      });
    },
  };
}

/**
 * @param {{ host: HTMLElement, single: () => boolean }} parts `host` : la boîte des deux pages ; `single` : une seule page à l'écran, le pli est à son bord gauche
 * @returns {{ turn: (sheet: { right: HTMLElement|null, left: HTMLElement|null, back: boolean }) => Promise<void>, halt: () => void }} `right`, `left` : les deux faces de la feuille qu'on tourne
 */
export function createFlip({ host, single }) {
  const full = readTurn(data), light = readTurn(data, 2), shades = createShades(host, full.frames[0].floor.length), flight = h('div', { class: 'cn-vol', 'aria-hidden': 'true', inert: true, hidden: true });
  host.append(shades.floor, flight, shades.relief);

  /** Une face de la feuille : deux triangles par bande. La découpe est peinte dans la bande, une fois pour toutes. */
  function sliced(page, right, wide, tall, { strips }) {
    const strip = wide / strips, print = page && printed(page), wider = Math.ceil(strip) + LAP;
    const cuts = [`0 0, ${wider}px 0, ${LAP}px 100%, 0 100%`, `${strip}px 0, ${wider}px 0, ${wider}px 100%, 0 100%`];
    return Array.from({ length: strips }, (_, k) => cuts.map((cut) => {
      const offset = right ? k * strip : wide - (k + 1) * strip, sheet = h('div', { class: `cn-papier ${right ? 'droite' : 'gauche'}`, style: { left: `${-offset}px` } }, print?.cloneNode(true));
      return h('div', { class: 'cn-bande', style: { width: `${wider}px` } }, h('div', { style: { 'clip-path': `polygon(${cut})` } }, sheet));
    }));
  }
  let halt = () => {};
  /** Fait tourner la feuille. `halt` l'arrête net : le carnet se ferme. */
  async function turn({ right, left, back }) {
    const alone = single(), paper = alone ? light : full, wide = host.clientWidth / (alone ? 1 : 2), tall = host.clientHeight, fold = alone ? 0 : wide, strip = wide / paper.strips;
    const faces = { right: sliced(right, true, wide, tall, paper), left: alone ? null : sliced(left, false, wide, tall, paper) }, lay = ([x, y]) => [fold + x * wide, (0.5 - y) * tall];
    flight.replaceChildren(...faces.right.flatMap((pair, k) => [...pair, ...(faces.left?.[k] ?? [])])); shades.size(host.clientWidth, tall);
    const draw = (seconds) => {
      const pose = poseAt(paper, seconds, back), strips = pose.strips.map((s) => ({ ...s, corners: s.corners.map(lay) }));
      strips.forEach(({ right: front, corners }, k) => {
        const [seen, hidden] = front ? [faces.right, faces.left] : [faces.left, faces.right];
        hidden?.[k].forEach((node) => { node.style.visibility = 'hidden'; });
        if (seen) onto(strip, tall, corners).forEach((m, i) => { seen[k][i].style.visibility = 'visible'; seen[k][i].style.transform = `matrix(${m.map((v) => v.toFixed(6)).join()})`; });
      });
      shades.paint(pose.floor, strips, tall);
    };
    draw(0); shades.show(true); flight.hidden = false;
    try {
      await new Promise((done) => {
        // La première image peint toutes les bandes d'un coup : l'horloge ne part qu'après elle.
        let start = null, painted = 0, stopped = false;
        halt = () => { stopped = true; done(); };
        const step = (now) => { if (stopped) return; if (painted < 2) { painted += 1; requestAnimationFrame(step); return; } start ??= now; const t = (now - start) / 1000; draw(t); if (t < paper.seconds) requestAnimationFrame(step); else done(); };
        requestAnimationFrame(step);
      });
    } finally { shades.show(false); flight.hidden = true; flight.replaceChildren(); }
  }
  return { turn, halt: () => halt() };
}
