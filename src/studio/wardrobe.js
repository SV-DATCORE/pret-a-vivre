// Garde-robe : tenue portée et ses couches, logo brodé ou imprimé, emplacements et transitions de fil.
import { Vector3 } from 'three';
import { hexOf } from '../config.js';
import { easing } from '../core/tween.js';
import { SUBSTEPS } from '../garment/cloth.js';
import { resolveDesign, resolvePlacements } from '../garment/design.js';
import { isDraped } from '../garment/souples.js';
import { bottomsOf, drapedDesign, retouchable, vesteDesign, vesteOf } from '../garment/models.js';
import { prepareLogo } from '../logo/pipeline.js';
import { shownVeste } from './rayons.js';

export const ROUGH = { broderie: 0.42, impression: 0.5 };
const BUDGET = 14, COARSEST = 2; // temps accordé aux tissus par image, en millisecondes, et finesse la plus basse sur un appareil lent ; chaque pièce a aussi la sienne (`coarsest`, garment.js)
const SETTLE = 14; // images jouées d'avance quand deux tissus viennent d'être posés l'un sur l'autre

/**
 * @param {{ drapes: object, vestes: object, onMissing: (e: Error, part: 'bottom'|'veste', kind: string) => void }} options
 *   `drapes`, `vestes` : rayons de rayons.js, chargés à la demande ; `onMissing` : appelé quand une pièce ne se charge pas
 */
