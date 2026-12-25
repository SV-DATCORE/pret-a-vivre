// La fenêtre « Patron à coudre » : on choisit les vêtements et le papier, on voit la feuille et le tissu à acheter, puis on télécharge le PDF.
import { SILHOUETTES } from '../body/silhouettes.js';
import { saveBlob, slug } from '../export/files.js';
import { resolveDesign } from '../garment/design.js';
import { button, choices, h, handOver, svg } from '../ui/dom.js';
import { takePortrait } from '../vestiaire/portrait.js';
import { apercu, impression, papierPour, tissus } from './annonce.js';
import { imprimer, PAPIERS, preparer, ranger, vetementsDe } from './index.js';
import './patron.css';

const QUALITE = 0.88, pause = () => new Promise((r) => { setTimeout(r, 0); });

/** La photo de la création, dans le seul format qu'un PDF accepte tel quel. @param {Blob|null} photo */
async function enJpeg(photo) {
  if (!photo) return null;
  const image = await createImageBitmap(photo), { width: w, height: high } = image, canvas = Object.assign(document.createElement('canvas'), { width: w, height: high });
  canvas.getContext('2d').drawImage(image, 0, 0); image.close();
  const blob = await new Promise((done) => { canvas.toBlob(done, 'image/jpeg', QUALITE); });
  return blob && { jpeg: new Uint8Array(await blob.arrayBuffer()), w, h: high };
}
const dessin = ({ w, h: high, pages, pieces }) => svg('svg', { viewBox: `-8 -8 ${w + 16} ${high + 16}`, 'aria-hidden': 'true' },
  pages.map((p) => svg('rect', { x: p.x, y: p.y, width: p.w, height: p.h, class: p.vide ? 'vide' : 'page' })), pieces.map(({ d }) => svg('path', { d })),
  pages.filter((p) => p.code && !p.vide).map((p) => { const text = svg('text', { x: p.x + p.w / 2, y: p.y + p.h / 2 }); text.textContent = p.code; return text; }));

/**
 * @param {{ host: HTMLElement, studio: object, store: object, play: (name: string) => void, onOpen: () => void, onClose: () => void }} tools
 * @returns {{ open: (what?: { look?: object|null, title?: string }) => Promise<void>, close: () => void, readonly opened: boolean }}
 */
