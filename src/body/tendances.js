// Les tendances : des gestes de mode relevés dans les vidéos courtes de 2025 et 2026, recomposés pour la maison.
// Aucune chorégraphie signée ni aucun son n'est repris. Sources et dates : reports/Tendances TikTok du défilé.md.
import { HAND_ON_HIP } from './attitudes.js';
import { DANSES } from './danses.js';

/*
 * Tous ces mouvements sont animés dans Blender à partir de ce catalogue : `npm run mouvements` après chaque changement de `tempo`, de `style` ou de `beats`.
 * `kind` : 'defile' marche sur la piste et joue sa phrase au bout, 'pose' la joue en boucle sur le socle, 'danse' aussi, sans la tige (danses.js), 'salut' une seule fois.
 * `tempo` : 1 = un pas toutes les deux tiers de seconde ; `pulse` : temps de musique par pas ; `slow` : vitesse du tissu ; `style` : voir plus bas.
 * `beats` : `pose` (attitudes.js), `move` (temps pour y venir) et `hold` (temps tenus). Sur la piste, le premier `move` est l'arrivée : un pas qui porte, un pas qui place.
 *   `spin` : demi-tours faits à petits pas ; `turn` : angle du plateau, en degrés ; `mirror` : la pose vue dans un miroir ; `by` : place gagnée, en mètres, vers sa gauche et vers l'avant ;
 *   `shot` : cadre pris quand le geste part ; `flash` : éclair quand la pose tombe ; `change` : la tenue passe à sa seconde version, le dos au public.
 * `wide` : les bras s'ouvrent, la vidéo prend plus de champ ; `nonstop` : aucune pose, la marche repart dans l'autre sens sans s'arrêter ; `frozen` : une pose tenue ne respire pas ; `still` : la pose des photos.
 * Sur la piste, le corps ne tourne qu'à petits pas (`spin`). Sur le socle, c'est le plateau qui tourne (`turn`) ; de face, il est à 22 degrés.
 *
 * `style` : `step` longueur d'un pas, en mètres ; `sway` ampleur du déhanché, 1 pour la marche captée ; `line` 0 pour des pas écartés, 1 pour un pied devant l'autre ;
 *   `swing` balancier des bras ; `lift` 1 pour un genou bien levé ; `lean` degrés dont le buste part en arrière ; `gaze` degrés dont la tête se tourne ; `elbows` degrés dont les coudes s'écartent ;
 *   `weight` mètres dont le bassin descend ; `pause` part du pas passée en suspens sur la jambe d'appui ; `hold` os tenus pendant toute la marche.
 */
const STEP = 2 / 3, IMAGES = 60; // une marche dure un nombre entier d'images dans Blender, à 30 par seconde pour deux pas
/** Durée d'un temps, en secondes, longueur d'un pas, en mètres, et vitesse au sol. Blender suit ces mêmes temps. @param {{ tempo?: number, style?: { step: number } }} trend */
export const paceOf = ({ tempo = 1, style: { step } = { step: 0 } }) => { const beat = Math.round((STEP * IMAGES) / tempo) / IMAGES; return { beat, step, speed: step / beat }; };
/** La marche de la maison, et sa pose au bout de la piste. */
export const MAISON = { kind: 'defile', style: { step: 0.6 }, beats: [{ pose: 'poser', hold: 4.5, move: 2 }] };

const bow = (turn) => [{ pose: 'coeur', hold: 2, move: 1, turn, flash: true }, { pose: 'reverence', hold: 2, move: 2.5 }, { pose: 'poser', hold: 3, move: 2.5 }];

