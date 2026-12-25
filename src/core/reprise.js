// Un réseau faible coupe souvent en plein fichier. On attend un peu, puis on reprend : le visiteur n'a rien à faire.
import { joined } from './plis.js';
import { createRanks } from './priorite.js';

const PAUSES = [400, 1000, 2000, 4000, 8000, 15000]; // attente avant chaque nouvel essai, en ms, tant que rien de neuf n'arrive ; après la dernière, on renonce
const AWAY = 120000; // hors ligne, on attend le retour du réseau plutôt que d'user les essais, en ms
const SILENCE = 20000, LOOK = 1000, ASLEEP = 5000; // plus un octet, d'aucun fichier, pendant ce temps : la connexion est morte sans le dire ; on regarde à ce rythme, et un regard bien plus tardif veut dire que l'appareil dormait, en ms
// La suite d'un fichier voyage sans compression. Un fichier entier, compressé, pèse à peu près cette part de son vrai poids (mesuré sur Vercel).
const PACKED = 0.35;
const BUSY = new Set([408, 425, 429]); // refus passagers

const again = (message) => Object.assign(new Error(message), { again: true });
const refusal = (status) => Object.assign(new Error(`Un fichier de l’atelier est introuvable (${status}).`), { again: status >= 500 || BUSY.has(status) });
const passing = (e) => e instanceof TypeError || Boolean(e.again); // un `fetch` ou un `import()` coupé lève une TypeError

/** La suite demandée, et elle seule : octets non compressés, à partir du bon endroit. */
const follows = ({ status, headers }, from) => status === 206 && Boolean(headers.get('content-range')?.startsWith(`bytes ${from}-`)) && !headers.get('content-encoding');

/**
 * La ligne avec le serveur : tout ce qui y passe survit aux coupures.
 * @param {{ get?: typeof fetch, away?: () => boolean, events?: EventTarget }} [options] `away` : l'appareil est-il hors ligne ; `events` : qui annonce son retour
 */
