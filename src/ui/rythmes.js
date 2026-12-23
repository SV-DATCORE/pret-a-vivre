// Les rythmes des danses, composés pour la maison : aucun son ni aucune mélodie n'est repris. Les ciseaux et la machine y tiennent la percussion.

/*
 * Un rythme dure vingt temps, comme sa danse : quatre mesures, puis une mesure d'arrêt où la musique retient son souffle.
 * Une portée est une ligne de seize doubles croches par mesure. Pour la batterie, « x » frappe et « o » frappe plus doucement ;
 * pour une mélodie, chaque chiffre est un degré de la gamme (`a` = 10), « . » un silence.
 * `scale` : notes MIDI de la gamme, `chords` : un accord par mesure, en degrés ; `swing` : retard des doubles croches faibles, en temps.
 */
export const BARS = 5, BEATS = 4, SLOTS = 4;
const REST = '.', SOFT = 0.55, OCTAVE = 12;

// La même mesure, quatre fois, puis la mesure d'arrêt.
const four = (bar, last = '................') => [bar, bar, bar, bar, last], pair = (a, b, last = '................') => [a, b, a, b, last];

export const RYTHMES = {
  // Une ligne claire et dansante, en la mineur : la grosse caisse sur chaque temps, l'accord entre les temps.
  mesure: {
    swing: 0.02, scale: [57, 59, 60, 62, 64, 65, 67], chords: [[5, 7, 9], [6, 8, 10], [7, 9, 11], [4, 6, 8], [7, 9, 11]],
    drums: {
      kick: four('x...x...x...x...', 'x...............'), clap: four('....x.......x...', 'x.........o.o.xx'), hat: four('..x...x...x...x.', '........o...o.o.'),
      aiguille: pair('o.oo..oo.o.oo.oo', 'o.oo..ooo..oo.oo'),
    },
    tunes: { bass: ['5..5..5...5.c.5.', '6..6..6...6.d.6.', '7..7..7...7.e.7.', '4..4..4...4.b.8.', '7...............'], stab: four('..x..x....x..x..', 'x...............'), pluck: ['9...7..9..b...9.', 'a...8..a..d...b.', '9...b..9..7.....', '8.6...8...b.a.8.', 'e.......9.b.e...'] },
  },
  // Sec et tranchant, en ré mineur : la basse grogne, les lames claquent.
  ciseaux: {
    swing: 0, scale: [50, 52, 53, 55, 57, 58, 60], chords: [[7, 9, 11], [7, 9, 11], [5, 7, 9], [6, 8, 10], [7, 9, 11]],
    drums: {
      kick: pair('x...x...x..xx...', 'x...x..xx...x.x.', 'x...............'), lame: four('....x.......x...', 'x...........x.xx'), hat: four('..x...x...x...x.', '............o.o.'),
      aiguille: four('oxooxoxooxooxoxo', '................'),
    },
    tunes: { bass: ['7.7..7.7.7..9.a.', '7.7..7.7.7..b.a.', '5.5..5.5.5..7.9.', '6.6..6.6.6.8.a.6', '7...............'], stab: pair('x.....x.........', 'x.....x....x....', 'x...............'), pluck: ['....e.....e.d.b.', '....e.....g.e.d.', '....c.....c.b.9.', '....d...d.b.a.8.', 'e...........7.9.'] },
  },
  // Rond et souple, en sol majeur : une percussion grave qui glisse, des accords doux, un shaker.
  fil: {
    swing: 0.045, scale: [55, 57, 59, 60, 62, 64, 66], chords: [[3, 5, 7, 9], [4, 6, 8, 10], [5, 7, 9, 11], [4, 6, 8], [7, 9, 11, 13]],
    drums: {
      kick: four('x.......x.......', 'x...............'), bois: pair('...x..x....x..x.', '...x..x...x.x...', 'x.....o.....x.x.'), aiguille: four('xoxoxoxoxoxoxoxo', '........o.o.oooo'), hat: four('....x.......x...'),
    },
    tunes: { log: ['3..3..7...3..5..', '4..4..8...4..a..', '5..5..7...5..9..', '4..4..8...b.a.8.', '7...............'], nappe: four('x...............', 'x...............'), pluck: ['....b..c..b.9...', '......a.b..d....', '....9..b..c.b...', '..a.b...d.......', 'e.......b.c.e...'] },
  },
};

const degree = (mark) => parseInt(mark, 36), midi = (scale, k) => scale[k % scale.length] + OCTAVE * Math.floor(k / scale.length) - OCTAVE, hertz = (note) => 440 * 2 ** ((note - 69) / 12);

/**
 * Ce qui sonne pendant un temps.
 * @param {string} id rythme @param {number} beat temps joué depuis le début ; il reprend au premier après le vingtième
 * @returns {{ voice: string, at: number, force: number, notes: number[] }[]} `at` : moment dans le temps, de 0 à 1 ; `notes` : fréquences, vide pour une percussion
 */
export function notesOf(id, beat) {
  const { drums, tunes, scale, chords, swing } = RYTHMES[id], now = beat % (BARS * BEATS), bar = Math.floor(now / BEATS), chord = chords[bar].map((k) => hertz(midi(scale, k)));
  const slots = Array.from({ length: SLOTS }, (_, i) => ({ i: (now % BEATS) * SLOTS + i, at: i / SLOTS + (i % 2 ? swing : 0) }));
  const line = (voice, bars, tune) => slots.flatMap(({ i, at }) => {
    const mark = bars[bar][i];
    if (mark === REST) return [];
    const chordal = mark === 'x' || mark === 'o';
    return [{ voice, at, force: mark === 'o' ? SOFT : 1, notes: !tune ? [] : chordal ? chord : [hertz(midi(scale, degree(mark)))] }];
  });
  return [...Object.entries(drums).flatMap(([voice, bars]) => line(voice, bars, false)), ...Object.entries(tunes).flatMap(([voice, bars]) => line(voice, bars, true))];
}
