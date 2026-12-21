import { defineConfig } from 'vite';
import { NAME } from './src/config.js';

// Le nom de l'application vient de src/config.js, jusque dans la page.
const nameInPage = { name: 'nom-dans-la-page', transformIndexHtml: (html) => html.replaceAll('%NOM%', NAME) };
const COVERED = [
  'src/garment/models.js', 'src/garment/tailoring.js',
  'src/core/**', 'src/body/**', 'src/garment/cloth.js', 'src/garment/atlas.js', 'src/garment/design.js', 'src/logo/stitches.js', 'src/logo/quantize.js', 'src/state.js', 'src/export/surface.js',
];

export default defineConfig({
  base: './',
  plugins: [nameInPage],
  assetsInclude: ['**/*.bin'],
  build: { target: 'es2022', chunkSizeWarningLimit: 1600 },
  test: { include: ['tests/**/*.test.js'], coverage: { provider: 'v8', include: COVERED } },
});
