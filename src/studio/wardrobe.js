import { bottomsOf } from '../garment/models.js';
// Garde-robe : tenue portée, logo brodé ou imprimé, emplacements et transitions de fil.
import { Vector3 } from 'three';
import { hexOf } from '../config.js';
import { easing } from '../core/tween.js';
import { resolveDesign, resolvePlacements } from '../garment/design.js';
import { prepareLogo } from '../logo/pipeline.js';

export const ROUGH = { broderie: 0.42, impression: 0.5 };

export function createWardrobe({ garments, mannequin, hoop, stage, runway, weaver, baker, timeline, emit, calm, look }) {
  let garment = garments[look().design.type], dressed = false, flying = null, job = 0, ready = Promise.resolve();
  const origin = new Vector3();
  // Le tissage découvre la tenue et couvre le corps en même temps.
  const cover = { setReveal(y) { garment.setReveal(y); mannequin.setReveal(y); } };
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
  const refreshDesign = () => {
    const { design } = look(), real = resolveDesign(design);
    garment.setDesign(real);
    mannequin.materials.cloth.color.set(real.bas); mannequin.socks.color.value.set(real.second);
    mannequin.setBottoms(bottomsOf(real), real);
    hoop.setFabric(real.corps); stage.setColors(design);
    runway.crowd.setColors([real.corps, real.second, real.bas, '#f6f3ec', '#f7bd16']);
  };
  const swap = () => {
    const next = garments[look().design.type];
    if (next === garment && garment.group.visible) return false;
    garment.setVisible(false); garment = next; garment.setVisible(true);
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
    picked, refreshPlacements, refreshDesign, swap, weave, wrap, showLogo, fly, settle,
    get flying() { return Boolean(flying); },
    get garment() { return garment; }, get dressed() { return dressed; },
    async dress() {
      dressed = true;
      swap(); refreshDesign(); refreshPlacements(); cover.setReveal(0);
      await ready;
      hoop.skip();
      await Promise.all([weave(2.5), fly()]);
    },
    // Habille d'un coup, sans transition (exports).
    async wear() { settle(); dressed = true; await showLogo(); swap(); refreshDesign(); refreshPlacements(); cover.setReveal(2); },
    hide() { dressed = false; garment.setVisible(false); mannequin.setReveal(0); },
    update() { flying?.update(); },
  };
}
