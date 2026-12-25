// Écrit un PDF à la bonne taille, sans bibliothèque : des traits, du texte en Helvetica, des photos JPEG, des liens, et une feuille qu'on montre morceau par morceau.
const POINT = 72 / 25.4; // points par millimètre
// Largeurs d'Helvetica et d'Helvetica grasse, de l'espace au tilde, en millièmes de la taille.
const MAIGRE = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const GRASSE = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
// Signes de l'encodage WinAnsi qui ne sont pas à leur place d'Unicode, et leur largeur.
const SIGNES = { '’': [146, 222], '‘': [145, 222], '“': [147, 333], '”': [148, 333], '–': [150, 556], '—': [151, 1000], '…': [133, 1000], '•': [149, 350], 'œ': [156, 944], 'Œ': [140, 1000], '€': [128, 556], 'Ÿ': [159, 667] };

/** Octet d'un caractère dans la police, `null` s'il n'y est pas. */
const byteOf = (c) => { const code = c.codePointAt(0); return SIGNES[c]?.[0] ?? ((code >= 32 && code < 127) || (code >= 160 && code < 256) ? code : null); };
/** Ce qu'Helvetica sait écrire d'un texte : un signe inconnu perd ses accents, ou disparaît. @param {string} text */
export const lisible = (text) => [...String(text).normalize('NFC').replace(/[\u00a0\u202f\u2009]/g, ' ')].map((c) => (byteOf(c) !== null ? c : [...c.normalize('NFD')].filter((d) => byteOf(d) !== null && d.codePointAt(0) < 127).join(''))).join('').replace(/\s+/g, ' ').trim();
/** Largeur d'un texte, dans l'unité de `size`. @param {string} text @param {number} size @param {boolean} [bold] */
export function largeurDe(text, size, bold = false) {
  const table = bold ? GRASSE : MAIGRE;
  return ([...lisible(text)].reduce((s, c) => { if (SIGNES[c]) return s + SIGNES[c][1]; const base = c.normalize('NFD').codePointAt(0); return s + (table[base - 32] ?? 556); }, 0) * size) / 1000;
}
/** Coupe un texte en lignes qui tiennent dans une largeur. @returns {string[]} */
export function enLignes(text, size, wide, bold = false) {
  // Un mot plus long que la ligne se coupe là où elle s'arrête.
  const cut = (word) => [...word].reduce((parts, c) => { const last = parts.at(-1); return largeurDe(last + c, size, bold) > wide && last ? [...parts, c] : [...parts.slice(0, -1), last + c]; }, ['']);
  return lisible(text).split(' ').flatMap(cut).reduce((lines, word) => { const last = lines.at(-1), longer = last ? `${last} ${word}` : word; return last === undefined || largeurDe(longer, size, bold) > wide ? [...lines, word] : [...lines.slice(0, -1), longer]; }, []);
}

const n = (v) => String(Math.round(v * 1000) / 1000), hex = (text) => [...lisible(text)].map((c) => byteOf(c).toString(16).padStart(2, '0')).join('');
const shade = (v) => (Array.isArray(v) ? v : [v, v, v]).map(n).join(' ');
/**
 * Dessine une liste d'éléments, en millimètres, l'origine en bas à gauche.
 * @param {object[]} items `{ trait, ferme?, epais?, gris?, tirets?, plein? }` : ligne ; `{ texte, x, y, taille, gras?, aligne?, gris?, angle? }` ; `{ image, x, y, w, h }` ; `{ forme, x, y, cadre }` : un morceau d'une feuille
 * @returns {string} opérateurs PDF
 */
export function dessiner(items) {
  return items.map((it) => {
    if (it.trait) {
      const [first, ...rest] = it.trait, path = `${n(first[0])} ${n(first[1])} m ${rest.map(([x, y]) => `${n(x)} ${n(y)} l`).join(' ')}${it.ferme ? ' h' : ''}`, fill = it.plein !== undefined, line = it.epais !== undefined || !fill;
      return `q ${line ? `${n(it.epais ?? 0.25)} w ${shade(it.gris ?? 0)} RG` : ''} ${fill ? `${shade(it.plein)} rg` : ''} [${(it.tirets ?? []).map(n).join(' ')}] 0 d 1 J 1 j ${path} ${fill && line ? 'B' : fill ? 'f' : 'S'} Q`;
    }
    if (it.texte !== undefined) {
      const wide = largeurDe(it.texte, it.taille, it.gras), back = it.aligne === 'centre' ? wide / 2 : it.aligne === 'droite' ? wide : 0, a = ((it.angle ?? 0) * Math.PI) / 180, [c, s] = [Math.cos(a), Math.sin(a)];
      return `BT /${it.gras ? 'G' : 'M'} ${n(it.taille)} Tf ${shade(it.gris ?? 0)} rg ${n(c)} ${n(s)} ${n(-s)} ${n(c)} ${n(it.x - back * c)} ${n(it.y - back * s)} Tm <${hex(it.texte)}> Tj ET`;
    }
    if (it.image) return `q ${n(it.w)} 0 0 ${n(it.h)} ${n(it.x)} ${n(it.y)} cm /${it.image} Do Q`;
    const { x, y, w, h } = it.cadre;
    return `q ${n(x)} ${n(y)} ${n(w)} ${n(h)} re W n 1 0 0 1 ${n(it.x)} ${n(it.y)} cm /${it.forme} Do Q`;
  }).join('\n');
}

