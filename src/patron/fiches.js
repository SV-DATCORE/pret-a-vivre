// Ce qu'un patron dit en plus des pièces : tissu conseillé, fournitures et ordre du montage.
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1), cm = (m) => `${Math.round(m * 100)} cm`;
/** Longueur de fermeture à acheter, au multiple de 5 cm. */
const zip = (m) => `fermeture à glissière de ${5 * Math.round(m * 20)} cm`;

/** Étapes d'un haut, dans l'ordre. */
export function monterHaut({ made, type, maille }) {
  const { ouverture, col, manche } = made, last = type === 'polo' ? 'Poser le col sur l’encolure.' : col === 'cote' ? 'Coudre le bord-côte en rond, puis l’étirer sur l’encolure.' : ['rabattu', 'montant', 'officier'].includes(col) ? 'Entoiler le col, le monter, le coudre à l’encolure et rabattre l’intérieur.' : 'Border l’encolure avec le biais.';
  return [
    made.pieces.some((p) => p.pinces.length) && 'Coudre les pinces et les repasser vers le milieu.',
    ouverture === 'boutons' && 'Entoiler les pattes du devant, les replier sur la pliure et les piquer.', ouverture === 'patte' && 'Fendre le devant et poser la patte de boutonnage.', ouverture === 'fente' && 'Fendre le dos au milieu et border la fente.',
    made.pieces.some((p) => p.nom === 'Poche') && 'Ourler la poche et la piquer sur le devant gauche.', made.pieces.some((p) => p.nom.startsWith('Empiècement')) && 'Coudre le dos entre les deux empiècements.',
    type === 'raglan' ? 'Coudre les manches au devant et au dos, crans sur crans.' : 'Coudre les épaules.', ouverture?.startsWith('glissiere') && `Poser la glissière au milieu ${ouverture.endsWith('devant') ? 'devant' : 'du dos'}.`, last,
    manche && type !== 'raglan' && (maille ? 'Monter les manches à plat, crans sur crans.' : 'Soutenir la tête des manches et les monter, crans sur crans.'), 'Fermer les côtés et le dessous des manches d’une seule couture.',
    made.poignets && 'Monter les poignets.', `Faire l’ourlet${maille ? ' à l’aiguille double' : ''}.`, made.boutons > 0 && 'Ouvrir les boutonnières et coudre les boutons.',
  ].filter(Boolean);
}
export const monterPantalon = ({ monte }) => ['Coudre les pinces du dos.', 'Assembler les côtés, en laissant 20 cm ouverts en haut à gauche pour la glissière.', 'Fermer les entrejambes, crans sur crans.', 'Enfiler une jambe dans l’autre et coudre la fourche d’un trait.', 'Poser la glissière.', monte ? 'Monter la ceinture entoilée.' : 'Finir la taille au gros-grain, à l’intérieur.', 'Marquer le pli au fer, puis faire les ourlets.'];
export const monterJupe = (kind) => ({
  plissee: ['Marquer les plis au fer, tous du même côté, et les bâtir en haut.', 'Poser la glissière, puis fermer la couture.', 'Monter la ceinture entoilée.', 'Faire l’ourlet et repasser les plis.'],
  etages: ['Assembler l’empiècement.', 'Fermer chaque volant en rond et le froncer sur deux fils.', 'Coudre les volants l’un à l’autre, puis à l’empiècement.', 'Poser la glissière.', 'Finir la taille au gros-grain, à l’intérieur.', 'Faire l’ourlet.'],
}[kind] ?? ['Assembler les panneaux, numéros sur numéros, en laissant ouverte la couture du milieu dos.', 'Poser la glissière au milieu du dos, puis finir la couture.', 'Finir la taille au gros-grain, à l’intérieur.', kind === 'crayon' ? 'Finir la fente et faire l’ourlet.' : 'Laisser pendre la jupe une nuit, égaliser, puis roulotter l’ourlet.']);
export const monterBustier = ({ jupe, devant }) => ['Assembler les panneaux du corsage, numéros sur numéros, puis ceux de la doublure.', 'Coudre une baleine sur chaque couture, à l’intérieur.', ...(jupe ? ['Assembler la jupe et la coudre à la taille du corsage.'] : []), `Poser la glissière au milieu ${devant ? 'devant' : 'du dos'}.`, 'Coudre la doublure en haut, endroit contre endroit, et la retourner.', jupe ? 'Laisser pendre la jupe une nuit, égaliser, puis roulotter l’ourlet.' : 'Rabattre le bas de la doublure à la main.'];
export const monterVeste = (kind) => ['Entoiler les devants, les parementures et le col.', ...(kind === 'manteau' ? ['Coudre le milieu dos du col châle, sur les devants et sur les parementures.'] : []), 'Poser les poches à leur repère.', 'Coudre les épaules, puis les côtés.', kind === 'manteau' ? 'Cranter l’angle de l’épaule et coudre le col à l’encolure du dos.' : 'Coudre le col à l’encolure et au haut des revers.', 'Coudre les parementures bord à bord, retourner et repasser la pliure des revers sans l’écraser.', 'Soutenir la tête des manches, les monter et poser les épaulettes.', 'Faire les ourlets, doubler, puis coudre le bouton.'];

/** Tissu conseillé. @param {{ label: string }} cloth @param {boolean} maille @param {boolean} attendu le modèle est fait pour une maille */
export const tissuDe = (cloth, maille, attendu) => `${cloth.label}${maille ? ', extensible d’au moins un quart en largeur' : attendu ? ' ; ce modèle est pensé pour une maille : prenez une taille de plus ou un tissu extensible' : ''}`;
/** @param {{ boutons?: number, glissiere?: number|null, baleines?: number, entoile?: boolean, grosGrain?: number|null, epaulettes?: boolean, garnitures?: string[] }} needs */
export const fournituresDe = ({ boutons = 0, taille = 11, glissiere = null, baleines = 0, entoile = false, grosGrain = null, epaulettes = false, garnitures = [] }) => [
  'fil assorti', boutons && `${boutons} bouton${boutons > 1 ? 's' : ''} de ${taille} mm`, glissiere && zip(glissiere), baleines && `${baleines} baleines souples`, entoile && 'entoilage thermocollant', grosGrain && `${cm(grosGrain + 0.05)} de gros-grain`, epaulettes && 'une paire d’épaulettes', ...garnitures.map(lower),
].filter(Boolean);
