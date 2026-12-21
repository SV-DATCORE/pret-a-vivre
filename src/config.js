// Textes, couleurs et préréglages du studio. Le nom se change ici, une seule fois.
export const NAME = 'Prêt-à-Vivre';
export const SIGNATURE = 'Powered by SV DATCORE';

export const THREADS = [
  { id: 'craie', label: 'Craie', hex: '#f6f3ec' }, { id: 'encre', label: 'Encre', hex: '#06243a' }, { id: 'lagon', label: 'Lagon', hex: '#35aecb' },
  { id: 'coquelicot', label: 'Coquelicot', hex: '#e2382d' }, { id: 'bouton-dor', label: "Bouton d'or", hex: '#f7bd16' }, { id: 'sapin', label: 'Sapin', hex: '#14543f' },
  { id: 'menthe', label: 'Menthe', hex: '#9fd8c0' }, { id: 'malabar', label: 'Malabar', hex: '#f58fb4' }, { id: 'prune', label: 'Prune', hex: '#5a2149' },
  { id: 'havane', label: 'Havane', hex: '#8a4b2a' }, { id: 'ciel', label: 'Ciel', hex: '#a9c8ef' }, { id: 'ardoise', label: 'Ardoise', hex: '#4d5663' },
];
export const hexOf = (id) => THREADS.find((t) => t.id === id)?.hex ?? id;

export const SETS = {
  travail: { label: 'Salon bleu', wall: '#214988', floor: '#14284c', key: 2.15, ambient: 0.42, accent: '#f7bd16', spot: 0 },
  craie: { label: 'Galerie perle', wall: '#e4dacc', floor: '#ac9c84', key: 1.9, ambient: 0.5, accent: '#e2382d', spot: 0 },
  nuit: { label: 'Nuit couture', wall: '#37182e', floor: '#170f1b', key: 0.85, ambient: 0.23, accent: '#f7bd16', spot: 1 },
};
export const SKINS = [{ label: 'Ébène', hex: '#5e3829' }, { label: 'Acajou', hex: '#8f573b' }, { label: 'Miel', hex: '#c0845a' }, { label: 'Sable', hex: '#e2b08c' }, { label: 'Ivoire', hex: '#f3d6c2' }];
export const HAIRS = [{ id: 'boucles', label: 'Boucles' }, { id: 'chignon', label: 'Chignon' }, { id: 'carre', label: 'Carré' }, { id: 'court', label: 'Court' }];
export const FONTS = [
  { id: 'Bagel Fat One', label: 'Rond' }, { id: 'Graduate', label: 'Universitaire' }, { id: 'Yellowtail', label: 'Cursive' }, { id: 'Archivo Variable', label: 'Bâton', weight: 800 },
];
export const ANIMATIONS = { defiler: 'Défiler', tourner: 'Tourner', poser: 'Poser', catalogue: 'Catalogue' };
export const FINISHES = { broderie: 'Broderie', impression: 'Impression' };

