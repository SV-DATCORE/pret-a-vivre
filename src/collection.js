// La collection de la maison : six passages, dans l'ordre du défilé, et l'emblème brodé sur chacun.
const INK = '#121015', IVORY = '#f3eadc', GOLD = '#d2a955', RED = '#a80b1c';
const svg = (body) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="800" height="800">${body}</svg>`)}`;
// Le même pétale, répété autour du cœur de la fleur.
const whorl = (count, d, fill, turn = 0) => Array.from({ length: count }, (_, i) => `<path d="${d}" fill="${fill}" transform="rotate(${turn + (i * 360) / count} 200 200)"/>`).join('');
const dot = (r, fill) => `<circle cx="200" cy="200" r="${r}" fill="${fill}"/>`;

// La garance : une petite étoile à cinq pétales sur une couronne de feuilles étroites.
const MADDER = whorl(6, 'M200 176C168 128 168 66 200 14C232 66 232 128 200 176Z', GOLD, 30) + whorl(5, 'M200 196C158 158 164 104 200 66C236 104 242 158 200 196Z', IVORY) + dot(26, RED);
// L'aiguille de la maison, son chas et le fil qui la suit.
const NEEDLE = `<path d="M66 350C40 262 168 268 176 196C182 138 96 140 104 206C114 288 268 246 330 74" fill="none" stroke="${RED}" stroke-width="20" stroke-linecap="round"/><path d="M92 372 296 74c16-24 44-36 60-26 16 12 12 42-4 66L112 384c-14 8-26 0-20-12Z" fill="${GOLD}"/><path d="M312 104c12-18 24-28 30-24s2 18-10 36l-20 28c-8 8-20 0-14-12Z" fill="${INK}"/>`;
// Le loup d'Arlequin.
const MASK = `<path d="M200 142C150 96 66 92 14 128C16 210 60 288 126 288C166 288 176 250 200 236C224 250 234 288 274 288C340 288 384 210 386 128C334 92 250 96 200 142Z" fill="${RED}"/><path d="M72 176c34-26 76-20 96 16-32 26-76 22-96-16Z" fill="${INK}"/><path d="M328 176c-34-26-76-20-96 16 32 26 76 22 96-16Z" fill="${INK}"/><path d="M200 74 218 104 200 134 182 104Z" fill="${GOLD}"/>`;
// Une hirondelle, ailes ouvertes.
const SWALLOW = `<path d="M20 96C96 84 160 112 206 164C236 110 300 62 384 52C352 96 324 150 268 196C262 232 236 256 204 262L120 372L128 296L48 336L146 230C130 172 84 124 20 96Z" fill="${INK}"/><path d="M206 164c22 6 44 18 62 32-6 36-32 60-64 66 14-30 16-64 2-98Z" fill="${RED}"/>`;
// Le soleil qui passe entre deux lames.
const SUN = whorl(12, 'M200 112L184 20L216 20Z', GOLD) + dot(78, GOLD) + dot(46, RED);
// La fleur d'oranger, que portent les mariées.
const BLOSSOM = whorl(5, 'M200 190C132 156 138 52 200 22C262 52 268 156 200 190Z', '#ffffff') + whorl(5, 'M200 196C186 176 186 150 200 132C214 150 214 176 200 196Z', '#dcc9a3', 36) + dot(30, GOLD);

export const EMBLEMS = { garance: { src: svg(MADDER) }, aiguille: { src: svg(NEEDLE) }, loup: { src: svg(MASK) }, hirondelle: { src: svg(SWALLOW) }, soleil: { src: svg(SUN) }, oranger: { src: svg(BLOSSOM) } };

const cut = { port: 'libre', coupe: 'droite', tissu: 'uni', galon: 'simple', poche: false, motif: 'uni', numero: '', nom: '', finition: 'broderie' };
const emblem = (id) => ({ kind: 'demo', id });
/** Adresse de l'étape où les six passages défilent à la suite. */
export const PARADE = 'grand-defile';
// `decor` : la salle où le passage défile. `allure` : la tendance qu'il porte au grand défilé (src/body/tendances.js). `mannequin` : celui qu'il impose, quand l'ivoire se perdrait sur le blanc.
export const PASSAGES = [
  { id: 'garance', allure: 'dehanche', decor: 'nuit', title: 'Garance', note: 'Robe bustier en satin rouge', story: 'La garance est la plante dont la racine teignait les draps en rouge. Sa fleur est brodée sur le cœur.',
    logo: emblem('garance'), design: { ...cut, type: 'robe', tissu: 'brillant', corps: 'garance', second: 'or', manches: 'garance', bas: 'noir', zones: ['coeur'] } },
  { id: 'minuit', allure: 'calme', decor: 'travail', title: 'Minuit', note: 'Tunique en sergé noir, passepoil or', story: 'Col officier, manches trois-quarts et sept boutons dorés, sur un pantalon noir. L’aiguille de la maison est brodée sur la poitrine.',
    logo: emblem('aiguille'), design: { ...cut, type: 'tunique', galon: 'filet', corps: 'noir', second: 'or', manches: 'noir', bas: 'noir', zones: ['coeur'] } },
  { id: 'arlequine', allure: 'soir', decor: 'craie', title: 'Arlequine', note: 'Robe en crêpe noir, losanges or', story: 'Les losanges courent du bustier à l’ourlet et suivent chaque pli de la jupe. Le loup d’Arlequin se cache dans le dos.',
    logo: emblem('loup'), design: { ...cut, type: 'robe', coupe: 'cintree', galon: 'filet', corps: 'noir', second: 'or', manches: 'noir', bas: 'noir', motif: 'losanges', zones: ['dos'] } },
  { id: 'aube', allure: 'haut', decor: 'travail', title: 'L’Aube', note: 'Chemise en satin ivoire, col brodé', story: 'Une chemise cintrée, rentrée dans un pantalon noir. Deux hirondelles se font face sur les pointes du col.',
    logo: emblem('hirondelle'), design: { ...cut, type: 'chemise', port: 'rentre', coupe: 'cintree', tissu: 'brillant', corps: 'ivoire', second: 'or', manches: 'ivoire', bas: 'noir', zones: ['col', 'col2'] } },
  { id: 'persienne', allure: 'volte', decor: 'craie', title: 'Persienne', note: 'Robe en crêpe, rayures noires et ivoire', story: 'Droites sur le bustier, les rayures s’ouvrent en éventail dans la jupe, comme le jour entre deux lames.',
    logo: emblem('soleil'), design: { ...cut, type: 'robe', galon: 'contraste', corps: 'ivoire', second: 'noir', manches: 'ivoire', bas: 'noir', motif: 'rayures', zones: ['coeur'] } },
  { id: 'mariee', allure: 'habitee', decor: 'nuit', mannequin: 'laque', title: 'La Mariée', note: 'Robe en satin ivoire, coupe ample', story: 'Un défilé de haute couture se ferme sur la robe de mariée. Celle-ci porte une fleur d’oranger, presque ton sur ton.',
    logo: emblem('oranger'), design: { ...cut, type: 'robe', coupe: 'ample', tissu: 'brillant', corps: 'ivoire', second: 'or', manches: 'ivoire', bas: 'ivoire', zones: ['torse'] } },
];
