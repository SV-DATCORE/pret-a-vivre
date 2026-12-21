import { smoothstep } from '../core/sdf.js';
import { MODELS, WAIST } from './models.js';

export const FITS = { droite: 'Droite', cintree: 'Cintrée', ample: 'Ample' };
export const TRIMS = { simple: 'Classique', filet: 'Passepoil', contraste: 'Contraste' };
export const WEAVES = {
  chemise: {
    uni: {
      label: 'Popeline', weave: 'popeline', rough: .78, sheen: .30, sheenRough: .56, sheenLift: .22,
      spec: .26, scale: 112, bump: .22, grain: .045, roughVar: .06, foldAmp: 1.05,
      cloth: { bend: .24, stretch: .97, squash: .68, damp: .978, gravity: .95, follow: .011 },
    },
    mat: {
      label: 'Lin', weave: 'lin', rough: .93, sheen: .18, sheenRough: .78, sheenLift: .14,
      spec: .16, scale: 52, bump: .42, grain: .095, roughVar: .10, foldAmp: 1.22,
      cloth: { bend: .30, stretch: .98, squash: .74, damp: .973, gravity: 1.08, follow: .010 },
    },
    brillant: {
      label: 'Satin', weave: 'satin', rough: .50, sheen: .92, sheenRough: .34, sheenLift: .34,
      spec: .44, scale: 145, bump: .11, grain: .035, roughVar: .08, foldAmp: .92,
      cloth: { bend: .07, stretch: .95, squash: .46, damp: .985, gravity: 1.02, follow: .008 },
    },
  },
  maillot: {
    uni: {
      label: 'Jersey', weave: 'jersey', rough: .85, sheen: .46, sheenRough: .68, sheenLift: .18,
      spec: .19, scale: 112, bump: .21, grain: .042, roughVar: .06, foldAmp: .92,
      cloth: { bend: .11, stretch: .89, squash: .50, damp: .980, gravity: 1.00, follow: .009 },
    },
    mat: {
      label: 'Piqué', weave: 'pique', rough: .89, sheen: .30, sheenRough: .68, sheenLift: .18,
      spec: .22, scale: 48, bump: .44, grain: .085, roughVar: .11, foldAmp: .98,
      cloth: { bend: .21, stretch: .93, squash: .64, damp: .977, gravity: 1.06, follow: .011 },
    },
    brillant: {
      label: 'Mesh', weave: 'mesh', rough: .62, sheen: .46, sheenRough: .52, sheenLift: .24,
      spec: .32, scale: 56, bump: .38, grain: .110, roughVar: .12, foldAmp: .85,
      cloth: { bend: .08, stretch: .91, squash: .48, damp: .984, gravity: .86, follow: .008 },
    },
  },
};
WEAVES.tee = WEAVES.maillot;
WEAVES.polo = { ...WEAVES.maillot, uni: WEAVES.maillot.mat, mat: WEAVES.maillot.uni };
WEAVES.tunique = {
  ...WEAVES.chemise,
  uni: {
    label: 'Sergé', weave: 'serge', rough: .76, sheen: .36, sheenRough: .54, sheenLift: .22,
    spec: .28, scale: 76, bump: .30, grain: .065, roughVar: .08, foldAmp: 1.08,
    cloth: { bend: .28, stretch: .97, squash: .72, damp: .975, gravity: 1.14, follow: .012 },
  },
};
export const weaveOf = ({ type, tissu }) => WEAVES[type][tissu] ?? WEAVES[type].uni;

// Recalculer la forme de repos avant la simulation. Les emmanchures, le col
// et les coordonnées du patron restent communs aux trois coupes.
export function cutPosition(position, coupe) {
  if (coupe !== 'ample' && coupe !== 'cintree') return position;
  const out = position.slice();
  for (let i = 0; i < position.length; i += 3) {
    const x = position[i], y = position[i + 1], z = position[i + 2];
    const torso = (1 - smoothstep(.21, .265, Math.abs(x))) * (1 - smoothstep(1.21, 1.39, y));
    const waist = Math.exp(-(((y - 1.112) / .142) ** 2));
    const ease = torso * (coupe === 'ample' ? .145 + .06 * waist : -.158 * waist);
    out[i] *= 1 + ease;
    out[i + 2] = z * (1 + .66 * ease);
  }
  return out;
}

