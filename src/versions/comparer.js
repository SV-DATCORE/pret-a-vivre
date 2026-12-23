// Le comparateur de versions : deux photos posées sur la scène, et un fil qu'on tire de l'une à l'autre. Tourner la vue les reprend sous le nouvel angle.
import { Vector3 } from 'three';
import { h } from '../ui/dom.js';
import { shoot, shootPair } from './photos.js';
import './versions.css';

const STILL = 350; // repos de la vue avant de reprendre les photos, en millisecondes
const TALL = 1.86, WIDE = 0.4; // le mannequin, et la course du fil de part et d'autre de lui, en parts de sa hauteur
const EDGE = 26; // le fil reste à cette distance des bords de la scène, en pixels

/**
 * @param {{ studio: object, canvas: HTMLElement, hold: (work: () => Promise<void>) => Promise<void>, idle?: () => boolean, onChange: (left?: boolean) => void, onFail: (e: Error) => void }} parts
 *   `hold` : arrête la boucle d'affichage le temps d'un travail ; `idle` : elle est déjà arrêtée, pour une table ouverte ou un tournage : la scène n'est pas à nous
 *   `onChange` : la comparaison s'ouvre, se ferme ou prend ses photos ; `left` : elle s'est fermée sous le clavier
 */
export function createCompare({ studio, canvas, hold, idle = () => false, onChange, onFail }) {
  const range = h('input', { type: 'range', min: '0', max: '100', step: '1', value: '50', 'aria-label': 'De la version gardée à la tenue en cours', onInput: () => slide(), onKeydown: (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } } });
  const kept = h('div', { class: 'vs-photo vs-gardee' }), current = h('div', { class: 'vs-photo vs-en-cours' }), cover = h('div', { class: 'vs-photo' });
  const wait = h('p', { class: 'vs-attente', 'aria-hidden': 'true', hidden: true }, 'Séance photo des deux versions');
  const root = h('div', { class: 'vs', hidden: true }, current, kept, h('span', { class: 'vs-fil', 'aria-hidden': 'true' }), h('span', { class: 'vs-nom', 'aria-hidden': 'true' }, 'Gardée'), h('span', { class: 'vs-nom droite', 'aria-hidden': 'true' }, 'En cours'), range, cover, wait);
  const corner = new Vector3();
  let version = null, frame = 0, seen = '', since = 0, job = 0, shooting = false;
  canvas.after(root);

  const view = () => { const { az, el } = studio.rig.angles, { zoom } = studio.rig.orbit; return [az.toFixed(3), el.toFixed(3), zoom.toFixed(3), innerWidth, innerHeight, studio.rig.shot].join(); };
  const heightAt = (y) => { const { x, z } = studio.mannequin.root.position; corner.set(x, studio.mannequin.root.position.y + y, z).project(studio.rig.camera); return corner; };
  /** Place le fil et sa course autour du mannequin. */
  function slide() {
    const box = canvas.getBoundingClientRect(), low = heightAt(0).y, { x, y } = heightAt(TALL), middle = ((x + 1) / 2) * box.width, half = Math.max(60, ((y - low) / 2) * box.height * WIDE);
    const left = Math.max(EDGE, middle - half), right = Math.min(box.width - EDGE, middle + half);
    root.style.setProperty('--gauche', `${left}px`); root.style.setProperty('--large', `${right - left}px`); root.style.setProperty('--fil', `${left + ((right - left) * Number(range.value)) / 100}px`);
  }
  async function take() {
    const mine = ++job;
    shooting = true; seen = view(); onChange();
    try {
      await hold(async () => {
        cover.replaceChildren(shoot(studio)); cover.hidden = wait.hidden = false;
        const pair = await shootPair(studio, version);
        if (mine === job) { kept.replaceChildren(pair.kept); current.replaceChildren(pair.current); slide(); root.classList.remove('tournee'); }
      });
    } catch (e) { if (mine === job) { close(); onFail(e); } } finally { shooting = false; cover.hidden = wait.hidden = true; cover.replaceChildren(); onChange(); }
  }
  function follow(now) {
    frame = requestAnimationFrame(follow);
    if (shooting || idle()) return;
    if (document.body.dataset.vue !== 'matiere') { close(); return; } // une autre vue ne se compare pas : ses matières ne sont pas celles des photos
    const next = view();
    if (next !== seen) { seen = next; since = now; root.classList.add('tournee'); return; }
    if (since && now - since > STILL) { since = 0; take(); }
  }
  function close() {
    if (root.hidden) return;
    const left = root.contains(document.activeElement);
    job += 1; root.hidden = true; cancelAnimationFrame(frame); [kept, current].forEach((x) => x.replaceChildren()); version = null; studio.rig.steady(false); onChange(left);
  }
  return {
    get on() { return !root.hidden; }, get shooting() { return shooting; }, close,
    /** @param {object} asked version à poser à côté de la tenue en cours */
    async open(asked) {
      if (shooting) return;
      version = asked; range.value = '50'; since = 0; seen = view(); studio.rig.steady(true); root.hidden = false; root.classList.add('tournee');
      await take();
      if (root.hidden) return;
      frame = requestAnimationFrame(follow); range.focus({ preventScroll: true });
    },
    /** La tenue a changé pendant la comparaison : les photos sont reprises. */
    refresh() { if (!root.hidden) { since = 0; seen = ''; } },
  };
}