export function createWardrobe({ garments, drapes, vestes, onMissing, mannequin, hoop, stage, runway, weaver, baker, timeline, emit, calm, look }) {
  let port = look().design.port; // le porté de la dernière tenue au complet
  let garment = garments[look().design.type], dressed = false, flying = null, job = 0, ready = Promise.resolve();
  const origin = new Vector3();
  // Le tissage découvre la tenue et couvre le corps en même temps.
  const cover = { setReveal(y) { garment.setReveal(y); jacket?.setReveal(y); mannequin.setReveal(y); } };
  const spoolTop = (part) => { const s = stage.spools.find((x) => x.part === part) ?? stage.spools[0]; return s.g.localToWorld(origin.set(-.1, 1.02, .3)); };

  // Logo à encadrer : seulement pendant le placement, une fois la tenue finie.
  const picked = () => {
    const { design, placements, step, tab, logoId } = look();
    return dressed && !flying && !timeline.busy && step === 'tenue' && tab === 'logo' ? resolvePlacements(design, placements).find((p) => p.id === logoId) ?? null : null;
  };
  const refreshPlacements = () => {
    const { design, placements } = look(), spots = resolvePlacements(design, placements), chosen = picked();
    garment.setPlacements(spots.map((p, i) => ({ ...p, on: flying && i === 0 ? 0 : p.on })), chosen ? spots.findIndex((p) => p.id === chosen.id) : -1);
  };
  // Le bas porté : celui qu'on a choisi s'il est chargé. En attendant, celui d'avant reste en place.
  let lower = null, bottom = 'trousers', layers = '';
  let jacket = null, over = null, tucked = false; // `over` : son nom ; `tucked` : le haut est pris sous la veste, il n'a plus à bouger seul
  const chooseBottom = (real) => {
    const kind = bottomsOf(real);
    if (isDraped(kind) && !drapes.get(kind)) {
      drapes.open(kind).then(() => { if (bottomsOf(resolveDesign(look().design)) === kind) refreshDesign(); }).catch((e) => { const { design } = look(); if (bottomsOf(design) === kind) onMissing(e, 'bottom', design.bottom); });
      return bottom === null ? 'trousers' : bottom;
    }
    return kind;
  };
  const wearLower = (real) => {
    const next = isDraped(bottom) ? drapes.get(bottom) : null;
    if (next !== lower) { lower?.setVisible(false); lower = next; lower?.setVisible(true); }
    lower?.setDesign(drapedDesign(real));
  };
  const wearJacket = (real) => {
    const kind = vesteOf(real);
    if (kind && !vestes.get(kind)) vestes.open(kind).then(() => { if (vesteOf(look().design) === kind) refreshDesign(); }).catch((e) => { if (look().design.veste === kind) onMissing(e, 'veste', kind); });
    over = shownVeste(real, over, (name) => Boolean(vestes.get(name)));
    const next = vestes.get(over);
    // Retirée en plein tissage, elle doit revenir entière.
    if (next !== jacket) { jacket?.setReveal(2); jacket?.setVisible(false); jacket = next; }
    jacket?.setVisible(dressed);
    jacket?.setDesign(vesteDesign({ ...real, veste: over }));
  };
  /** Pièces portées qu'on peut retoucher, avec leur tissu. Ce que la veste cache se règle au panneau. */
  const pieces = () => {
    const { design } = look(), worn = [{ piece: 'haut', garment, design }, ...(lower ? [{ piece: 'bas', garment: lower, design: drapedDesign(design) }] : []), ...(jacket ? [{ piece: 'veste', garment: jacket, design: vesteDesign({ ...design, veste: over }) }] : [])];
    return worn.filter(({ piece }) => !(jacket && piece === 'haut') && Object.keys(retouchable(design, piece)).length).map((p) => ({ ...p, look: design }));
  };
  const deepest = (a, b) => (a && b ? a.map((v, i) => Math.max(v, b[i])) : a ?? b);
  /** Pose les pièces l'une sur l'autre, une fois pour chaque façon de les porter. Rentré, le haut passe dans le bas : la ceinture les tient. */
  const layer = () => {
    // Sous les épingles, les pièces glissent l'une sur l'autre sans se reposer : on s'en occupe quand l'épingle est repiquée.
    if ([lower, garment, jacket].some((piece) => piece?.drafting)) { layers = ''; [garment, jacket].forEach((piece) => piece?.relay()); return; }
    const loose = Boolean(lower) && dressed && look().design.port !== 'rentre', worn = dressed ? jacket : null;
    const key = [lower, (loose || worn) && garment, worn].map((piece) => (piece ? `${piece.type} ${piece.fit}` : '')).join('|') + loose + (worn && !lower ? mannequin.legwear?.name : '');
    if (key === layers) return;
    layers = key;
    const [onLower] = garment.layOver(...(loose ? [lower] : [])), [shirt, skirt] = worn?.layOver(garment, ...(lower ? [lower] : [])) ?? [];
    worn?.wrapOver(lower ? null : mannequin.legwear);
    garment.sinkUnder(shirt?.hidden ?? null, shirt?.press); lower?.sinkUnder(deepest(onLower?.hidden ?? null, skirt?.hidden ?? null));
    tucked = Boolean(worn) && !loose;
    if (!lower && !worn) return;
    [lower, garment, worn].forEach((piece) => piece?.reset());
    for (let i = 0; i < SETTLE; i++) step(1 / 60);
  };
  // Deux tissus coûtent plus cher qu'un : on calcule la jupe moins finement dès que l'image risque de ralentir. Le haut, près du corps, garde sa finesse.
  let passes = SUBSTEPS, cost = 0;
  const passesOf = (piece) => Math.max(piece.coarsest, passes);
  const pace = (spent) => {
    cost += (spent - cost) * 0.08;
    const next = cost > BUDGET ? Math.max(COARSEST, passes - 1) : (cost * (passes + 1)) / passes < BUDGET * 0.8 ? Math.min(SUBSTEPS, passes + 1) : passes;
    cost *= next / passes; passes = next;
  };
  function step(dt, ground) {
    const start = performance.now();
    lower?.step(dt, ground, passesOf(lower));
    if (dressed) { if (tucked) garment.reset(); else garment.step(dt); jacket?.step(dt, ground, passesOf(jacket)); }
    pace(performance.now() - start);
  }
  const refreshDesign = () => {
    const { design } = look(), real = resolveDesign(design);
    garment.setDesign(real);
    bottom = chooseBottom(real);
    if (bottom === bottomsOf(real)) port = real.port;
    const worn = { ...real, bottom: bottom ?? real.bottom };
    wearLower(worn);
    mannequin.materials.cloth.color.set(real.bas); mannequin.setSocks(real.second);
    wearJacket(worn);
    // Le bras ne se cache que sous une veste déjà là.
    mannequin.setBottoms(bottom, { ...worn, veste: over ?? undefined });
    layer();
    hoop.setFabric(real.corps); stage.setColors(design);
    runway.crowd.setColors([real.corps, real.second, real.bas, '#f6f3ec', '#f7bd16']);
  };
  const swap = () => {
    const next = garments[look().design.type];
    if (next === garment && garment.group.visible) return false;
    garment.setVisible(false); garment.layOver(); garment.sinkUnder(null); garment = next; garment.setVisible(true);
    garment.setLogo({ color: baker.color, normal: baker.normal, rough: ROUGH[look().design.finition] });
    garment.reset();
    return true;
  };
  const weave = (duration) => {
    if (calm) { weaver.stop(cover); return Promise.resolve(true); }
    emit('sound', 'tissage');
    return weaver.weave({ garment: cover, origin: spoolTop('corps'), color: hexOf(look().design.corps), base: stage.top, duration });
  };
  const wrap = (part) => { if (!calm && !timeline.busy) { emit('sound', 'tissage'); weaver.wrap({ origin: spoolTop(part), color: hexOf(look().design[part]), base: stage.top }); } };

  // Prépare le logo, le fabrique sur le tambour, puis l'applique à toutes les tenues.
  async function showLogo({ play = false } = {}) {
    const mine = ++job, { logo, design } = look();
    const loading = prepareLogo(logo);
    ready = loading.catch(() => null);
    const art = await loading;
    if (mine !== job) return false;
    hoop.setLogo(art, design.finition);
    if (hoop.threads) baker.embroidery(hoop.threads, art.texture); else baker.print(art.texture);
    Object.values(garments).forEach((g) => g.setLogo({ color: baker.color, normal: baker.normal, rough: ROUGH[design.finition] }));
    emit('logo', { art, finish: design.finition });
    if (!play || calm) return true;
    const done = await hoop.play(design.finition);
    if (done) emit('sound', 'fin');
    return done;
  }

  // Les fils quittent le tambour et viennent se poser sur la tenue.
  function fly() {
    const { design, placements } = look(), first = resolvePlacements(design, placements)[0], { threads } = hoop;
    if (!threads || !first || calm) { refreshPlacements(); return Promise.resolve(); }
    const { uFly, uFlyTo } = threads.userData.flight;
    flying = { update: () => { const m = garment.locate(first.at, first.width, first.angle); if (m) uFlyTo.value.copy(m); } };
    refreshPlacements(); emit('sound', 'envol');
    return timeline.run(2.5, (t) => { uFly.value = t; }, { ease: easing.linear, key: 'envol' }).then((done) => {
      uFly.value = 0; flying = null; refreshPlacements();
      if (done) emit('sound', 'pose');
    });
  }
  const settle = () => { timeline.cancel('envol'); weaver.stop(cover); };

  return {
    picked, pieces, refreshPlacements, refreshDesign, swap, weave, wrap, showLogo, fly, settle,
    get flying() { return Boolean(flying); },
    step,
    /** Replace d'un coup tous les tissus sur le corps. */
    reset() { lower?.reset(); garment.reset(); jacket?.reset(); },
    get garment() { return garment; }, get lower() { return lower; }, get jacket() { return jacket; }, get over() { return over; }, get bottom() { return bottom; }, get port() { return port; }, get dressed() { return dressed; },
    async dress() {
      dressed = true;
      swap(); refreshDesign(); refreshPlacements(); cover.setReveal(0);
      await ready;
      hoop.skip();
      await Promise.all([weave(2.5), fly()]);
    },
    // Habille d'un coup, sans transition (exports). Une pièce qui ne se charge pas : la tenue se remet quand même en place, puis l'échec est dit.
    async wear() {
      settle(); dressed = true;
      const { design } = look(), failed = await Promise.all([drapes.open(bottomsOf(design)), vestes.open(vesteOf(design))]).then(() => null, (e) => e);
      await showLogo(); swap(); refreshDesign(); refreshPlacements(); cover.setReveal(2);
      if (failed) throw failed;
    },
    hide() { dressed = false; garment.setVisible(false); jacket?.setVisible(false); mannequin.setReveal(0); layer(); },
    update() { flying?.update(); },
  };
}