export function createPatron({ host, studio, store, play, onOpen, onClose }) {
  let turn = 0, working = false, made = [], range = null, taille = null, photo = null, papier = papierPour(navigator.languages);
  const corps = h('p', {}), vue = h('div', { class: 'pc-vue' }), dit = h('p', { class: 'pc-dit', role: 'status' }), tissu = h('p', {}), detail = h('p', { class: 'aide' }), pieces = h('div', {});
  const nom = h('input', { type: 'text', id: 'patron-nom', maxlength: '60', placeholder: 'Votre création', autocomplete: 'off' }), prendre = button('Télécharger le PDF', () => save(), 'principal');
  const papers = choices({ legend: 'Papier', kind: 'coupes', options: Object.entries(PAPIERS).map(([id, { label }]) => ({ id, label })), onChange: (id) => { papier = id; refresh(); } });
  const fiche = h('div', { class: 'pc-fiche' }, h('h2', { id: 'patron-titre', tabindex: '-1' }, 'Patron à coudre'), corps, pieces, papers.root, detail, dit, tissu,
    h('div', { class: 'champ' }, h('label', { for: 'patron-nom' }, 'Nom écrit sur le patron'), nom), h('p', { class: 'aide' }, 'Patron indicatif, tiré de la tenue en 3D : cousez une toile d’essai avant de couper votre tissu.'), h('div', { class: 'pc-gestes' }, prendre, button('Fermer', () => dialog.close(), 'clair')));
  const dialog = h('dialog', { class: 'patron-coudre', 'aria-labelledby': 'patron-titre', onClose: () => { turn += 1; if (!working) onClose(); } }, vue, fiche);
  host.append(dialog);

  /** Range la feuille avec les vêtements cochés. */
  function refresh() {
    const kept = made.filter((v) => v.garde); let view = null, lost = false;
    if (kept.length) try { view = ranger(kept, papier); } catch (e) { console.error(e); lost = true; }
    range = view;
    papers.set(papier); detail.textContent = `${PAPIERS[papier].detail}.`; prendre.disabled = !range;
    dit.textContent = view ? impression(view, papier) : lost ? 'Une pièce est trop grande pour ce papier. Essayez un autre format.' : 'Choisissez au moins un vêtement.'; tissu.textContent = view ? tissus(kept) : '';
    const sheet = view && apercu(view, papier); vue.replaceChildren(...(sheet ? [dessin(sheet)] : [])); vue.classList.toggle('nue', !sheet);
  }
  function present(lost) {
    const names = choices({ legend: 'Vêtements', kind: 'puces', multiple: true, options: made.map((v, i) => ({ id: i, label: v.nom })), onChange: (i, on) => { made = made.map((v, k) => (k === i ? { ...v, garde: on } : v)); refresh(); } });
    names.set(made.map((_, i) => i)); pieces.replaceChildren(names.root); pieces.hidden = made.length < 2;
    const { stature, poitrine, taille: waist, hanches } = taille.mesures;
    corps.textContent = `À l’échelle 1, marges de couture comprises, à la taille du mannequin « ${taille.label} » : ${stature} cm, poitrine ${poitrine}, taille ${waist}, hanches ${hanches}.${lost.length ? ` Pas de patron pour : ${lost.join(', ')}.` : ''}`;
    refresh();
  }
  const blank = () => { made = []; range = null; photo = null; prendre.disabled = true; papers.root.disabled = true; corps.textContent = ''; tissu.textContent = ''; detail.textContent = ''; pieces.replaceChildren(); vue.replaceChildren(); vue.classList.add('nue'); dit.textContent = 'Les mesures se prennent sur le mannequin…'; };

  /** La tenue est enfilée le temps de la mesurer : ses pièces peuvent encore être en route. */
  async function measure(look, mine) {
    working = true;
    try {
      return await studio.borrow(look ?? {}, async () => {
        const design = resolveDesign({ ...store.get(), ...look }.design), { silhouette } = studio.mannequin, body = SILHOUETTES.find((s) => s.id === silhouette.id), lost = [], list = [];
        for (const worn of vetementsDe(studio, design)) {
          await pause(); if (mine !== turn) return null;
          try { list.push({ ...preparer(worn, { silhouette, homme: body.kind === 'homme' }), garde: true }); } catch (e) { console.error(e); lost.push(worn.role); }
        }
        return { list, lost, taille: { label: body.label, mesures: body.measures }, print: await takePortrait(studio).catch((e) => { console.error(e); return { photo: null }; }) };
      });
    } finally { working = false; if (!dialog.open) onClose(); }
  }
  async function save() {
    const mine = turn, title = nom.value.trim(), asked = range, paper = papier; prendre.disabled = true; dit.textContent = 'Le patron se dessine…';
    try {
      await pause(); const { blob, pages } = await imprimer(asked, { nom: title, taille, papier: paper, photo }), name = `${slug(title)}-patron.pdf`;
      if (mine !== turn) return;
      saveBlob(blob, name); play('fin'); dit.textContent = `Patron enregistré : ${name}, ${pages} pages en tout. Imprimez à 100 %, sans ajuster à la page.`;
    } catch (e) { console.error(e); if (mine === turn) dit.textContent = 'Le patron n’a pas pu être fabriqué. Réessayez.'; } finally { if (mine === turn) { prendre.disabled = !range; handOver(prendre); } }
  }
  return {
    async open({ look = null, title = '' } = {}) {
      if (dialog.open || working) return;
      const mine = ++turn; blank(); nom.value = title; onOpen(); dialog.showModal(); fiche.querySelector('h2').focus({ preventScroll: true });
      await pause();
      try {
        const got = await measure(look, mine);
        if (!got || mine !== turn) return;
        if (!got.list.length) throw new Error('Aucun vêtement n’a pu être tracé.');
        made = got.list; taille = got.taille; photo = await enJpeg(got.print.photo).catch((e) => { console.error(e); return null; });
        if (mine !== turn) return;
        papers.root.disabled = false; present(got.lost.map((role) => ({ haut: 'le haut', bas: 'le bas', veste: 'la veste' })[role]));
      } catch (e) { console.error(e); if (mine === turn) dit.textContent = 'Les mesures n’ont pas pu être prises. Fermez cette fenêtre, puis réessayez.'; }
    },
    close() { if (dialog.open) dialog.close(); },
    get opened() { return dialog.open || working; },
  };
}
