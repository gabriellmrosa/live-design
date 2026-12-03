import { defineConfig } from 'vite';
import { resolve } from 'path';

// Build do service worker (Manifest V3) preservando dist/ gerado pelo content script.
export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    lib: {
      entry: resolve(__dirname, 'src/background/service-worker.ts'),
      formats: ['es'],
      fileName: () => 'background.js',
    },
  },
});