const latin = (text) => Uint8Array.from(text, (c) => c.charCodeAt(0) & 255);
/** Un texte de la fiche du document, lu par tous les lecteurs. */
const wide = (text) => `<FEFF${Array.from({ length: text.length }, (_, i) => text.charCodeAt(i).toString(16).padStart(4, '0')).join('')}>`;
async function squeezed(bytes) {
  if (typeof CompressionStream === 'undefined') return null;
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
}

/**
 * @param {{ titre: string, auteur?: string }} info
 * @returns un document : `image`, `forme`, `page`, puis `fini`
 */
export function creerPdf({ titre, auteur = '' }) {
  const objects = [null], add = (dict, stream = null) => { objects.push({ dict, stream }); return objects.length - 1; }, put = (k, dict) => { objects[k] = { dict, stream: null }; };
  const catalog = add(''), tree = add(''), fonts = [['M', 'Helvetica'], ['G', 'Helvetica-Bold']].map(([key, name]) => `/${key} ${add(`<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`)} 0 R`).join(' '), named = new Map(), pages = [];
  const resources = () => `<< /Font << ${fonts} >> /XObject << ${[...named].map(([key, id]) => `/${key} ${id} 0 R`).join(' ')} >> >>`;
  return {
    /** Une photo JPEG. @param {Uint8Array} jpeg @param {number} w @param {number} h en pixels @returns {string} son nom, pour `dessiner` */
    image(jpeg, w, h) { const key = `I${named.size}`; named.set(key, add(`/Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, { bytes: jpeg, raw: true })); return key; },
    /** Une feuille dessinée une seule fois, dont chaque page montrera un morceau. @param {number} w @param {number} h en millimètres @param {object[]} items */
    forme(w, h, items) { const key = `F${named.size}`; named.set(key, add(`/Type /XObject /Subtype /Form /BBox [0 0 ${n(w)} ${n(h)}] /Resources ${resources()}`, { bytes: latin(dessiner(items)) })); return key; },
    /** @param {[number, number]} size en millimètres @param {object[]} items @param {{ x: number, y: number, w: number, h: number, url: string }[]} [liens] */
    page([w, h], items, liens = []) {
      const content = add('', { bytes: latin(`${n(POINT)} 0 0 ${n(POINT)} 0 0 cm\n${dessiner(items)}`) }), box = (l) => [l.x, l.y, l.x + l.w, l.y + l.h].map((v) => n(v * POINT)).join(' ');
      const links = liens.map((l) => add(`<< /Type /Annot /Subtype /Link /Rect [${box(l)}] /Border [0 0 0] /A << /S /URI /URI (${l.url}) >> >>`));
      pages.push(add(`<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 ${n(w * POINT)} ${n(h * POINT)}] /Resources ${resources()} /Contents ${content} 0 R${links.length ? ` /Annots [${links.map((k) => `${k} 0 R`).join(' ')}]` : ''} >>`));
    },
    get pages() { return pages.length; },
    /** @returns {Promise<Blob>} */
    async fini() {
      // « Aucune mise à l'échelle » : sans cela, une imprimante rétrécirait le patron pour ses marges.
      put(catalog, `<< /Type /Catalog /Pages ${tree} 0 R /Lang (fr) /ViewerPreferences << /PrintScaling /None /DisplayDocTitle true >> >>`); put(tree, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((k) => `${k} 0 R`).join(' ')}] >>`);
      const info = add(`<< /Title ${wide(titre)} /Author ${wide(auteur)} /Creator ${wide(auteur)} >>`), parts = [latin('%PDF-1.7\n%âãÏÓ\n')], starts = [];
      let at = parts[0].length; const push = (bytes) => { parts.push(bytes); at += bytes.length; };
      for (const [k, item] of objects.entries()) {
        if (!item) continue;
        starts[k] = at;
        if (!item.stream) { push(latin(`${k} 0 obj\n${item.dict}\nendobj\n`)); continue; }
        const small = item.stream.raw ? null : await squeezed(item.stream.bytes), bytes = small ?? item.stream.bytes;
        push(latin(`${k} 0 obj\n<< ${item.dict} /Length ${bytes.length}${small ? ' /Filter /FlateDecode' : ''} >>\nstream\n`)); push(bytes); push(latin('\nendstream\nendobj\n'));
      }
      const table = at;
      push(latin(`xref\n0 ${objects.length}\n0000000000 65535 f \n${starts.slice(1).map((s) => `${String(s).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${table}\n%%EOF\n`));
      return new Blob(parts, { type: 'application/pdf' });
    },
  };
}
