// Le grand défilé : prête la scène aux six tenues de la collection, puis rend la création du visiteur telle qu'elle était.
import { TENDANCES } from '../body/tendances.js';
import { PASSAGES } from '../collection.js';
import { begin, jump, next, RISE } from './deroule.js';

const LAST = PASSAGES.length - 1;
// Chaque tenue entre sous un autre angle, montre sa griffe de près, et la dernière salue au bout de la piste.
const ENTRANCES = ['passage-large', 'passage-profil', 'passage-bas'], CLOSE = 'passage-griffe', FACE = 'defile-face', STEPS = ['aller', 'pose', 'demi-tour', 'retour'];
// Pour qui préfère moins de mouvement : une seule caméra, posée devant la piste.
const STILL = Object.fromEntries(STEPS.map((step) => [step, 'passage-fixe']));
// Un tour sur soi se filme en pied, pour garder la jupe dans le cadre.
const turns = (allure) => Boolean(TENDANCES[allure]?.nonstop || TENDANCES[allure]?.beats.some((b) => b.spin));
const shotsOf = ({ design, allure }, i) => {
  const behind = design.zones.includes('dos');
  return { aller: ENTRANCES[i % ENTRANCES.length], pose: i === LAST ? 'passage-salut' : behind || turns(allure) ? FACE : CLOSE, 'demi-tour': FACE, retour: behind ? CLOSE : FACE };
};

/**
 * @param {object} parts
 * @param {() => object} parts.base état du visiteur : lu, jamais modifié
 * @param {(passage: object) => Promise<void>} parts.prepare va chercher les pièces du passage et brode les griffes d'avance, pendant le noir
 * @param {boolean} [parts.calm] le visiteur préfère moins de mouvement : chaque tenue garde la marche de la maison
 * @param {() => void} parts.refit remet le tissu, la lumière et la caméra sur le mannequin, d'un coup
 */
export function createParade({ show, wardrobe, stage, mannequin, dark, petals, emit, base, prepare, refit, calm = false }) {
  // `ticket` : seule la dernière demande va au bout. `bare` : rien n'était encore cousu avant le défilé.
  let run = null, look = null, ready = false, ticket = 0, bare = false, home = true, level = 0;
  const tell = () => emit('passage', { index: run.index, phase: run.phase });
  const dim = (value) => { if (value !== level) { level = value; dark.set(level); } };
  // Une griffe qui ne se charge pas ne doit laisser personne dans le noir.
  const wear = () => wardrobe.wear().catch((e) => emit('error', e));

  async function dress(index) {
    const mine = ++ticket, passage = PASSAGES[index], { design, logo, decor } = passage, own = base();
    ready = false;
    look = { ...own, design, logo, placements: {}, set: decor, mannequin: passage.mannequin ?? own.mannequin };
    petals.stop(); stage.setMood(decor); mannequin.setFinish(look.mannequin);
    await prepare(passage); if (mine !== ticket) return;
    await wear(); if (mine !== ticket) return;
    if (calm) show.enter(STILL); else show.enter(shotsOf(passage, index), passage.allure);
    refit();
    ready = true;
  }
  const entered = {
    noir: () => { dress(run.index); },
    salut: () => { show.salute(); petals.start(show.state.z); emit('sound', 'fin'); },
  };

  return {
    /** Tenue prêtée par la collection, ou `null` hors du défilé. */
    get look() { return look; },
    /** Vrai tant que la salle ne s'est pas encore éteinte sur la première tenue. */
    get opening() { return run?.index === -1; },
    /** @param {boolean} [black] la salle est déjà noire : on vient de la visite */
    start(black = false) {
      if (home) bare = !wardrobe.dressed;
      home = false; ticket += 1;
      if (black) dim(1);
      run = jump({ ...begin(), dark: level }, 0); tell();
    },
    goTo(index) { if (!run || !PASSAGES[index]) return; ticket += 1; run = jump(run, index); tell(); },
    update(dt) {
      if (!run) { if (home && level > 0) dim(Math.max(0, level - dt / RISE)); return; }
      const before = run;
      run = next(run, { dt, last: LAST, ready, ...show.state });
      dim(run.dark);
      if (run.phase !== before.phase) { entered[run.phase]?.(); tell(); }
      petals.update(dt);
    },
    /** Rend la scène dans le noir ; la lumière revient ensuite d'elle-même. */
    async leave() {
      const mine = ++ticket;
      run = null; look = null; petals.stop(); dim(1);
      await wear();
      if (mine !== ticket) return;
      stage.setMood(base().set); mannequin.setFinish(base().mannequin); show.direct('poser'); refit();
      if (bare) wardrobe.hide();
      home = true;
    },
  };
}
