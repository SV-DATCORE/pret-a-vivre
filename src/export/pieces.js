// Pièces du mannequin habillé, dans la pose de repos : ce que la tenue cache est retiré. Sert au fichier 3D et à la tenue figée.
import { Color, DoubleSide, MeshStandardMaterial } from 'three';
import { toGeometry } from '../body/mannequin.js';
import { smoothstep } from '../core/sdf.js';
import { BELT, beltPart } from '../body/belt.js';
import { pairOf, SHOES, shoesOf } from '../body/souliers.js';
import { finishOf, SOCK_TOP } from '../body/surface.js';
import { bareUnder, beltHidden, coverOf } from '../garment/cover.js';
import { retouchOf } from '../garment/models.js';
import { isDraped, SOUPLES } from '../garment/souples.js';
import { keepTriangles } from './surface.js';

export const SHOE_PARTS = { upper: 'Chaussures', trim: 'Garnitures', sole: 'Semelles' };
const UNDER_HEM = 0.05; // un peu de jambe reste sous l'ourlet d'une jupe
const SLIM = { from: -0.005, to: 0.03, by: 0.014 }; // la jambe s'amincit sous l'ourlet : entre deux images du mouvement, un genou affleurerait
function slimmed(figure, hem) {
  const normal = toGeometry(figure).attributes.normal.array;
  return { ...figure, position: figure.position.map((v, k, P) => { const y = P[k - (k % 3) + 1]; return y > hem + 2 * UNDER_HEM ? v : v - normal[k] * SLIM.by * smoothstep(hem + SLIM.from, hem + SLIM.to, y); }) };
}
export const plain = (name, color, roughness, extra = {}) => Object.assign(new MeshStandardMaterial({ color: new Color(color), roughness, metalness: 0, ...extra }), { name });

// Le corps caché sous les manches et sous l'ourlet est retiré : rien ne peut percer le tissu dans un autre logiciel.
export function tuckIn(part, design) {
  const { hem: [base, curve], crop } = coverOf(design), normal = toGeometry(part).attributes.normal.array, P = part.position;
  const over = (i) => (crop ? -1 : 0) + P[3 * i + 1] - base - curve * Math.min(1, P[3 * i] ** 2 * 25);
  const position = P.map((v, k) => { const t = Math.min(1, Math.max(0, (over(Math.floor(k / 3)) + 0.004) / 0.038)); return v - normal[k] * t * t * (3 - 2 * t) * 0.034; });
  return keepTriangles({ ...part, position, normal }, (tri) => tri.some((i) => over(i) < 0.055));
}

export const bodyTone = (id) => { const { hex, rough, metal = 0 } = finishOf(id); return plain('Mannequin', hex, rough, { metalness: metal }); };

/**
 * @param {object} geo contenu de geometrie.bin
 * @param {string|null} kind bas porté ; un bas souple est une pièce de tissu, ajoutée avec le haut (garment/portees.js)
 * @param {object} design tenue résolue
 * @param {import('three').Material} tone matière du mannequin
 * @param {(name: string, part: object, material: import('three').Material) => void} add reçoit chaque pièce
 * @param {{ stiff?: boolean }} [options] `stiff` : la jupe ne sera plus simulée, une jambe en marche la percerait : seul ce qui en sort est gardé
 */
export function dressBody(geo, kind, design, tone, add, { stiff = false } = {}) {
  const { body } = geo, draped = isDraped(kind), base = coverOf(design), hem = draped ? SOUPLES[kind].hem - (retouchOf(design, 'bas').long ?? 0) : kind ? Infinity : base.hem[0], cover = stiff ? { ...base, legs: Math.min(base.legs, hem + UNDER_HEM) } : base, P = body.figure.position, at = (i) => [P[3 * i], P[3 * i + 1], P[3 * i + 2]], bare = bareUnder(cover);
  const sock = (tri) => cover.socks && tri.every((i) => P[3 * i + 1] < SOCK_TOP);
  add('Mannequin', keepTriangles(stiff && hem < Infinity ? slimmed(body.figure, hem) : body.figure, (tri) => !sock(tri) && tri.some((i) => bare(at(i)))), tone); add('Mains', body.hands, tone);
  if (cover.socks) add('Chaussettes', keepTriangles(body.figure, sock), plain('Chaussettes', design.second, 0.95));
  const shoes = shoesOf(kind);
  for (const [part, name] of Object.entries(SHOE_PARTS)) add(name, pairOf(geo.shoes[shoes][part]), plain(name, SHOES[shoes][part].color, SHOES[shoes][part].roughness));
  if (geo.shoes[shoes].foot) add('Pieds', pairOf(geo.shoes[shoes].foot), tone);
  if (kind && !draped) add(kind === 'shorts' ? 'Short' : 'Pantalon', tuckIn(geo.bottoms[kind], design), plain('Bas', design.bas, kind === 'shorts' ? 0.84 : 0.87, { side: DoubleSide }));
  // La ceinture d'une combinaison est recouverte de son tissu.
  const cloth = kind === 'combinaison' ? design.corps : null;
  if (design.port === 'rentre') for (const [part, { label, color, roughness, metalness = 0 }] of Object.entries(BELT)) add(label, beltPart(geo.belt[part], beltHidden(design)), plain(label, part === 'passants' ? cloth ?? design.bas : (!metalness && cloth) || color, roughness, { metalness, side: DoubleSide }));
}
