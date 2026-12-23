import { humanize } from './proportions.js';

// Squelette partagé entre la génération des maillages (Node) et l'application.
// Repère : Y vers le haut, le mannequin regarde +Z, sa gauche est en +X. Unité : mètre.
const ARM_ANGLE = (40 * Math.PI) / 180;
export const ARM_DIR = [Math.sin(ARM_ANGLE), -Math.cos(ARM_ANGLE), 0];
export const UPPER_ARM = 0.285;
export const FOREARM = 0.255;

const along = (o, d, t) => [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
const SHOULDER = [0.178, 1.412, -0.012];
const ELBOW = along(SHOULDER, ARM_DIR, UPPER_ARM);
const WRIST = along(ELBOW, ARM_DIR, FOREARM);

const CENTER = [
  { name: 'hips', parent: null, pos: [0, 0.965, 0] },
  { name: 'spine', parent: 'hips', pos: [0, 1.07, 0] },
  { name: 'chest', parent: 'spine', pos: [0, 1.22, -0.005] },
  { name: 'neck', parent: 'chest', pos: [0, 1.475, -0.018] },
  { name: 'head', parent: 'neck', pos: [0, 1.565, -0.002] },
];

const LEFT = [
  { name: 'clav', parent: 'chest', pos: [0.035, 1.42, -0.01] },
  { name: 'arm', parent: 'clav', pos: SHOULDER },
  { name: 'fore', parent: 'arm', pos: ELBOW },
  { name: 'hand', parent: 'fore', pos: WRIST },
  { name: 'thigh', parent: 'hips', pos: [0.09, 0.93, 0] },
  { name: 'shin', parent: 'thigh', pos: [0.094, 0.505, 0.008] },
  { name: 'foot', parent: 'shin', pos: [0.096, 0.09, -0.018] },
  { name: 'toe', parent: 'foot', pos: [0.1, 0.03, 0.105] },
];

const sided = (bone, side) => ({
  name: bone.name + side,
  parent: LEFT.some((b) => b.name === bone.parent) ? bone.parent + side : bone.parent,
  pos: side === 'L' ? bone.pos : [-bone.pos[0], bone.pos[1], bone.pos[2]],
});

export const BONES = [
  ...CENTER,
  ...LEFT.map((b) => sided(b, 'L')),
  ...LEFT.map((b) => sided(b, 'R')),
];
export const BONE_INDEX = Object.fromEntries(BONES.map((b, i) => [b.name, i]));
// `bonePos` : position sur le patron (dessin des formes). `restPos` : position sur le corps réel (animation).
export const bonePos = (name) => BONES[BONE_INDEX[name]].pos;
const REST = BONES.map((b) => humanize(b.pos));
export const restPos = (name) => REST[BONE_INDEX[name]];

/** Zones du corps, un bit chacune : une pièce de tissu peut en heurter plusieurs. */
export const HITS = { buste: 1, brasG: 2, brasD: 4, cuisses: 8, mollets: 16, pieds: 32 };