export function createLine({ get = (url, options) => fetch(url, options), away = () => globalThis.navigator?.onLine === false, events = globalThis } = {}) {
  const torn = new Set(), ranks = createRanks();
  let heard = 0, onCut = () => {};
  const tear = (id) => { const whole = !torn.size; torn.add(id); if (whole) onCut(true); };
  const mend = (id) => { if (torn.delete(id) && !torn.size) onCut(false); };
  const listening = () => { heard = performance.now(); };
  const rest = (ms) => new Promise((resolve) => {
    const end = () => { clearTimeout(timer); events.removeEventListener?.('online', end); resolve(); }, timer = setTimeout(end, ms);
    events.addEventListener?.('online', end);
  });

  /**
   * Recommence tant que l'échec vient du réseau.
   * @template T @param {(pulse: (more: boolean) => void) => Promise<T>} attempt appelle `pulse` quand il reçoit quelque chose ; `more` : plus qu'à tous les essais d'avant
   * @param {number} [tries] nouveaux essais sans rien de neuf avant de renoncer @returns {Promise<T>}
   */
  async function insist(attempt, tries = PAUSES.length) {
    const id = Symbol('fichier');
    let misses = 0;
    const pulse = (more) => { mend(id); if (more) misses = 0; };
    try {
      for (;;) {
        try { return await attempt(pulse); } catch (e) {
          if (!passing(e) || misses >= tries) throw e;
          const gone = away();
          if (gone || misses) tear(id); // une coupure rattrapée du premier coup ne se dit pas
          await rest(gone ? AWAY : PAUSES[misses]); misses += 1;
        }
      }
    } finally { mend(id); }
  }

  /** Coupe la demande si plus rien n'arrive sur la ligne. Un fichier qui attend son tour derrière un autre n'est pas en cause. */
  function watch() {
    const stop = new AbortController();
    let looked = performance.now();
    const clock = setInterval(() => {
      const now = performance.now();
      if (now - looked > ASLEEP) listening(); // l'appareil dormait : ce qui est arrivé entre-temps va être lu
      looked = now;
      if (now - heard > SILENCE) stop.abort(again('La connexion ne répond plus.'));
    }, LOOK);
    listening();
    return { signal: stop.signal, end() { clearInterval(clock); stop.abort(); } }; // une réponse écartée ne doit pas continuer d'arriver
  }

  /**
   * Un fichier entier.
   * @param {{ url: string, size?: number, fresh?: boolean, calm?: boolean }} file `size` : poids une fois décompressé, s'il est connu ; `fresh` : sans passer par la mémoire du navigateur ; `calm` : personne ne l'attend @param {(got: number) => void} [onBytes] octets reçus jusqu'ici @returns {Promise<ArrayBuffer>}
   */
  async function fetchWhole({ url, size = 0, fresh = false, calm = false }, onBytes = () => {}) {
    let chunks = [], got = 0, best = 0, cuts = 0, seams = true, doubt = fresh; // seams : ce serveur sait reprendre ; doubt : le navigateur garde peut-être un morceau en le croyant entier
    const whole = () => size > 0 && got >= size;
    // Reprendre coûte moins cher près de la fin. Dès la deuxième coupure on reprend toujours : c'est ce qui assure d'arriver au bout.
    const start = () => (seams && !doubt && got > 0 && (cuts > 1 || (size > 0 && size - got < size * PACKED)) ? got : 0);
    async function read(response, pulse) {
      const reader = response.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value); got += value.length; listening();
        pulse(got > best); best = Math.max(best, got); onBytes(got);
      }
      if (size > 0 && got < size) { doubt = true; throw again('Un fichier de l’atelier est arrivé incomplet.'); }
    }
    await insist(async (pulse) => {
      const from = start(), { signal, end } = watch();
      let fed = false; // cette demande-ci a-t-elle donné quelque chose ?
      try {
        const response = await get(url, { signal, ...(calm && { priority: 'low' }), ...(doubt && { cache: 'reload' }), ...(from > 0 && { headers: { Range: `bytes=${from}-` } }) });
        if (from > 0 && (response.status === 416 || (response.status === 206 && !follows(response, from)))) { seams = false; throw again('Ce serveur ne sait pas reprendre un fichier.'); }
        if (!response.ok) throw refusal(response.status);
        if (from === 0 || response.status !== 206) { chunks = []; got = 0; doubt = false; }
        if (response.body) await read(response, (more) => { fed = true; pulse(more); });
        else { const buffer = await response.arrayBuffer(); chunks = [new Uint8Array(buffer)]; got = buffer.byteLength; onBytes(got); }
      } catch (e) { if (fed) cuts += 1; if (!whole()) throw signal.aborted ? signal.reason : e; } finally { end(); } // tous les navigateurs ne rendent pas la raison de l'arrêt
    });
    return joined(chunks);
  }

  /**
   * Un fichier que personne n'attend encore : ses morceaux laissent passer tout ce que demande `bring`.
   * @param {{ url: string, size?: number, parts?: { url: string, size: number }[] }} file @param {(got: number) => void} [onBytes] @returns {Promise<ArrayBuffer>}
   */
  async function spare({ parts, ...file }, onBytes = () => {}) {
    const pieces = parts ?? [file], got = pieces.map(() => 0);
    let lost = null; // un morceau manque : les suivants ne serviraient à rien
    const buffers = await Promise.all(pieces.map((piece, i) => ranks.spare(async (awaited) => {
      if (lost) throw lost;
      try { return await fetchWhole({ ...piece, calm: !awaited }, (n) => { if (lost) return; got[i] = n; onBytes(got.reduce((sum, v) => sum + v, 0)); }); } catch (e) { lost ??= e; throw e; }
    }, file.url)));
    return joined(buffers.map((buffer) => new Uint8Array(buffer)));
  }

  return {
    insist, spare,
    /** Un fichier que le visiteur attend. @type {typeof fetchWhole} */
    bring: (file, onBytes) => ranks.first(() => fetchWhole(file, onBytes)),
    /** Combien de morceaux demandés par `spare` voyagent de front ; sans nombre, comme au départ. @type {(count?: number) => void} */
    widen: ranks.widen,
    /** Le visiteur attend maintenant un fichier demandé par `spare` : il ne cède plus la place. @param {{ url: string }} file */
    hurry({ url }) { ranks.hurry(url); },
    /** Appelle `told` quand une coupure dure, puis quand tout est revenu. @param {(cut: boolean) => void} told */
    listen(told) { onCut = told; },
  };
}

/** La ligne de l'atelier, la même pour tous ses fichiers. */
export const line = createLine();
