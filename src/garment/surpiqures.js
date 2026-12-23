// Surpiqûres visibles : deux aiguilles le long des ourlets, une de chaque côté des coutures, peintes sur la feuille à la taille d'un vrai point.
import { ownTrims } from './models.js';

const THREAD = { ecru: '#efe5cf', or: '#c8903a' };
const STITCH = { long: 0.0036, gap: 0.0015, wide: 0.0011 }, HEMS = [0.0034, 0.0092], SEAMS = [0.0026]; // point, jour et fil, puis distance de chaque rang au bord, en mètres

/** Fil de surpiqûre d'une pièce, `null` si ses coutures sont ton sur ton. @param {object} design couleurs résolues @returns {string|null} */
export const threadOf = (design) => { const { piqures } = ownTrims(design); return piqures ? THREAD[piqures] ?? design.second : null; };

/**
 * @param {CanvasRenderingContext2D} ctx feuille déjà peinte @param {{ seams: Path2D, hems: Path2D }} edges arêtes du patron, en pixels de la feuille
 * @param {string} color @param {number} px pixels par mètre
 */
export function paintStitches(ctx, { seams, hems }, color, px) {
  const { width, height } = ctx.canvas, sheet = Object.assign(document.createElement('canvas'), { width, height }), pen = sheet.getContext('2d');
  // Un rang : un trait large, coupé en points, dont on retire le milieu. Il reste un rang de chaque côté de l'arête ; celui du dehors tombe entre les pièces.
  const row = (path, away) => {
    const line = Object.assign(document.createElement('canvas'), { width, height }), own = line.getContext('2d');
    own.strokeStyle = color; own.lineJoin = 'round'; own.setLineDash([STITCH.long * px, STITCH.gap * px]); own.lineWidth = (2 * away + STITCH.wide) * px; own.stroke(path);
    own.globalCompositeOperation = 'destination-out'; own.setLineDash([]); own.lineWidth = (2 * away - STITCH.wide) * px; own.stroke(path);
    pen.drawImage(line, 0, 0); Object.assign(line, { width: 0, height: 0 });
  };
  SEAMS.forEach((away) => row(seams, away)); HEMS.forEach((away) => row(hems, away));
  // Le fil s'enfonce un peu dans le tissu : une ombre le souligne.
  ctx.save(); ctx.shadowColor = 'rgb(0 0 0 / 0.45)'; ctx.shadowBlur = 1.2; ctx.shadowOffsetY = 0.8; ctx.drawImage(sheet, 0, 0); ctx.restore();
  Object.assign(sheet, { width: 0, height: 0 });
}
