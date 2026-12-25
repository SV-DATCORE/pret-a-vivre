import { defineConfig } from 'vite';
import { notices } from './scripts/licences.mjs';
import { pieces } from './scripts/plier.mjs';
import { NAME } from './src/config.js';

// Le nom de l'application vient de src/config.js, jusque dans la page.
const nameInPage = { name: 'nom-dans-la-page', transformIndexHtml: (html) => html.replaceAll('%NOM%', NAME) };
const COVERED = [
  'src/monde/{voyage,reveil}.js', 'src/ui/panels/parure.js',
  'src/rendu/geometrie.js', 'src/rendu/ciel.js', 'src/rendu/dessous.js', 'src/rendu/matieres.js', 'src/rendu/niveaux.js', 'src/rendu/scene.js', 'src/vue/calculs.js', 'src/vue/historique.js', 'src/vue/raccourcis.js',
  'src/garment/models.js', 'src/garment/tailoring.js', 'src/garment/cover.js', 'src/garment/robe.js', 'src/garment/fige.js',
  'src/garment/{retouches,recoupe,etoffes,tombes,teinture,coupon,couture,garnitures,passementerie,surpiqures,jambes}.js', 'src/coupon/{cadre,raccord}.js', 'src/versions/{ecart,photos,comparer}.js', 'src/carnet/{feuillets,tourne}.js', 'src/patron/!(atelier).js', 'src/vestiaire/!(envoi|fichiers|memoire|portrait).js', 'src/ui/tenir.js', 'src/export/colonne.js', 'src/studio/{epingles,reserve,tissus}.js',
  'src/garment/souples.js', 'src/export/fiche.js', 'src/export/tombe.js', 'src/garment/col-veste.js', 'src/body/volumes.js', 'src/garment/vestes.js', 'src/garment/portees.js', 'src/garment/couches.js', 'src/garment/enjambee.js', 'src/garment/liens.js', 'src/studio/rayons.js',
  'src/dessin/!(ouvrier|table|image|calque|reglages|choix|comparer).js', 'src/lumineuse/{contours,deroule,envol,lacage}.js', 'src/garment/feuille.js', 'src/studio/importees.js',
  'src/forge/!(worker).js', 'src/core/**', 'src/body/**', 'src/garment/cloth.js', 'src/garment/atlas.js', 'src/garment/design.js', 'src/logo/stitches.js', 'src/logo/quantize.js', 'src/state.js', 'src/export/surface.js',
];

export default defineConfig({
  base: './',
  plugins: [nameInPage, notices(), pieces()],
  assetsInclude: ['**/*.bin'],
  // Son ouvrier se charge par une adresse relative : il doit rester à sa place pendant le développement.
  optimizeDeps: { exclude: ['three-mesh-bvh'] },
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 1600 },
  // Les tests qui simulent du tissu dépassent cinq secondes quand la machine travaille à autre chose.
  test: { include: ['tests/**/*.test.js'], testTimeout: 20000, coverage: { provider: 'v8', include: COVERED } },
});