const svg = (body) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="800" height="800">${body}</svg>`)}`;
const COMETE = svg('<path d="M200 22 356 78v128c0 92-70 146-156 176C114 352 44 298 44 206V78Z" fill="#f7bd16"/><path d="M200 60 320 104v102c0 70-52 112-120 138C132 318 80 276 80 206V104Z" fill="#06243a"/><path d="m232 132 14 40 42 2-33 26 11 41-34-23-35 23 12-41-33-26 42-2Z" fill="#f6f3ec"/><path d="M106 262c34-8 60-26 82-56l14 10c-22 34-50 56-88 64ZM118 224c22-6 40-18 54-36l12 10c-16 20-36 34-60 40Z" fill="#e2382d"/>');
const MIRABELLE = svg('<circle cx="200" cy="236" r="122" fill="#f7bd16"/><path d="M200 120c-30 60-30 170 0 236-58-40-64-180 0-236Z" fill="#e08a12"/><path d="M196 122c-4-40 14-74 46-96l14 18c-24 18-36 44-34 78Z" fill="#8a4b2a"/><path d="M226 86c30-44 80-54 122-38-18 42-70 66-122 38Z" fill="#14543f"/>');
const TOUCAN = svg('<path d="M92 118c0-52 42-86 96-86 60 0 100 40 100 96v96c0 84-50 144-118 144-18 0-34-4-46-10 34-24 46-58 38-102-42-20-70-66-70-138Z" fill="#06243a"/><path d="M150 118c0-30 22-52 52-52s52 22 52 52v36c0 30-22 50-52 50s-52-20-52-50Z" fill="#f6f3ec"/><circle cx="206" cy="116" r="20" fill="#35aecb"/><path d="M262 78c64-10 112 26 116 92 2 24-10 38-26 34-18-46-48-58-98-54Z" fill="#f7bd16"/><path d="M340 128c24 14 38 34 38 60-2 12-12 20-26 16-4-30-8-52-12-76Z" fill="#e2382d"/>');
const VAGUE = svg('<circle cx="200" cy="200" r="168" fill="#14543f"/><path d="M62 236c44-96 130-136 206-96 34 18 48 56 30 84-14 22-46 24-62 6 34 2 40-30 14-42-44-20-92 18-96 84-32 6-64-6-92-36Z" fill="#f6f3ec"/><path d="M74 262c40 34 86 34 126 10s84-20 134 6c-28 56-74 88-134 88-56 0-100-38-126-104Z" fill="#9fd8c0"/><circle cx="292" cy="112" r="26" fill="#f7bd16"/>');

export const LOGOS = { datcore: { label: 'SV DATCORE', src: './logos/svdatcore.png' }, comete: { src: COMETE }, mirabelle: { src: MIRABELLE }, toucan: { src: TOUCAN }, vague: { src: VAGUE } };

const base = { port: 'libre', coupe: 'droite', tissu: 'uni', galon: 'simple', poche: false, numero: '', nom: '', finition: 'broderie' };
export const EXAMPLES = [
  { id: 'datcore', title: 'SV DATCORE', note: 'Chemise d’équipe, brodée au cœur', logo: { kind: 'demo', id: 'datcore' }, design: { ...base, type: 'chemise', port: 'rentre', coupe: 'cintree', galon: 'contraste', poche: true, corps: 'craie', second: 'ciel', manches: 'craie', bas: 'encre', motif: 'uni', zones: ['coeur'] } },
  { id: 'cometes', title: 'Les Comètes FC', note: 'Maillot de match imprimé', logo: { kind: 'demo', id: 'comete' }, design: { ...base, type: 'maillot', galon: 'filet', tissu: 'brillant', corps: 'coquelicot', second: 'bouton-dor', manches: 'coquelicot', bas: 'encre', motif: 'echarpe', zones: ['coeur', 'manche'], numero: '10', nom: 'COMÈTE', finition: 'impression' } },
  { id: 'mirabelle', title: 'Hôtel Mirabelle', note: 'Uniforme d’accueil, col brodé', logo: { kind: 'demo', id: 'mirabelle' }, design: { ...base, type: 'chemise', galon: 'filet', tissu: 'brillant', corps: 'sapin', second: 'bouton-dor', manches: 'sapin', bas: 'craie', motif: 'uni', zones: ['col', 'col2', 'dos'] } },
  { id: 'toucan', title: 'Café Toucan', note: 'Marinière de service', logo: { kind: 'demo', id: 'toucan' }, design: { ...base, type: 'maillot', corps: 'craie', second: 'lagon', manches: 'craie', bas: 'lagon', motif: 'bandes', zones: ['torse'], finition: 'broderie' } },
  { id: 'vague', title: 'Club de la Vague', note: 'Moitié-moitié, brodé partout', logo: { kind: 'demo', id: 'vague' }, design: { ...base, type: 'maillot', tissu: 'mat', galon: 'contraste', corps: 'malabar', second: 'menthe', manches: 'craie', bas: 'sapin', motif: 'moitie', zones: ['coeur', 'manche', 'dos'] } },
];
