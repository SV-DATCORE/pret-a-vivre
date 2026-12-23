// Textes, couleurs et préréglages du studio. Le nom se change ici, une seule fois.
export const NAME = 'Prêt-à-Vivre';
export const SIGNATURE = 'Powered by SV DATCORE';

// Six teintes de couture, celles de la visite et de la collection, puis douze fils de tous les jours.
export const THREADS = [
  { id: 'garance', label: 'Garance', hex: '#980a1a' }, { id: 'noir', label: 'Noir', hex: '#121015' }, { id: 'ivoire', label: 'Ivoire', hex: '#f1e7d8' },
  { id: 'or', label: 'Or', hex: '#c9a45c' }, { id: 'emeraude', label: 'Émeraude', hex: '#04603f' }, { id: 'outremer', label: 'Outremer', hex: '#1c2fa8' },
  { id: 'craie', label: 'Craie', hex: '#f6f3ec' }, { id: 'encre', label: 'Encre', hex: '#06243a' }, { id: 'lagon', label: 'Lagon', hex: '#35aecb' },
  { id: 'coquelicot', label: 'Coquelicot', hex: '#e2382d' }, { id: 'bouton-dor', label: "Bouton d'or", hex: '#f7bd16' }, { id: 'sapin', label: 'Sapin', hex: '#14543f' },
  { id: 'menthe', label: 'Menthe', hex: '#9fd8c0' }, { id: 'malabar', label: 'Malabar', hex: '#f58fb4' }, { id: 'prune', label: 'Prune', hex: '#5a2149' },
  { id: 'havane', label: 'Havane', hex: '#8a4b2a' }, { id: 'ciel', label: 'Ciel', hex: '#a9c8ef' }, { id: 'ardoise', label: 'Ardoise', hex: '#4d5663' },
];
export const hexOf = (id) => THREADS.find((t) => t.id === id)?.hex ?? id;

export const SETS = {
  travail: { label: 'Salon garance', wall: '#7d0f1d', floor: '#3d0811', key: 2.15, ambient: 0.42, accent: '#ffe9e3', spot: 0 },
  craie: { label: 'Galerie perle', wall: '#e3e2e7', floor: '#aaa6b4', key: 1.9, ambient: 0.5, accent: '#a50a1b', spot: 0 },
  nuit: { label: 'Nuit couture', wall: '#37182e', floor: '#170f1b', key: 0.85, ambient: 0.23, accent: '#ffe9e3', spot: 1 },
};
// Finitions du mannequin de vitrine. `coat` : vernis ; `sheen` et `thread` : toile tendue ; `shine` : force des reflets.
export const MANNEQUINS = [
  { id: 'blanc', label: 'Blanc mat', hex: '#dedbd5', rough: 0.62 }, { id: 'ivoire', label: 'Ivoire', hex: '#d6c09c', rough: 0.4, coat: 0.25 },
  { id: 'lin', label: 'Lin tendu', hex: '#bfab88', rough: 0.95, sheen: 0.5, thread: 1 }, { id: 'laque', label: 'Noir laqué', hex: '#101114', rough: 0.32, coat: 1, shine: 1.6 },
  { id: 'chrome', label: 'Chrome doux', hex: '#d3d6da', rough: 0.26, metal: 1, shine: 1.9 },
];
export const FONTS = [
  { id: 'Bagel Fat One', label: 'Rond' }, { id: 'Graduate', label: 'Universitaire' }, { id: 'Yellowtail', label: 'Cursive' }, { id: 'Archivo Variable', label: 'Bâton', weight: 800 },
];
export const ANIMATIONS = { defiler: 'Défiler', tourner: 'Tourner', poser: 'Poser', catalogue: 'Catalogue', vitrine: 'Vitrine', croise: 'Pas croisé' };
export const FINISHES = { broderie: 'Broderie', impression: 'Impression' };
