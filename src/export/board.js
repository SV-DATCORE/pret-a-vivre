import { MODELS, bottomsOf } from '../garment/models.js';
// Planche d'intention. Même modèle, même patron et mêmes marquages que dans le studio.
import { Color, DirectionalLight, HemisphereLight, OrthographicCamera, Scene } from 'three';
import { fittingPose } from '../body/motion.js';
import { FINISHES, NAME, THREADS } from '../config.js';
import { pieceAt, resolveDesign, resolvePlacements, ZONES } from '../garment/design.js';
import { PATTERNS } from '../garment/fabric.js';
import { FITS, TRIMS, weaveOf } from '../garment/tailoring.js';
import { breathe, toBlob } from './files.js';

const INK = '#132838', PAPER = '#faf9f5', MUTED = '#516675', LINE = '#c6cdd0';
const cm = (width) => (100 * width).toFixed(1).replace('.', ',') + ' cm';

function compose(ctx, { design, placements }) {
  const d = resolveDesign(design), model = MODELS[d.type], bottom = bottomsOf(d) === 'shorts' ? 'Short' : 'Pantalon';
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
  ctx.fillText(model.label + ' et ' + bottom.toLowerCase(),80,192,1110);
  text(weaveOf(d).label + '    /    Coupe ' + FITS[d.coupe].toLowerCase(),1240,186,40,500,INK,670);
  line(84,234,1832);
  for (const [x,title] of [[84,'01    DEVANT'],[708,'02    DOS'],[1332,'03    DÉTAILS']]) label(title,x,301);
  line(84,1586,1832);
  label('04    PALETTE',84,1655);
  const colors = [['corps','Corps'],['second','Accent'],['manches','Manches'],['bas',bottom]];
  colors.forEach(([key,title],i) => {
    const x = 84+i*464;
    ctx.fillStyle = d[key]; ctx.fillRect(x,1698,112,105);
    ctx.strokeStyle = LINE; ctx.lineWidth = 2; ctx.strokeRect(x,1698,112,105);
    text(title,x+134,1735,32,700);
    const name = THREADS.find((t) => t.id === design[key])?.label;
    text([name,d[key].toUpperCase()].filter(Boolean).join('  '),x+134,1784,27,450,MUTED,300);
  });
  line(84,1862,1832);
  label('05    CONSTRUCTION',84,1931);
  const finish = TRIMS[d.galon], patterned = PATTERNS[d.motif].label;
  const details = [
    model.detail,
    d.port === 'rentre' ? 'Porté rentré  ·  Ceinture 32 mm' : 'Porté sorti',
    {
      chemise: 'Boutons dorés  ·  ' + (d.poche ? 'Poche côté cœur' : 'Sans poche'),
      tee: 'Manches courtes, ourlet surpiqué',
      polo: 'Patte courte, deux boutons ton sur ton',
      tunique: 'Boutonnage asymétrique, bas arrondi',
      maillot: (d.nom || d.numero) ? 'Flocage dos  ·  ' + [d.nom,d.numero].filter(Boolean).join('  /  ') : 'Sans flocage nominatif',
    }[d.type],
  ];
  [patterned + '   /   ' + finish, ...details].forEach((s,i) => text(s,84,2006+59*i,35, i ? 450 : 650,INK,790));
  if (d.type === 'maillot' && (d.nom || d.numero)) text('Flocage  ·  ' + d.encre.toUpperCase(),84,2242,30,500,MUTED);
  label('06    MARQUAGES',978,1931);
  text(marks.length ? FINISHES[d.finition] + '   /   Largeur et rotation' : 'Sans logo',978,2006,35,650);
  marks.forEach((p,i) => {
    const x = 978 + (i%2)*484, y = 2076 + Math.floor(i/2)*93;
    const where = placements?.[p.id]?.at ? pieceAt(p.at).label : ZONES[p.id]?.label;
    text(where,x,y,31,600);
    text(cm(p.width) + '    /    ' + Math.round(p.angle) + '°',x,y+38,29,450,MUTED);
  });
  line(84,2348,1832);
  text('Rendu indicatif. Valider les mesures, les couleurs sur échantillon et le placement des motifs avec le designer.',84,2426,30,500,MUTED,1832);
}

function stand({ mannequin, garment }) {
  mannequin.root.position.set(0,0,0);
  mannequin.apply({ pose: fittingPose(), yaw: 0, walk: 0 });
  mannequin.face.update(0);
  garment.reset();
  for (let i=0; i<85; i++) garment.step(1/60);
}

export async function exportBoard({ studio, look, onProgress }) {
  const { garment, mannequin, renderer, scene } = studio;
  const paper = Object.assign(document.createElement('canvas'), { width: 2000, height: 2500 });
  const ctx = paper.getContext('2d');
  compose(ctx,look);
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
    garment.setPlacements(resolvePlacements(look.design,look.placements));
    stand(studio);
    photos.add(key,rim,fill,mannequin.root,garment.group);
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
    scene.add(mannequin.root,garment.group);
    renderer.setPixelRatio(ratio); renderer.setSize(w,h,false);
  }
}
