// Planche d'intention. Même modèle, même patron et mêmes marquages que dans le studio.
import { Color, DirectionalLight, HemisphereLight, OrthographicCamera, Scene } from 'three';
import { fittingPose } from '../body/poses.js';
import { SILHOUETTES } from '../body/silhouettes.js';
import { FINISHES, NAME, THREADS } from '../config.js';
import { couponFill } from '../garment/coupon.js';
import { pieceAt, resolveDesign, resolvePlacements, ZONES } from '../garment/design.js';
import { isImported, layoutOf, retouchOf } from '../garment/models.js';
import { FITS, weaveOf } from '../garment/tailoring.js';
import { flowed } from './colonne.js';
import { describe } from './fiche.js';
import { breathe, toBlob } from './files.js';

const SWATCH = 0.24; // tissu montré par une case de la palette, en mètres
const INK = '#132838', PAPER = '#faf9f5', MUTED = '#516675', LINE = '#c6cdd0';
const cm = (width) => (100 * width).toFixed(1).replace('.', ',') + ' cm';

function compose(ctx, { design, placements, silhouette }) {
  const d = resolveDesign(design), drawn = isImported(d.type), { title: outfit, palette, details, bench } = describe(d);
  const marks = resolvePlacements(design, placements);
  const text = (s,x,y,size=32,weight=500,color=INK,max=1800) => {
    ctx.fillStyle = color; ctx.font = weight + ' ' + size + 'px "Archivo Variable", sans-serif';
    ctx.fillText(s,x,y,max);
  };
  const line = (x,y,w) => { ctx.fillStyle = LINE; ctx.fillRect(x,y,w,2); };
  const label = (s,x,y) => text(s,x,y,26,700,MUTED);
  ctx.fillStyle = PAPER; ctx.fillRect(0,0,2000,2500);
  label('FICHE DESIGNER     /     INTENTION DE STYLE',84,86);
  text(NAME,1630,86,40,750);
  ctx.font = '78px Georgia, serif'; ctx.fillStyle = INK;
  ctx.fillText(outfit,80,192,1110);
  text(weaveOf(d).label + (drawn ? '    /    D’après un dessin' : '    /    Coupe ' + ('taille' in retouchOf(design, 'haut') ? 'retouchée' : FITS[d.coupe].toLowerCase())),1240,186,40,500,INK,670);
  line(84,234,1832);
  for (const [x,title] of [[84,'01    DEVANT'],[708,'02    DOS'],[1332,'03    DÉTAILS']]) label(title,x,301);
  line(84,1586,1832);
  label('04    PALETTE',84,1655);
  palette.forEach(({ part, title, cloth, coupon },i) => {
    const step = Math.min(464, 1832/palette.length), x = 84+i*step, room = step-150;
    ctx.fillStyle = (coupon && couponFill(ctx, { coupon: { ...coupon, sur: ['haut'] } }, SWATCH, 112)) ?? d[part]; ctx.fillRect(x,1698,112,105);
    ctx.strokeStyle = LINE; ctx.lineWidth = 2; ctx.strokeRect(x,1698,112,105);
    text(title,x+134,1728,32,700,INK,room);
    const name = coupon ? 'Votre tissu' : THREADS.find((t) => t.id === design[part])?.label;
    text([name,d[part].toUpperCase()].filter(Boolean).join('  '),x+134,1766,27,450,MUTED,room);
    if (cloth) text(cloth,x+134,1802,27,450,MUTED,room);
  });
  line(84,1862,1832);
  label('05    CONSTRUCTION',84,1931);
  // Une tenue passée à l'établi a une colonne de plus, sous la vue de dos ; les textes passent à la ligne, puis se resserrent, au lieu de déborder.
  const wide = bench.length ? 584 : 790, right = bench.length ? 1332 : 978;
  const widthOf = (s,size,weight) => { ctx.font = weight + ' ' + size + 'px "Archivo Variable", sans-serif'; return ctx.measureText(s).width; };
  const column = (items,x) => { const { size, lines } = flowed(widthOf, items, { width: wide, height: 246 }); lines.forEach((l) => text(l.text,x,2006+l.y,size,l.weight,INK,wide)); };
  column(details.map((s,i) => ({ text: s, weight: i ? 450 : 650 })),84);
  if (bench.length) { label('06    ÉTABLI',708,1931); column(bench.flatMap(({ name, notes }) => [{ text: name, weight: 650 }, ...notes.map((s) => ({ text: s }))]),708); }
  const { label: shape, measures: m } = SILHOUETTES.find((s) => s.id === silhouette) ?? SILHOUETTES[0];
  text(`Présenté sur : ${shape}, ${m.stature} cm  ·  ${m.poitrine} / ${m.taille} / ${m.hanches}`,84,2301,30,450,MUTED,wide);
  label(bench.length ? '07    MARQUAGES' : '06    MARQUAGES',right,1931);
  text(marks.length ? FINISHES[d.finition] + '   /   Largeur et rotation' : 'Sans logo',right,2006,35,650,INK,wide);
  marks.forEach((p,i) => {
    const x = right + (i%2)*(bench.length ? 300 : 484), room = bench.length ? 280 : 460, y = 2076 + Math.floor(i/2)*93;
    const where = p.moved ? pieceAt(p.at, layoutOf(d.type)).label : ZONES[p.id]?.label;
    text(where,x,y,31,600,INK,room);
    text(cm(p.width) + '    /    ' + Math.round(p.angle) + '°',x,y+38,29,450,MUTED,room);
  });
  line(84,2348,1832);
  text('Rendu indicatif. Valider les mesures, les couleurs sur échantillon et le placement des motifs avec le designer.',84,2426,30,500,MUTED,1832);
}

