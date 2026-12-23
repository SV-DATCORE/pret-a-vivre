// Une colonne de texte sur la fiche : les phrases passent à la ligne, et le corps se resserre seulement quand tout ne tient pas.
const LINE = 1.34, AFTER = 0.34; // hauteur d'une ligne et jour entre deux phrases, en parts du corps

/** Coupe une phrase aux espaces. Un mot trop long reste entier : la feuille l'étrécit. */
function broken(text, fits) {
  return text.split(' ').reduce((lines, word) => {
    const last = lines.at(-1), longer = last === undefined ? word : `${last} ${word}`;
    return last !== undefined && fits(longer) ? [...lines.slice(0, -1), longer] : [...lines, word];
  }, []);
}

/**
 * Met des phrases en colonne.
 * @param {(text: string, size: number, weight: number) => number} widthOf largeur d'un texte, en pixels
 * @param {{ text: string, weight?: number }[]} items @param {{ width: number, height: number, most?: number, least?: number }} room
 * @returns {{ size: number, lines: { text: string, weight: number, y: number }[] }} `y` : ligne de base, comptée depuis la première
 */
export function flowed(widthOf, items, { width, height, most = 35, least = 21 }) {
  const at = (size) => {
    let y = 0;
    const lines = items.flatMap(({ text, weight = 450 }) => { const own = broken(text, (s) => widthOf(s, size, weight) <= width).map((s) => { const line = { text: s, weight, y }; y += LINE * size; return line; }); y += AFTER * size; return own; });
    return { size, lines };
  };
  for (let size = most; ; size -= 1) { const laid = at(size); if (size <= least || (laid.lines.at(-1)?.y ?? 0) <= height) return laid; }
}