export const TENDANCES = {
  haut: {
    kind: 'defile', label: 'Pas haut', note: 'Genou levé, talon replié, un pied devant l’autre.', still: 'deux-hanches',
    tempo: 1.1, style: { step: 0.6, lift: 1, line: 0.9, swing: 1.25, lean: 3 }, shots: { aller: 'tendance-basse', pose: 'defile-face' },
    beats: [{ pose: 'deux-hanches', hold: 2, move: 2, flash: true }, { pose: 'cuisses', hold: 2.5, move: 1.5, shot: 'tendance-basse', flash: true }, { pose: 'poser', hold: 0.5, move: 1.5, shot: 'defile-face' }],
  },
  dehanche: {
    kind: 'defile', label: 'Déhanché', note: 'Les hanches très marquées, puis trois poses, une par éclair.', still: 'nuque',
    tempo: 1.08, style: { step: 0.5, sway: 1.7, line: 1, swing: 1.25 }, shots: { aller: 'tendance-basse', pose: 'defile-face' },
    beats: [{ pose: 'vitrine', hold: 1.5, move: 2, flash: true }, { pose: 'nuque', hold: 2, move: 1, shot: 'tendance-buste', flash: true }, { pose: 'taille', hold: 2, move: 1.2, shot: 'defile-face', flash: true }, { pose: 'poser', hold: 0.5, move: 1.5 }],
  },
  calme: {
    kind: 'defile', label: 'Pas calme', note: 'Une marche lente et droite, puis une main sur le cœur.', still: 'coeur',
    tempo: 0.86, style: { step: 0.52, sway: 0.8, swing: 0.6, lean: 2 }, shots: { aller: 'passage-bas', pose: 'defile-face' },
    beats: [{ pose: 'poser', hold: 1, move: 2 }, { pose: 'coeur', hold: 3, move: 1.5, shot: 'tendance-buste' }, { pose: 'poser', hold: 0.5, move: 1.5, shot: 'defile-face' }],
  },
  soir: {
    kind: 'defile', label: 'Pas du soir', note: 'Une main sur la hanche, un demi-tour, et le regard par-dessus l’épaule.', still: 'epaule',
    tempo: 0.92, style: { step: 0.5, sway: 1.3, line: 0.8, hold: HAND_ON_HIP.L }, shots: { aller: 'tendance-basse', pose: 'defile-face' },
    beats: [{ pose: 'vitrine', hold: 0.5, move: 2 }, { pose: 'epaule', hold: 2, move: 3, spin: 1, shot: 'tendance-dos', flash: true }, { pose: 'taille', hold: 1.5, move: 3, spin: 1, shot: 'defile-face', flash: true }, { pose: 'poser', hold: 0.5, move: 1.2 }],
  },
  tour: {
    kind: 'defile', label: 'Grand tour', note: 'Au bout de la piste, un tour complet qui ouvre la jupe.', still: 'jupe',
    style: { step: 0.56, sway: 1.25, line: 0.6 }, shots: { aller: 'tendance-basse', pose: 'defile-face' },
    beats: [{ pose: 'vitrine', hold: 1, move: 2, flash: true }, { pose: 'jupe', hold: 2, move: 6, spin: 2, flash: true }, { pose: 'poser', hold: 0.5, move: 1.2 }],
  },
  volte: {
    kind: 'defile', label: 'Volte-face', note: 'Le mannequin tourne le dos, et la tenue échange ses deux couleurs.', still: 'deux-hanches',
    tempo: 1.15, style: { step: 0.58, sway: 1.25, line: 0.7, swing: 1.1 }, shots: { aller: 'tendance-basse', pose: 'defile-face' },
    beats: [{ pose: 'vitrine', hold: 1, move: 2, flash: true }, { pose: 'poser', hold: 0, move: 2.5, spin: 1, change: true, flash: true }, { pose: 'taille', hold: 2, move: 3.5, spin: 1, slow: 0.5, flash: true }, { pose: 'deux-hanches', hold: 1.5, move: 1.2, flash: true }, { pose: 'poser', hold: 0.5, move: 1.2 }],
  },
  ralenti: {
    kind: 'defile', label: 'Ralenti', note: 'Le corps et le tissu ralentissent, la musique garde son tempo.', still: 'jupe',
    tempo: 0.5, pulse: 2, slow: 0.5, style: { step: 0.56, sway: 1.2, line: 0.6 }, shots: { aller: 'tendance-basse', pose: 'passage-profil' },
    beats: [{ pose: 'jupe', hold: 1, move: 2 }, { pose: 'taille', hold: 1.5, move: 1, shot: 'tendance-buste' }, { pose: 'poser', hold: 0.5, move: 1, shot: 'defile-face' }],
  },
  sans: {
    kind: 'defile', label: 'Demi-tour sans arrêt', note: 'Un grand pas de côté, la pointe arrière pivote, et la marche repart.', still: 'croise', nonstop: true,
    tempo: 1.21, style: { step: 0.64, sway: 1.15, line: 0.8, swing: 0.9, lean: 2 }, shots: { aller: 'tendance-basse', pose: 'defile-face' },
    beats: [{ hold: 1, move: 1, flash: true }],
  },
  habitee: {
    kind: 'defile', label: 'Marche habitée', note: 'Des petits pas lourds et fiers, un arrêt figé, puis un tour lent.', still: 'fiere', frozen: true,
    tempo: 0.74, style: { step: 0.34, sway: 1.35, line: 0.3, swing: 0.3, lean: 5, elbows: 22, weight: 0.012, pause: 0.6 }, shots: { aller: 'passage-bas', pose: 'defile-face' },
    beats: [{ pose: 'fiere', hold: 2, move: 2, flash: true }, { pose: 'epaule', hold: 1, move: 2.25, spin: 1, shot: 'tendance-dos' }, { pose: 'fiere', hold: 1.5, move: 2.25, spin: 1, shot: 'defile-face', flash: true }],
  },
  danse: {
    kind: 'defile', label: 'Pas dansé', note: 'Un balancé à droite, un à gauche, un tour bras ouverts, et le dos se cambre.', still: 'envol', wide: true,
    tempo: 1.25, style: { step: 0.54, sway: 1.35, line: 0.6, swing: 1.15 }, shots: { aller: 'tendance-basse', pose: 'tendance-large' },
    beats: [
      { pose: 'vitrine', hold: 0, move: 2, flash: true }, { pose: 'balance', hold: 0, move: 1.5, mirror: true, by: [-0.26, 0] }, { pose: 'balance', hold: 0, move: 1.5, by: [0.26, 0] },
      { pose: 'envol', hold: 0.5, move: 3.5, spin: 2, flash: true }, { pose: 'cambre', hold: 0.25, move: 1.5, by: [0, -0.24] }, { pose: 'plie', hold: 0, move: 1.5, by: [0, 0.24] },
      { pose: 'vitrine', hold: 0, move: 1.5, mirror: true }, { pose: 'nuque', hold: 1.5, move: 1.5, flash: true },
    ],
  },
  declic: {
    kind: 'pose', label: 'Déclic', note: 'Le corps relâché, puis quatre poses nettes, une par éclair.', still: 'nuque', shot: 'tenue',
    beats: [{ pose: 'relache', hold: 2, move: 1.2 }, { pose: 'nuque', hold: 2, move: 0.7, flash: true, turn: 14 }, { pose: 'taille', hold: 2, move: 0.8, turn: 48, flash: true, shot: 'tendance-buste' }, { pose: 'deux-hanches', hold: 2, move: 0.9, turn: 20, flash: true, shot: 'tenue' }, { pose: 'cuisses', hold: 2, move: 0.8, turn: 24, flash: true }],
  },
  mains: {
    kind: 'pose', label: 'Mains posées', note: 'Les paumes sur les cuisses, puis une main sur le cœur.', still: 'cuisses', shot: 'tenue',
    beats: [{ pose: 'cuisses', hold: 4, move: 1.5, turn: 24, flash: true }, { pose: 'coeur', hold: 3, move: 1.5, turn: 4, shot: 'tendance-buste' }, { pose: 'taille', hold: 3, move: 1.5, turn: 44, shot: 'tenue' }],
  },
  regard: {
    kind: 'pose', label: 'Par-dessus l’épaule', note: 'De trois quarts, puis de dos, le regard tourné vers vous.', still: 'epaule', shot: 'tenue',
    beats: [{ pose: 'taille', hold: 2, move: 2, turn: 50 }, { pose: 'epaule', hold: 4, move: 3, turn: 236, flash: true }, { pose: 'jupe', hold: 2, move: 3, turn: 384, flash: true }],
  },
  quarts: {
    kind: 'pose', label: 'Quarts de tour', note: 'Un arrêt de face, de profil, de dos, puis de l’autre profil.', still: 'croise', shot: 'tenue',
    beats: [{ pose: 'vitrine', hold: 2, move: 1.6, turn: 22, flash: true }, { pose: 'croise', hold: 2, move: 1.6, turn: 112, flash: true }, { pose: 'jupe', hold: 2, move: 1.6, turn: 202, flash: true }, { pose: 'poser', hold: 2, move: 1.6, turn: 292, flash: true }],
  },
  immobile: {
    kind: 'pose', label: 'Arrêt sur image', note: 'Le mannequin se fige et le plateau montre toute la tenue.', still: 'vitrine', shot: 'tenue', frozen: true,
    beats: [{ pose: 'vitrine', hold: 1, move: 1, turn: 22 }, { pose: 'vitrine', hold: 1, move: 12, turn: 382 }],
  },
  courbette: { kind: 'pose', label: 'Révérence', note: 'Une main sur le cœur, puis un salut, genoux pliés.', still: 'coeur', shot: 'tenue', beats: bow(20) },
  ...DANSES,
  // Ferme le grand défilé.
  salut: { kind: 'salut', beats: bow(0) },
};