// Centre et ouverture intérieure de la ceinture du pantalon au niveau du bord supérieur (y = 1,048 m).
const WAIST_ZC = -.008;
const superRadius = (x, dz, rx, rz) => Math.max(.001, (Math.abs(x / rx) ** 2.3 + Math.abs(dz / rz) ** 2.3) ** (1 / 2.3));

// Le pan rentre proprement dans l'ouverture du pantalon, sans marche autour de la ceinture.
// Au-dessus, le tissu forme un léger blousant qui retombe vers la taille avec des plis rayonnants,
// plus calmes sur la patte de boutonnage devant et plus souples sur les flancs et dans le dos.
export function fitPattern(source, design) {
  const cut = cutPosition(source.position, design.coupe);
  const count = cut.length / 3;
  const coupe = design.coupe ?? 'droite';
  if (design.port !== 'rentre') {
    const fold = new Float32Array(count);
    const hemGain = coupe === 'ample' ? 0.32 : coupe === 'cintree' ? 0.10 : 0.20;
    for (let i = 0; i < cut.length; i += 3) {
      const x = cut[i], y = cut[i + 1], z = cut[i + 2];
      if (y > 1.16 || Math.abs(source.position[i]) > .26) continue;
      const a = Math.atan2(x, z - WAIST_ZC);
      const env = smoothstep(1.16, .89, y) * (.45 + .55 * Math.pow(Math.abs(Math.sin(a * .5)), .75));
      const flute = .55 * Math.sin(6 * a + .35) + .45 * Math.sin(9 * a - .85 + 1.4 * y);
      fold[i / 3] = Math.min(.55, Math.max(0, -flute) * env * hemGain);
    }
    return { ...source, position: cut, fold };
  }
  const position = cut.slice(), slack = source.slack.slice(), fold = new Float32Array(count);
  const hasPlacket = Boolean(MODELS[design.type]?.buttons);
  const baseEase = coupe === 'ample' ? .0068 : coupe === 'cintree' ? .0018 : .0042;
  const pleatBase = coupe === 'ample' ? .0074 : coupe === 'cintree' ? .0030 : .0050;
  const droopMax = coupe === 'ample' ? .0024 : coupe === 'cintree' ? .0008 : .0015;
  const maxTuckSlack = coupe === 'ample' ? .026 : coupe === 'cintree' ? .014 : .020;

  for (let i = 0; i < position.length; i += 3) {
    let x = cut[i], y = cut[i + 1], z = cut[i + 2];
    const h = y - WAIST;
    if (h >= .34 || Math.abs(source.position[i]) > .26) continue;
    // Au-dessus de la zone de rentré (h >= 0.25), seule la transition douce de slack continue vers le buste.
    if (h >= .25) {
      const upperBlend = smoothstep(.18, .34, h);
      slack[i / 3] = Math.min(slack[i / 3], maxTuckSlack * (1 - upperBlend) + slack[i / 3] * upperBlend);
      continue;
    }
    let dz = z - WAIST_ZC;
    const a = Math.atan2(x, dz);
    // En coupe ample rentrée, on calme l'arrondi devant le ventre pour garder l'aisance sur les flancs et le dos.
    if (coupe === 'ample' && dz > 0) {
      const bellyTrim = 1 - .065 * Math.exp(-(((y - 1.11) / .135) ** 2)) * Math.max(0, Math.cos(a));
      dz *= bellyTrim;
    }
    // Ouverture intérieure du pantalon : 4-5 mm sous le bord extérieur du pantalon (0.174 / 0.109),
    // puis resserrée doucement sous la ceinture pour ne jamais traverser le bas.
    const aboveClip = smoothstep(-.006, .016, h);
    const rx0 = .161 + .0075 * aboveClip;
    const rz0 = .0975 + .0065 * aboveClip;
    const r = superRadius(x, dz, rx0, rz0);

    // Transition haute et fluide depuis le buste jusqu'à la ceinture : aucun bourrelet sec.
    const cinch = 1 - smoothstep(.015, .23, h);
    const aboveRim = smoothstep(.016, .044, h);
    const excess = Math.max(0, r - 1);

    // Calme sur la patte de boutonnage devant, plus généreux sur les flancs et aux reins.
    const frontCalm = hasPlacket ? .18 + .82 * smoothstep(.08, .40, Math.abs(a)) : .52 + .48 * smoothstep(.05, .36, Math.abs(a));
    const flank = .32 + .68 * Math.pow(Math.abs(Math.sin(a * .5)), .72);
    const lumbar = .20 * Math.exp(-(((Math.abs(a) - 2.65) / .58) ** 2));
    const zone = frontCalm * (flank + lumbar);

    // Plis verticaux rayonnants bien résolus par le maillage (5, 7 et 9 ondes),
    // qui s'évasent doucement en montant depuis la ceinture.
    const fan = a + .20 * Math.sin(a) * Math.min(1, Math.max(0, h) / .18);
    const wave = .50 * Math.sin(5 * fan + .34) + .33 * Math.sin(7 * fan - .82 + 1.6 * h) + .17 * Math.sin(9 * fan + 1.48 - 1.2 * h);
    const shaped = wave - .22 * (wave * wave - .35);

    const pleatEnv = aboveRim * Math.exp(-(((h - .086) / .084) ** 2));
    const blouseEnv = aboveRim * Math.exp(-(((h - .068) / .058) ** 2));

    // L'ampleur réelle du patron nourrit naturellement les plis et le léger blousant.
    const gather = 1 + Math.min(.65, excess * 1.9);
    const pleat = pleatBase * gather * zone * shaped * pleatEnv;
    const blouse = baseEase * (1 + Math.min(.45, excess * 1.2)) * zone * blouseEnv;

    // On resserre vers l'ouverture de ceinture sans jamais gonfler une coupe cintrée au-dessus.
    const targetR = r < 1 ? 1 + (r - 1) * (1 - cinch * .88) : 1 + (r - 1) * (1 - cinch);
    let scale = targetR / r + (pleat + blouse) / .168;
    // Juste à l'entrée du pantalon, aucun pli ne doit déborder hors de la ceinture.
    if (h < .028) {
      const cap = (1.01 / r) * (1 - smoothstep(.015, .028, h)) + scale * smoothstep(.015, .028, h);
      scale = Math.min(scale, cap);
    }

    position[i] = x * scale;
    position[i + 2] = WAIST_ZC + dz * scale;

    // Très légère retombée douce sur les crêtes, sans jamais tasser le maillage verticalement.
    if (h > .022) {
      const droop = droopMax * gather * zone * blouseEnv * (.55 + .45 * Math.max(0, shaped));
      position[i + 1] = Math.max(WAIST + .020, y - droop);
    }

    // Profondeur des creux de plis + ombre douce d'encastrement contre la ceinture (utilisée par le shader).
    const valley = Math.max(0, -shaped) * pleatEnv * zone * (.65 + .35 * Math.min(1, gather - .7));
    const tuckContact = Math.exp(-Math.max(0, h - .015) / .028) * smoothstep(-.004, .016, h) * .42;
    fold[i / 3] = Math.min(1, valley * .92 + tuckContact);

    // Bloqué sous le bord supérieur du pantalon ; tension progressive jusqu'au buste pour éviter toute cassure médiane.
    const tuckGate = smoothstep(.016, .20, h);
    const upperBlend = smoothstep(.18, .34, h);
    slack[i / 3] = h <= .016 ? 0 : Math.min(slack[i / 3], maxTuckSlack * tuckGate * (1 - upperBlend) + slack[i / 3] * upperBlend);
  }

  const buttons = source.buttons.filter((_, i) => {
    const a = i - (i % 3);
    return source.position[source.buttons[a] * 3 + 1] > WAIST + .033;
  });
  return { ...source, position, slack, buttons, fold };
}

export function applyWeave({ material, collarMaterial, uniforms, detailFor }, design) {
  const weave = weaveOf(design);
  for (const m of [material, collarMaterial]) {
    m.roughness = weave.rough;
    m.sheen = weave.sheen;
    m.sheenRoughness = weave.sheenRough ?? weave.rough;
    if ('specularIntensity' in m && weave.spec != null) m.specularIntensity = weave.spec;
    m.sheenColor.set(design.corps).lerp(white, weave.sheenLift ?? .18);
  }
  uniforms.uDetailScale.value = weave.scale;
  uniforms.uDetailAmp.value = weave.bump;
  if (uniforms.uDetail && detailFor) uniforms.uDetail.value = detailFor(weave.weave);
  if (uniforms.uWeaveGrain) uniforms.uWeaveGrain.value = weave.grain ?? .05;
  if (uniforms.uRoughVar) uniforms.uRoughVar.value = weave.roughVar ?? .07;
  if (uniforms.uFoldAmp) uniforms.uFoldAmp.value = weave.foldAmp ?? 1.0;
}
const white = { r: 1, g: 1, b: 1 };
