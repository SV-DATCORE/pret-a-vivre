// Les danses de la maison : trois chorégraphies originales, faites des gestes de l'atelier. Aucun enchaînement connu n'est repris.

/*
 * Une danse dure vingt temps : deux fois huit, puis un arrêt net. La dernière pose ramène à la première, et la vidéo tourne en boucle.
 * Elle se danse sur place, de face. Animée dans Blender comme les tendances (voir tendances.js) : `npm run mouvements` après chaque changement.
 * `beats` : en plus de `pose`, `move`, `hold`, `mirror`, `spin`, `flash` : `feet` place un pied ou les deux, [vers sa gauche, vers l'avant], en mètres ; un pied absent ne bouge pas.
 *   `weight` : 1 tout le poids à gauche, -1 à droite, le pied libre alors sur la pointe ; `still` : la pose tenue se fige.
 * `groove` : le balancement que le corps garde d'un bout à l'autre : `dip` mètres dont les genoux plient sur le temps ; `sway`, `roll`, `nod` degrés du bassin, des épaules, de la tête.
 * `rhythm` : musique composée pour elle (src/ui/rythmes.js).
 */
export const COUNTS = 20;
const L = (x, z = 0) => ({ L: [x, z] }), R = (x, z = 0) => ({ R: [x, z] });

export const DANSES = {
  mesure: {
    kind: 'danse', label: 'Sur mesure', note: 'Le mètre se déroule, monte, fait le tour de la taille, puis tout tourne.', still: 'metre-ouvert', shot: 'danse',
    tempo: 1.29, rhythm: 'mesure', groove: { dip: 0.045, sway: 4, roll: 3, nod: 5 },
    beats: [
      { pose: 'metre', hold: 0.14, move: 1.5, feet: { L: [0.1, 0], R: [-0.1, 0] } },
      { pose: 'metre-ouvert', hold: 0.14, move: 0.86, feet: L(0.22), weight: 0.4 }, { pose: 'metre', hold: 0.14, move: 0.86, feet: R(0.02), weight: 0.9 },
      { pose: 'metre-ouvert', mirror: true, hold: 0.14, move: 0.86, feet: R(-0.2), weight: -0.4 },
      { pose: 'hauteur', hold: 0.8, move: 0.86, feet: L(-0.02), weight: -0.9 }, { pose: 'hauteur', mirror: true, hold: 0.8, move: 1.2, feet: L(0.1), weight: 0.6 },
      { pose: 'tour-de-taille', hold: 0.14, move: 1.2, feet: R(-0.18), weight: 0.6 }, { pose: 'tour-de-taille', mirror: true, hold: 0.14, move: 0.86, weight: -0.6 }, { pose: 'metre', hold: 0, move: 0.86, feet: R(-0.1) },
      { pose: 'corolle', hold: 0.14, move: 4, spin: 2, feet: { L: [0.13, 0], R: [-0.13, 0] } }, { pose: 'metre', hold: 0.14, move: 0.86 }, { pose: 'gerbe', hold: 2.5, move: 0.86, feet: L(0.22), weight: 0.6, still: true, flash: true },
    ],
  },
  ciseaux: {
    kind: 'danse', label: 'Coup de ciseaux', note: 'Les bras se croisent, s’ouvrent en grand et tranchent chaque temps.', still: 'ciseaux-ouverts', shot: 'danse',
    tempo: 4 / 3, rhythm: 'ciseaux', groove: { dip: 0.05, sway: 2.5, roll: 5, nod: 7 },
    beats: [
      { pose: 'ciseaux-fermes', hold: 0.14, move: 0.86, feet: { L: [0.1, 0], R: [-0.1, 0] } },
      { pose: 'ciseaux-ouverts', hold: 0.14, move: 0.86, feet: L(0.22), weight: 0.4 }, { pose: 'ciseaux-fermes', hold: 0.14, move: 0.86, feet: L(0.1) },
      { pose: 'ciseaux-ouverts', mirror: true, hold: 0.14, move: 0.86, feet: R(-0.22), weight: -0.4 },
      { pose: 'coupe', hold: 0.14, move: 0.86, feet: R(-0.14) }, { pose: 'gerbe', hold: 0.14, move: 0.86, feet: L(0.16) },
      { pose: 'signal', hold: 0.14, move: 0.86, weight: 0.8 }, { pose: 'signal', mirror: true, hold: 0.14, move: 0.86, weight: -0.8 },
      { pose: 'ciseaux-fermes', hold: 0.14, move: 0.86, feet: { L: [0.1, 0] } }, { pose: 'ciseaux-ouverts', hold: 0.14, move: 0.86, feet: L(0.21, 0.06), weight: 0.4 },
      { pose: 'ciseaux-fermes', hold: 0.14, move: 0.86, feet: L(0.1) }, { pose: 'ciseaux-ouverts', mirror: true, hold: 0.14, move: 0.86, feet: R(-0.21, 0.06), weight: -0.4 },
      { pose: 'noeud', hold: 0.14, move: 0.86, feet: R(-0.16) }, { pose: 'gerbe', hold: 0.14, move: 0.86, feet: L(0.18) },
      { pose: 'aplomb', mirror: true, hold: 0.14, move: 0.86, weight: -0.7 }, { pose: 'ciseaux-fermes', hold: 0.14, move: 0.86, feet: { L: [0.1, 0], R: [-0.1, 0] } },
      { pose: 'ciseaux-ouverts', hold: 2.2, move: 0.86, feet: R(-0.22), weight: -0.5, still: true, flash: true }, { pose: 'aplomb', hold: 0.14, move: 0.8, weight: 0.7 },
    ],
  },
  fil: {
    kind: 'danse', label: 'Au fil', note: 'Le fil se tire de la hanche au plafond, passe dans l’aiguille, et la jupe suit.', still: 'fil-tire', shot: 'danse',
    tempo: 1.25, rhythm: 'fil', groove: { dip: 0.04, sway: 6, roll: 4, nod: 4 },
    beats: [
      { pose: 'bobine', hold: 0.3, move: 1.5, feet: { L: [0.12, 0], R: [-0.12, 0] }, weight: 0.5 }, { pose: 'fil-tire', hold: 0.4, move: 1.7, feet: R(-0.2), weight: -0.7 },
      { pose: 'bobine', mirror: true, hold: 0.3, move: 1.6, feet: L(0.08), weight: -0.5 }, { pose: 'fil-tire', mirror: true, hold: 0.4, move: 1.7, feet: L(0.2), weight: 0.7 },
      { pose: 'chas', hold: 0.6, move: 1.6, feet: R(-0.06), weight: 0.6 }, { pose: 'noeud', hold: 0.3, move: 1.4, feet: L(0.14) },
      { pose: 'volant', hold: 0.14, move: 1.7, feet: L(0.19), weight: 0.6 }, { pose: 'volant', mirror: true, hold: 0.14, move: 0.86, feet: R(-0.17), weight: -0.6 },
      { pose: 'volant', hold: 0.14, move: 0.86, weight: 0.6 }, { pose: 'volant', mirror: true, hold: 0.14, move: 0.86, weight: -0.6 },
      { pose: 'traine', hold: 2.5, move: 0.86, feet: L(0.12, 0.12), weight: -0.8, still: true, flash: true },
    ],
  },
};