function stand({ mannequin, wardrobe }) {
  mannequin.root.position.set(0,0,0);
  mannequin.apply({ pose: fittingPose(), yaw: 0, walk: 0 });
  wardrobe.reset();
  for (let i=0; i<85; i++) wardrobe.step(1/60);
}

export async function exportBoard({ studio, look, onProgress }) {
  const { garment, mannequin, renderer, scene } = studio, { lower, jacket } = studio.wardrobe, worn = [mannequin.root, garment.group, ...[lower, jacket].flatMap((piece) => (piece ? [piece.group] : []))];
  const paper = Object.assign(document.createElement('canvas'), { width: 2000, height: 2500 });
  const ctx = paper.getContext('2d');
  compose(ctx, { ...look, silhouette: mannequin.silhouette.id }); // le corps photographié, même si un autre a été demandé
  const photos = new Scene(), key = new DirectionalLight('#fffdf9', 1.72), rim = new DirectionalLight('#e8f0ff', .42), fill = new HemisphereLight('#f8fafc','#cfd6de',.62);
  photos.background = new Color('#e8e8e5'); photos.environment = scene.environment;
  photos.environmentIntensity = .42;
  const { w,h } = studio.size(), ratio = renderer.getPixelRatio();
  const snap = (x,y,width,height,cx,cy,span,az) => {
    const dx = span * width / height / 2, dy = span/2;
    const camera = new OrthographicCamera(-dx,dx,dy,-dy,.01,12);
    camera.position.set(cx+4*Math.sin(az),cy,4*Math.cos(az)); camera.lookAt(cx,cy,0);
    key.position.set(2.4*Math.sin(az)-2.3*Math.cos(az),2.9,2.4*Math.cos(az)+2.3*Math.sin(az));
    rim.position.set(-2.4*Math.sin(az)+1.8*Math.cos(az),2.2,-2.4*Math.cos(az)-1.8*Math.sin(az));
    renderer.setSize(width*2,height*2,false);
    renderer.render(photos,camera);
    ctx.drawImage(renderer.domElement,x,y,width,height);
  };
  try {
    onProgress(.12); await breathe();
    studio.show.direct('poser');
    mannequin.stand.show(0); // la tige barrerait le pantalon sur la vue de dos
    garment.setPlacements(resolvePlacements(look.design,look.placements));
    stand(studio);
    photos.add(key,rim,fill,...worn);
    renderer.setPixelRatio(1);
    snap(84,338,584,1180,0,.926,2.01,0);
    snap(708,338,584,1180,0,.926,2.01,Math.PI);
    onProgress(.6,paper); await breathe();
    snap(1332,338,584,570,.025,1.285,.583,.27);
    const right = look.design.zones.includes('manche2') && !look.design.zones.includes('manche');
    snap(1332,948,584,570,0,1.154,.809,right ? -1.03 : 1.03);
    onProgress(.92,paper);
    return { blob: await toBlob(paper), ext: 'png' };
  } finally {
    scene.add(...worn);
    renderer.setPixelRatio(ratio); renderer.setSize(w,h,false);
  }
}
