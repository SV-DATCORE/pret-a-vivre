// Fabrique d'éléments. Le texte passe toujours par textContent : rien n'est interprété comme du HTML.
export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === 'class') node.className = value;
    else if (key === 'style') Object.entries(value).forEach(([k, v]) => node.style.setProperty(k, v));
    else if (key in node && key !== 'list' && typeof value !== 'string') node[key] = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}
export function svg(tag, props = {}, ...children) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  Object.entries(props).forEach(([k, v]) => node.setAttribute(k, v));
  node.append(...children.flat());
  return node;
}

// Groupe de choix : de vrais boutons radio (ou cases), utilisables au clavier.
let serial = 0;
export function choices({ legend, options, onChange, multiple = false, kind = 'ruban', hideLegend = false }) {
  const name = `choix-${++serial}`;
  const items = options.map((option) => {
    const input = h('input', { type: multiple ? 'checkbox' : 'radio', name, value: String(option.id), 'aria-label': option.name, onChange: () => onChange(option.id, input.checked) });
    return { id: option.id, input, label: h('label', { class: 'choix', title: option.title }, input, h('span', {}, option.content ?? option.label)) };
  });
  const root = h('fieldset', { class: `choix-groupe ${kind}` }, h('legend', { class: hideLegend ? 'invisible' : '' }, legend), h('div', { class: 'rangee' }, items.map((i) => i.label)));
  return { root, items, set(value) { items.forEach((i) => { i.input.checked = multiple ? value.includes(i.id) : i.id === value; }); } };
}
const shown = (node) => Boolean(node) && node.offsetParent !== null && !node.disabled;
/** Ce qu'on tenait au clavier vient de disparaître : le premier de ceux-ci qui se voit le reprend, au lieu de repartir du haut de la page. @param {...HTMLElement} next par ordre de préférence */
export function handOver(...next) {
  const held = document.activeElement;
  if (held !== document.body && shown(held)) return;
  next.find(shown)?.focus({ preventScroll: true });
}
export const button = (label, onClick, kind = '') => h('button', { type: 'button', class: `bouton ${kind}`, onClick }, label);
