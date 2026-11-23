import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';
import path from 'path';

export default defineConfig({
  plugins: [vue()],
  test: {
    globals: true,
    environment: 'happy-dom',
    setupFiles: ['./src/utils/__tests__/setup.ts'],
    // Metade dos núcleos: a suíte inteira não deixa o computador travado
    // enquanto roda (e os testes disputam menos CPU entre si).
    maxWorkers: '50%',
    // Telas grandes (GastosResumo, Mercado) passam de 5 s quando a suíte roda
    // em paralelo; 15 s evita falso "timed out" sem esconder teste travado.
    testTimeout: 15000,
  },
  resolve: {
    alias: [
      { find: '@', replacement: path.resolve(__dirname, './src') },
      // pdf.js: o build padrão não roda no Node ("use the legacy build") — só
      // nos testes o import de 'pdfjs-dist' cai no legacy; o browser (Vite
      // dev/build) segue no padrão.
      { find: /^pdfjs-dist$/, replacement: 'pdfjs-dist/legacy/build/pdf.mjs' },
    ],
  },
});
