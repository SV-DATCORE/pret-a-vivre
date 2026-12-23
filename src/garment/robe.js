// Peint le patron de la robe : où tombent les motifs sur la jupe et le corsage, et ses finitions.
import { BUSTIER_LOW, DRESS, SIZE } from './atlas.js';

const PX = SIZE / DRESS.size, OFFSET = 0.045; // les motifs sont dessinés à 4,5 cm sous leur hauteur réelle, comme sur les hauts
const { skirt, bodice, waist } = DRESS;
const down = (metres) => SIZE - metres * PX, SPLIT = 0.915; // hauteur qui sépare la jupe du corsage sur la feuille

// Le long du milieu du devant, le motif passe du corsage à la jupe sans sauter à la taille.
const onBodice = (y) => down(bodice.waist + y + OFFSET - waist);
const onSkirt = (y) => down(skirt.at[1] - skirt.inner - (waist - y - OFFSET));
const PIECES = [
  { cx: skirt.at[0], Y: onSkirt, dir: 1, low: waist - OFFSET - (skirt.at[1] - skirt.inner), clip: [0, 0, DRESS.size, SPLIT] },
  { cx: bodice.front, Y: onBodice, dir: 1, low: 1.1, clip: [0, SPLIT, DRESS.size / 2, DRESS.size - SPLIT] },
  { cx: bodice.back, Y: onBodice, dir: -1, low: 1.1, clip: [DRESS.size / 2, SPLIT, DRESS.size / 2, DRESS.size - SPLIT] },
];

// Le bustier seul descend plus bas que le corsage de la robe : ses deux pièces prennent toute la hauteur.
const LONG = PIECES.slice(1).map((p) => ({ ...p, low: .9, clip: [p.clip[0], BUSTIER_LOW, p.clip[2], DRESS.size - BUSTIER_LOW] }));

const sheet = (pieces) => ({
  px: PX,
  each: (ctx, draw) => pieces.forEach(({ cx, Y, dir, low, clip: [x, y, w, h] }) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x * PX, down(y + h), w * PX, h * PX);
    ctx.clip();
    draw(cx * PX, Y, dir, low);
    ctx.restore();
  }),
});
/** Feuilles de la robe et du bustier, pour les motifs de fabric.js. */
export const DRESS_SHEET = sheet(PIECES), BUSTIER_SHEET = sheet(LONG);

/** Finitions du bustier : un gros-grain à la taille, ou une basque contrastée. */
export function trimBustier(ctx, { galon, second }) {
  const y = down(bodice.waist);
  if (galon === 'simple') return;
  ctx.fillStyle = second;
  if (galon === 'filet') ctx.fillRect(0, y - .004 * PX, SIZE, .008 * PX); else ctx.fillRect(0, y, SIZE, SIZE - y);
}

// Bande qui suit le tour de la jupe, entre deux rayons du patron.
function ring(ctx, from, to, color) {
  const [x, y] = [skirt.at[0] * PX, down(skirt.at[1])];
  ctx.beginPath();
  ctx.arc(x, y, ((from + to) / 2) * PX, 0, Math.PI);
  Object.assign(ctx, { strokeStyle: color, lineWidth: (to - from) * PX });
  ctx.stroke();
}

/** Finitions : passepoil à la taille et au-dessus de l'ourlet, ou ceinture et bande d'ourlet contrastées. */
export function trimDress(ctx, { galon, second }) {
  const { inner, outer } = skirt;
  if (galon === 'contraste') { ring(ctx, inner - 0.01, inner + 0.036, second); ring(ctx, outer - 0.07, outer + 0.01, second); }
  if (galon === 'filet') { ring(ctx, inner - 0.01, inner + 0.006, second); ring(ctx, outer - 0.034, outer - 0.026, second); }
}
